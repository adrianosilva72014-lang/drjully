// Dados da clínica que o robô consulta (procedimentos, produtos, atendimentos) e o que ele registra no sistema.
import { createClient } from "npm:@supabase/supabase-js@2";
import { env } from "./ia.ts";

export const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
export const digitos = (s: unknown) => String(s ?? "").replace(/\D/g, "");
const norm = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const money = (v: number) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export async function logErro(origem: string, mensagem: unknown, detalhe?: unknown) {
  const msg = mensagem instanceof Error ? mensagem.message : String(mensagem);
  console.error("[erro]", origem, msg);
  try { await db.from("clin_wa_erros").insert({ origem, mensagem: msg.slice(0, 1000), detalhe: detalhe ? JSON.parse(JSON.stringify(detalhe)) : null }); } catch (_) { /* nunca derruba o fluxo */ }
}

export async function cfgRobo<T = unknown>(chave: string, padrao: T): Promise<T> {
  const { data } = await db.from("clin_wa_config").select("valor").eq("chave", chave).maybeSingle();
  return (data?.valor ?? padrao) as T;
}

let _loja: string | null = null;
export async function lojaId() {
  if (_loja) return _loja;
  const { data } = await db.from("clin_lojas").select("id").order("criado_em").limit(1).maybeSingle();
  _loja = data?.id ?? null;
  return _loja;
}

async function docs(col: string, limite = 5000) {
  const l = await lojaId(); if (!l) return [];
  const { data, error } = await db.from("clin_docs").select("id,data").eq("loja_id", l).eq("col", col).limit(limite);
  if (error) throw error;
  return (data ?? []).map((d: any) => ({ id: d.id, ...(d.data ?? {}) }));
}
const cache = new Map<string, { em: number; v: any[] }>();
async function docsCache(col: string) {
  const c = cache.get(col);
  if (c && Date.now() - c.em < 60000) return c.v;
  const v = await docs(col); cache.set(col, { em: Date.now(), v }); return v;
}

export async function configLoja() {
  const l = await lojaId(); if (!l) return {};
  const { data } = await db.from("clin_docs").select("data").eq("loja_id", l).eq("col", "config").eq("id", "loja").maybeSingle();
  return (data?.data ?? {}) as Record<string, any>;
}

const casa = (texto: string, campos: unknown[]) => {
  const toks = norm(texto).split(/\s+/).filter((t) => t.length > 1);
  const alvo = norm(campos.join(" "));
  if (!toks.length) return 0;
  return toks.filter((t) => alvo.includes(t)).length / toks.length;
};

export async function buscarProdutos(busca: string) {
  const L = (await docsCache("produtos")).filter((p) => p.ativo !== false && p.nome && p.aVenda !== false);
  const R = L.map((p) => ({ p, s: casa(busca, [p.nome, p.modelo, p.categoria, p.codigo]) })).filter((x) => x.s >= 0.5).sort((a, b) => b.s - a.s).slice(0, 8);
  return { encontrados: R.length, produtos: R.map(({ p }) => ({ nome: p.nome, categoria: p.categoria || "", preco: Number(p.preco) > 0 ? money(p.preco) : "a consultar", disponibilidade: (Number(p.qtd) || 0) > 0 ? "disponível" : "confirmar com a equipe" })) };
}

export async function buscarServicos(busca: string) {
  const L = (await docsCache("servicos")).filter((s) => s.ativo !== false && s.nome);
  const R = (busca.trim() ? L.map((s) => ({ s, n: casa(busca, [s.nome, s.categoria]) })).filter((x) => x.n >= 0.5) : L.map((s) => ({ s, n: 1 })))
    .sort((a, b) => b.n - a.n).slice(0, 12);
  return { encontrados: R.length, procedimentos: R.map(({ s }) => ({ nome: s.nome, categoria: s.categoria || "", preco: Number(s.preco) > 0 ? money(s.preco) : "valor definido na avaliação", retorno_dias: Number(s.garantia) || null })) };
}

const ST: Record<string, string> = {
  entrada: "registrado, aguardando avaliação", analise: "em avaliação com a profissional", aguardando_aprovacao: "aguardando a aprovação do plano pela cliente",
  aguardando_peca: "aguardando a chegada do produto", em_servico: "em atendimento", pronto: "procedimento concluído",
  recusado: "orçamento recusado", interrompido: "procedimento não realizado", entregue: "finalizado", devolvido: "não realizado", cancelado: "cancelado",
};
function mesmoTelefone(wa: string, os: string) {
  const a = digitos(wa).replace(/^55(?=\d{10,11}$)/, ""), b = digitos(os).replace(/^55(?=\d{10,11}$)/, "");
  if (a.length < 8 || b.length < 8) return false;
  if (a.slice(-8) !== b.slice(-8)) return false;
  return !(a.length >= 10 && b.length >= 10) || a.slice(0, 2) === b.slice(0, 2);
}
export async function minhasOS(telefone: string) {
  const L = (await docs("os")).filter((o) => !o.lixeira && mesmoTelefone(telefone, o.clienteTel))
    .sort((a, b) => (Number(b.criadoEm) || 0) - (Number(a.criadoEm) || 0)).slice(0, 5);
  if (!L.length) return { encontrados: 0, dica: "Nenhum atendimento com este número de WhatsApp. Se a cliente quiser falar sobre um atendimento, passe para a equipe." };
  return { encontrados: L.length, atendimentos: L.map((o) => ({
    numero: o.numero, situacao: ST[o.status] || o.status, regiao: o.ap?.modelo || o.ap?.tipo || "", data_prevista: o.previsao || null, retorno_ate: o.garantia?.ate || null,
  })) };
}

// pedido de agendamento ou contato: entra no sistema em "Solicitações do site"
export async function registrarNoSistema(contato: { nome?: string | null; telefone: string }, tipo: "pedido" | "consulta", itens: { nome: string; qtd?: number }[], obs: string) {
  const l = await lojaId(); if (!l) return { ok: false, erro: "clínica não encontrada" };
  const agora = Date.now();
  const lista = (itens?.length ? itens : [{ nome: obs || "Atendimento pelo WhatsApp", qtd: 1 }]).slice(0, 30)
    .map((i) => ({ nome: String(i.nome || "").slice(0, 160), qtd: Math.min(999, Math.max(1, Number(i.qtd) || 1)), preco: 0 }));
  const { error } = await db.from("clin_docs").insert({ loja_id: l, col: "pedidos_site", id: "w" + crypto.randomUUID().replace(/-/g, "").slice(0, 16), data: {
    nome: (contato.nome || "").slice(0, 80), telefone: digitos(contato.telefone).replace(/^55(?=\d{10,11}$)/, ""), itens: lista,
    obs: ("WhatsApp (robô): " + (obs || "")).slice(0, 200), tipo, status: "novo", origem: "whatsapp", criadoEm: agora, atualizadoEm: agora,
  } });
  if (error) throw error;
  return { ok: true };
}
