-- JÁ APLICADA no Supabase (projeto rifa-premium) em 06/12/2026 com o nome "clin_sistema_clinica".
-- Sistema da Clínica Dra. Jullyana Santana: estrutura própria (prefixo clin_), separada da JF Celulares.
-- As funções clin_ foram geradas a partir das funções jf_ (mesma lógica, apontando para as tabelas clin_).
create table if not exists public.clin_lojas (id uuid primary key default gen_random_uuid(), nome text not null, dono uuid not null, criado_em timestamptz not null default now());
create table if not exists public.clin_membros (loja_id uuid not null references public.clin_lojas(id) on delete cascade, user_id uuid not null, email text, papel text not null default 'equipe', criado_em timestamptz not null default now(), primary key (loja_id, user_id));
create table if not exists public.clin_convites (loja_id uuid not null references public.clin_lojas(id) on delete cascade, email text not null, criado_em timestamptz not null default now(), primary key (loja_id, email));
create table if not exists public.clin_docs (loja_id uuid not null references public.clin_lojas(id) on delete cascade, col text not null, id text not null, data jsonb not null default '{}'::jsonb, atualizado_em timestamptz not null default clock_timestamp(), primary key (loja_id, col, id));
create index if not exists clin_docs_mud on public.clin_docs (loja_id, atualizado_em);
create table if not exists public.clin_apagados (loja_id uuid not null references public.clin_lojas(id) on delete cascade, col text not null, id text not null, em timestamptz not null default clock_timestamp(), primary key (loja_id, col, id));
create table if not exists public.clin_contadores (loja_id uuid not null references public.clin_lojas(id) on delete cascade, chave text not null, valor bigint not null default 0, primary key (loja_id, chave));
create table if not exists public.clin_foto_uso (dia date primary key, n integer not null default 0);
create table if not exists public.clin_wa_config (chave text primary key, valor jsonb not null, atualizado_em timestamptz not null default now());
create table if not exists public.clin_wa_contatos (id uuid primary key default gen_random_uuid(), telefone text not null unique, nome text, humano boolean not null default false, humano_desde timestamptz, bloqueado boolean not null default false, resumo text, nao_lidas integer not null default 0, ultima_entrada_em timestamptz, ultima_msg_em timestamptz not null default now(), criado_em timestamptz not null default now());
create index if not exists clin_wa_cont_ult on public.clin_wa_contatos (ultima_msg_em desc);
create table if not exists public.clin_wa_mensagens (id bigserial primary key, contato_id uuid not null references public.clin_wa_contatos(id) on delete cascade, wa_id text unique, direcao text not null check (direcao in ('entrada','saida')), autor text not null check (autor in ('cliente','robo','humano')), autor_nome text, texto text not null default '', status text, erro text, criado_em timestamptz not null default now());
create index if not exists clin_wa_msg_contato on public.clin_wa_mensagens (contato_id, criado_em desc);
create table if not exists public.clin_wa_erros (id bigserial primary key, origem text, mensagem text, detalhe jsonb, em timestamptz not null default now());
create table if not exists public.clin_integracao (chave text primary key, valor text not null, criado_em timestamptz not null default now());

