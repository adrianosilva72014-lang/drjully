# Dra. Jullyana Santana — Estética Avançada

Plataforma digital completa: site premium (mobile first), **avaliação facial com simulação por IA**, integração oficial com a **WhatsApp Business Cloud API**, **painel administrativo** e banco de dados PostgreSQL — com proteção de dados conforme a LGPD.

---

## 1. O que está pronto

**Site público**
- Página inicial com a foto da Dra. Jullyana, “Sua beleza, sua identidade.”, botões *Iniciar minha avaliação*, *Agendar pelo WhatsApp* e *Conheça nossos procedimentos*.
- Catálogo com Rinomodelação (R$ 850), Perfiloplastia (R$ 2.550), Lábios (R$ 850), Mandíbula (R$ 850) e Botox (R$ 850) — ilustração, descrição, informações, preço, *Quero avaliar meu rosto* e *Consultar e agendar*.
- Página própria para cada procedimento (boa para o Google).
- Seção Sobre, galeria com filtros (Clínica · Profissional · Resultados) e ampliação de fotos.
- Botão flutuante de WhatsApp e janela de agendamento: a cliente informa nome, procedimento e período; a solicitação é salva no painel e o WhatsApp abre com a **mensagem já escrita com o nome do procedimento**.
- SEO: HTML renderizado no servidor, título/descrição, Open Graph, dados estruturados (schema.org), `sitemap.xml`, `robots.txt`, URLs canônicas.
- Política de Privacidade/LGPD em `/privacidade`.

**Avaliação com IA** (`/avaliacao`) — experiência de aplicativo, uma pergunta por tela
1. Nome → idade (somente 18+) → WhatsApp → região do rosto → procedimento.
2. Consentimentos explícitos e separados: uso das fotos (obrigatório), compartilhar com a equipe (opcional), receber WhatsApp (opcional).
3. Fotos frontal, lateral direita e lateral esquerda com orientações, pré-visualização e compressão no próprio celular.
4. “Estamos preparando sua experiência.” → “Sua simulação está pronta.” com **comparador deslizante antes/depois**.
5. *Gerar outra simulação* (outra foto e intensidade sutil/moderada), *Compartilhar*, *Solicitar avaliação profissional*.
6. “Gostou de conhecer essa possibilidade?” → *Enviar minha simulação pelo WhatsApp* · *Solicitar avaliação personalizada* · *Conversar com a equipe*.
7. *Excluir meus dados e fotos agora* (direito de exclusão da LGPD).

A simulação traz o selo “Simulação ilustrativa · não é promessa de resultado” gravado na própria imagem.

**Painel** (`/admin`)
Início com indicadores e checklist de configuração · Solicitações (avaliações com IA e pedidos de agendamento) · Ficha da avaliação com fotos autorizadas, simulações, status, anotações e histórico do WhatsApp · Agenda (com aviso de conflito de horário) · Clientes · Procedimentos (adicionar, preço, foto, descrição, instrução da IA, ocultar) · Galeria · WhatsApp (envio pela API ou manual) · Configurações (número do WhatsApp, mensagens automáticas, textos, fotos principais, senha) · Equipe com níveis de acesso · Auditoria.

Níveis de acesso: **Proprietária** (tudo) · **Gerente** (conteúdo, preços e atendimento) · **Atendente** (solicitações, agenda, clientes e WhatsApp).

---

## 2. Arquitetura

| Camada | Tecnologia |
|---|---|
| Servidor | Node.js 20+ · Express · páginas renderizadas no servidor |
| Banco | PostgreSQL (tabelas criadas automaticamente na 1ª execução) |
| Imagens públicas | Guardadas no banco, otimizadas em WEBP, cache de 1 ano |
| Fotos faciais | **Criptografadas (AES-256-GCM)** no banco, nunca públicas, apagadas automaticamente |
| IA | OpenAI Images API (`gpt-image-2.6-sunburst`) **ou** Google Gemini (`gemini-3.1-flash-image`) |
| WhatsApp | Cloud API oficial: modelos aprovados, envio de mídia, webhook assinado |
| Front-end | HTML/CSS/JS sem framework — leve e rápido no celular |

```
server.js               inicialização, segurança (CSP, HSTS), rotas de páginas
src/config.js           variáveis de ambiente
src/db.js               conexão e esquema do banco
src/seed.js             dados iniciais (procedimentos, fotos, galeria, acesso da proprietária)
src/ai.js               integração com a IA (OpenAI/Gemini), novas tentativas, mensagens amigáveis
src/simulation.js       orquestra a simulação e notifica a clínica
src/whatsapp.js         Cloud API: modelos, mídia, janela de 24h, webhook
src/images.js           validação e re-codificação de imagens, selo da simulação
src/crypto.js           criptografia das fotos
src/retention.js        exclusão automática (LGPD)
src/auth.js             login, sessões, níveis de acesso
src/routes/*.js         APIs públicas, avaliação, painel e webhook
public/                 CSS, JS do site, da avaliação e do painel
seed/                   fotos e ilustrações iniciais
test/                   testes automatizados
```

---

## 3. Rodar no computador

Requisitos: Node.js 20+ e PostgreSQL.

```bash
npm install
cp .env.example .env        # preencha DATABASE_URL e, se quiser, as chaves
npm run dev                 # http://localhost:3000  ·  painel em /admin
```
Sem `ADMIN_EMAIL`/`ADMIN_PASSWORD`, em desenvolvimento é criado um acesso temporário exibido no terminal.

Testes (usam um banco separado que é **apagado** a cada execução):
```bash
createdb jullyana_test
TEST_DATABASE_URL=postgres://usuario@localhost:5432/jullyana_test npm test
```

---

## 4. Publicar (Render + domínio próprio)

1. Envie esta pasta para um repositório no GitHub.
2. No Render: **New → Blueprint** → selecione o repositório (o `render.yaml` cria o site e o banco).
   - Prefere o Supabase? Crie o serviço web e use a *connection string* do Supabase em `DATABASE_URL`.
3. Preencha as variáveis (veja `.env.example`). Obrigatórias: `PUBLIC_URL`, `DATA_ENCRYPTION_KEY`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.
   - Gere a chave: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` e **guarde uma cópia**.
4. Domínio: Render → serviço → **Settings → Custom Domains** → adicione `www.seudominio.com.br`, crie no seu provedor de domínio o registro CNAME indicado e atualize `PUBLIC_URL`. O HTTPS é emitido automaticamente.
5. Acesse `https://seudominio/admin`, entre com o e-mail/senha definidos e confira o **checklist de configuração** na tela inicial.

> O plano gratuito do Render “adormece” e a primeira visita demora. Para um site de clínica, use um plano pago.

---

## 5. Ativar a IA de simulação

**Opção A — OpenAI** (recomendada para preservar identidade facial)
1. Crie a chave em platform.openai.com → API keys (a conta precisa de créditos e, para modelos de imagem, pode exigir verificação da organização).
2. `AI_PROVIDER=openai` e `OPENAI_API_KEY=...`

**Opção B — Google Gemini**
1. Crie a chave em aistudio.google.com.
2. `AI_PROVIDER=gemini` e `GEMINI_API_KEY=...`

Os nomes dos modelos podem ser trocados em `OPENAI_IMAGE_MODEL` / `GEMINI_IMAGE_MODEL` quando os provedores lançarem versões novas. Cada simulação tem custo por imagem no provedor — `MAX_SIMULATIONS` limita quantas cada cliente pode gerar. A instrução de cada procedimento pode ser ajustada no painel (Procedimentos → *Instrução para a IA*); as regras de preservar a identidade são aplicadas automaticamente.

Sem chave configurada, o site **não finge** uma simulação: a cliente vê que a IA está indisponível e a solicitação chega normalmente à equipe.

---

## 6. Ativar o WhatsApp Business Cloud API

1. Em developers.facebook.com crie um app do tipo **Business** e adicione o produto **WhatsApp**.
2. Cadastre e verifique o número da clínica. Copie o **Phone number ID** → `WHATSAPP_PHONE_NUMBER_ID`.
3. Gere um **token permanente** (Business Settings → System Users → token com permissões `whatsapp_business_messaging` e `whatsapp_business_management`) → `WHATSAPP_TOKEN`.
4. App → Settings → Basic → **App Secret** → `WHATSAPP_APP_SECRET`.
5. Webhook: URL `https://seudominio/webhooks/whatsapp`, token de verificação = o valor que você definir em `WHATSAPP_VERIFY_TOKEN`. Assine o campo **messages**.
6. `CLINIC_NOTIFY_PHONE` = número que recebe os avisos de novas solicitações.
7. Crie e aguarde a aprovação destes **modelos de mensagem** (idioma Português (BR)), com estes nomes exatos:

**`simulacao_pronta`** — categoria *Utilidade* — cabeçalho: **Imagem**
```
Olá, {{1}}! Sua simulação ilustrativa de {{2}} está pronta. ✨

Lembre-se: ela é apenas uma representação ilustrativa, não uma promessa de resultado. Para uma avaliação personalizada com a Dra. Jullyana Santana, é só responder esta mensagem.
```

**`nova_solicitacao`** — categoria *Utilidade* (vai para o número da clínica)
```
Novo aviso do site: {{1}}.

Cliente: {{2}}
WhatsApp: {{3}}
Procedimento: {{4}}
Data: {{5}}

Ver no painel: {{6}}

Equipe Dra. Jullyana Santana
```