do $$ declare t text; begin
  foreach t in array array['clin_lojas','clin_membros','clin_convites','clin_docs','clin_apagados','clin_contadores','clin_foto_uso','clin_wa_config','clin_wa_contatos','clin_wa_mensagens','clin_wa_erros','clin_integracao'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end $$;

do $$ declare r record; def text; begin
  for r in select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'jf\_%' and p.proname not in ('jf_site_os','jf_site_produtos','jf_site_pedido') loop
    def := pg_get_functiondef(r.oid);
    def := replace(def, 'jf_', 'clin_');
    def := replace(def, 'JF Celulares', 'Dra. Jullyana Santana');
    def := replace(def, 'Este sistema já pertence a uma loja.', 'Este sistema já pertence à clínica.');
    def := replace(def, 'Sem permissão nesta loja.', 'Sem permissão nesta clínica.');
    execute def;
  end loop;
end $$;

-- solicitações vindas do site; protegidas por chave secreta do servidor do site (o banco guarda só o SHA-256)
create or replace function public.clin_site_solicitacao(p_token text, p_dados jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare l uuid := (select id from clin_lojas order by criado_em limit 1);
  h text := (select valor from clin_integracao where chave = 'site_token_sha256');
  agora bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  ref text := left(regexp_replace(coalesce(p_dados->>'ref', ''), '[^A-Za-z0-9_-]', '', 'g'), 60);
  tel text := regexp_replace(coalesce(p_dados->>'telefone', ''), '\D', '', 'g');
  d jsonb;
begin
  if h is null or p_token is null or encode(sha256(convert_to(p_token, 'UTF8')), 'hex') <> h then
    raise exception 'não autorizado' using errcode = '42501';
  end if;
  if l is null then return jsonb_build_object('ok', false, 'motivo', 'sistema_sem_clinica'); end if;
  if (select count(*) from clin_docs where loja_id = l and col = 'pedidos_site' and atualizado_em > now() - interval '10 minutes') >= 120 then
    return jsonb_build_object('ok', false, 'motivo', 'limite');
  end if;
  if ref = '' then ref := substr(md5(random()::text || clock_timestamp()::text), 1, 16); end if;
  if length(tel) in (12, 13) and tel like '55%' then tel := substr(tel, 3); end if;
  d := jsonb_build_object(
    'nome', left(coalesce(p_dados->>'nome', ''), 80), 'telefone', left(tel, 13),
    'itens', jsonb_build_array(jsonb_build_object('nome', left(coalesce(nullif(p_dados->>'procedimento', ''), 'Avaliação'), 160), 'qtd', 1,
      'preco', greatest(coalesce((p_dados->>'preco')::numeric, 0), 0))),
    'obs', left(coalesce(p_dados->>'obs', ''), 600),
    'tipo', case when p_dados->>'tipo' = 'pedido' then 'pedido' else 'consulta' end,
    'origem', case when p_dados->>'origem' = 'avaliacao_ia' then 'avaliacao_ia' else 'site' end,
    'link', left(coalesce(p_dados->>'link', ''), 300), 'atualizadoEm', agora);
  insert into clin_docs (loja_id, col, id, data) values (l, 'pedidos_site', 's' || ref, d || jsonb_build_object('status', 'novo', 'criadoEm', agora))
  on conflict (loja_id, col, id) do update set data = public.clin_mesclar(clin_docs.data, excluded.data - 'status' - 'criadoEm'), atualizado_em = clock_timestamp();
  delete from clin_apagados where loja_id = l and col = 'pedidos_site' and id = 's' || ref;
  return jsonb_build_object('ok', true, 'id', 's' || ref);
end $function$;

-- hash da chave SISTEMA_TOKEN (a chave em si fica só nas variáveis do Render)
-- insert into public.clin_integracao (chave, valor) values ('site_token_sha256', '<sha256 hex do SISTEMA_TOKEN>') on conflict (chave) do update set valor = excluded.valor;

do $$ declare r record; begin
  for r in select p.proname, pg_get_function_identity_arguments(p.oid) a from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'clin\_%' loop
    execute format('revoke all on function public.%I(%s) from public, anon, authenticated', r.proname, r.a);
    if r.proname not in ('clin_checar','clin_foto_contar','clin_loja_unica','clin_mesclar','clin_site_solicitacao') then
      execute format('grant execute on function public.%I(%s) to authenticated', r.proname, r.a);
    end if;
  end loop;
end $$;
grant execute on function public.clin_site_solicitacao(text, jsonb) to anon, authenticated;

insert into storage.buckets (id, name, public) values ('clin-fotos', 'clin-fotos', false) on conflict (id) do nothing;
create policy "clin fotos ler" on storage.objects for select to authenticated using (bucket_id = 'clin-fotos' and public.clin_membro_pasta((storage.foldername(name))[1]));
create policy "clin fotos enviar" on storage.objects for insert to authenticated with check (bucket_id = 'clin-fotos' and public.clin_membro_pasta((storage.foldername(name))[1]));
create policy "clin fotos apagar" on storage.objects for delete to authenticated using (bucket_id = 'clin-fotos' and public.clin_membro_pasta((storage.foldername(name))[1]));