**`retorno_atendimento`** — categoria *Utilidade*
```
Olá, {{1}}! Aqui é a equipe da Dra. Jullyana Santana.

{{2}}

Estamos à disposição.
```

Regras respeitadas pelo sistema: a cliente só recebe mensagens se marcar o consentimento (opt-in); mensagens iniciadas pela clínica usam modelos aprovados; texto livre só dentro de 24h após a última mensagem da cliente (o painel avisa e oferece o modelo). As fotos da cliente **não** são enviadas ao WhatsApp da clínica — o aviso traz um link seguro para o painel, onde as fotos aparecem somente se ela autorizou.

Enquanto a API não estiver ativa, tudo continua funcionando com links do WhatsApp (wa.me) e a cliente pode baixar/compartilhar a própria simulação.

---

## 7. Segurança e LGPD

- Chaves de API apenas no servidor; nada sensível vai para o navegador.
- Fotos faciais: validadas, re-codificadas (remove metadados/GPS e neutraliza arquivos maliciosos), criptografadas e **apagadas automaticamente após `RETENTION_DAYS`** (padrão 30). A cliente pode apagar tudo na hora; a equipe também.
- Consentimento registrado com data, hora, IP e versão do termo.
- Painel: senha com bcrypt, sessão em cookie HttpOnly/SameSite=Strict, proteção CSRF, bloqueio após tentativas, níveis de acesso, registro de auditoria.
- Limites de requisições contra abuso, CSP rígida, HSTS em produção, logs estruturados sem dados pessoais (`/healthz` para monitoramento).
- O provedor de IA atua como operador de dados; isso está informado na Política de Privacidade (que deve ser revisada pela clínica/assessoria jurídica).

**Antes e depois:** a galeria inclui os resultados enviados. Publique resultados apenas com autorização por escrito das pacientes e observando as normas de publicidade do conselho profissional da Dra. Jullyana.

---

## 8. Personalizar

Tudo pelo painel: número do WhatsApp, mensagens automáticas, textos da página inicial e da seção Sobre, fotos principais, logotipo, procedimentos, preços, fotos do catálogo (hoje são ilustrações — troque em *Procedimentos → Trocar fotografia*) e galeria.
A seção **Sobre** usa um texto de apresentação genérico, sem citar formação ou registros: substitua pela história real da Dra. Jullyana em *Configurações*.

---

## 9. Sistema da Clínica (`/sistema`)

Sistema de gestão completo, adaptado do sistema da JF Celulares para clínica de estética, com **dados totalmente separados** (tabelas, funções, fotos e robô com prefixo `clin_` no Supabase).

**O que tem:** Agenda · Atendimentos (ficha com anamnese, queixa, profissional, lote do produto, fotos e assinatura) · Orçamentos · **Solicitações do site** · Clientes · Vendas/PDV · Produtos e insumos (estoque) · Robô WhatsApp · Pós-venda (retorno de 15 dias) · Procedimentos (já vêm cadastrados com os preços do site) · Financeiro · Caixa · Crediário · Relatórios · Equipe.

**Integração com o site:** todo pedido de agendamento e toda avaliação com IA aparecem sozinhos em *Solicitações do site*, com nome, WhatsApp, procedimento, preço, observações e o botão *Ver no painel do site*. As fotos faciais **não** vão para o sistema; continuam criptografadas só no site.

**Primeiro acesso (faça logo após publicar):** abra `https://SEU-SITE/sistema`, crie a conta com o e-mail da Dra. Jullyana e crie a clínica. A primeira conta vira proprietária; depois disso ninguém mais consegue criar outra clínica. Convide a equipe em *Equipe*.

**Configurações no Supabase (painel):**
1. *Authentication → URL Configuration*: adicione `https://SEU-SITE/sistema` às Redirect URLs.
2. *Edge Functions → Secrets* (somente se for usar o robô de WhatsApp da clínica): `CLIN_WHATSAPP_TOKEN`, `CLIN_WHATSAPP_PHONE_NUMBER_ID`, `CLIN_META_APP_SECRET`, `CLIN_WHATSAPP_VERIFY_TOKEN`. O robô da clínica nunca usa as credenciais da JF.
3. Webhook do robô: `https://byjcknmrprwiyswgklda.supabase.co/functions/v1/clin-robo`.

**Variáveis do site (Render):** `SISTEMA_SUPABASE_URL`, `SISTEMA_SUPABASE_KEY` (chave pública) e `SISTEMA_TOKEN` (secreta). Para trocar o token: gere um novo, salve no Render e grave o SHA-256 dele em `clin_integracao` (ver `supabase/migrations/`).

**Banco do site no mesmo Supabase:** use a connection string do Supabase em `DATABASE_URL` e `DB_SCHEMA=jullyana`; as tabelas do site ficam isoladas nesse schema.
