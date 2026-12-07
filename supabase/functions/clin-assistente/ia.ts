// IA do sistema da clínica: Groq (grátis) por padrão; usa a Claude se houver ANTHROPIC_API_KEY.
// Chaves próprias da clínica (CLIN_*) têm prioridade; sem elas, usa as chaves de IA do projeto.
export const env = (k: string, d = "") => Deno.env.get(k) ?? d;
export const envClin = (k: string, d = "") => Deno.env.get("CLIN_" + k) || Deno.env.get(k) || d;
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const modeloIA = () => envClin("ANTHROPIC_API_KEY") ? envClin("CLAUDE_MODEL", "claude-haiku-5-5") : envClin("GROQ_API_KEY") ? `groq:${envClin("GROQ_MODEL", "openai/gpt-oss-120b")}` : "nenhuma";

type Params = { system: string; messages: any[]; tools?: any[]; max_tokens?: number };

async function groq(p: Params) {
  const msgs: any[] = [{ role: "system", content: p.system }];
  for (const m of p.messages) {
    if (typeof m.content === "string") { msgs.push({ role: m.role, content: m.content }); continue; }
    if (m.role === "assistant") {
      const texto = m.content.filter((b: any) => b.type === "text").map((b: any) => b.text).join("\n");
      const calls = m.content.filter((b: any) => b.type === "tool_use").map((b: any) => ({ id: b.id, type: "function", function: { name: b.name, arguments: JSON.stringify(b.input ?? {}) } }));
      msgs.push(calls.length ? { role: "assistant", content: texto || null, tool_calls: calls } : { role: "assistant", content: texto });
    } else {
      for (const b of m.content) {
        if (b.type === "tool_result") msgs.push({ role: "tool", tool_call_id: b.tool_use_id, content: typeof b.content === "string" ? b.content : JSON.stringify(b.content) });
        else if (b.type === "text") msgs.push({ role: "user", content: b.text });
      }
    }
  }
  const body = {
    model: envClin("GROQ_MODEL", "openai/gpt-oss-120b"), messages: msgs, reasoning_effort: "low",
    max_tokens: Math.min(2000, Math.max(800, p.max_tokens ?? 900)),
    ...(p.tools?.length ? { tools: p.tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.input_schema } })) } : {}),
  };
  for (let tentativa = 0; ; tentativa++) {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST", headers: { Authorization: `Bearer ${envClin("GROQ_API_KEY")}`, "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    if (r.status === 429 && tentativa < 2) { await sleep(Math.min(20, Number(r.headers.get("retry-after")) || 8) * 1000); continue; }
    if (!r.ok) throw new Error(`Groq ${r.status}: ${JSON.stringify(j?.error ?? j).slice(0, 400)}`);
    const msg = j.choices?.[0]?.message ?? {};
    const content: any[] = [];
    if (msg.content) content.push({ type: "text", text: msg.content });
    for (const c of msg.tool_calls ?? []) {
      let input = {};
      try { input = JSON.parse(c.function?.arguments || "{}"); } catch (_) { /* argumento inválido vira vazio */ }
      content.push({ type: "tool_use", id: c.id, name: c.function?.name, input });
    }
    return { content, stop_reason: msg.tool_calls?.length ? "tool_use" : "end_turn" };
  }
}

async function claude(p: Params) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": envClin("ANTHROPIC_API_KEY"), "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: envClin("CLAUDE_MODEL", "claude-haiku-5-5"), max_tokens: p.max_tokens ?? 900,
      system: [{ type: "text", text: p.system, cache_control: { type: "ephemeral" } }],
      messages: p.messages, ...(p.tools?.length ? { tools: p.tools } : {}),
    }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`Claude ${r.status}: ${JSON.stringify(j).slice(0, 400)}`);
  return j;
}

export async function ia(p: Params): Promise<{ content: any[]; stop_reason: string }> {
  if (envClin("ANTHROPIC_API_KEY")) return await claude(p);
  if (envClin("GROQ_API_KEY")) return await groq(p);
  throw new Error("Nenhuma IA configurada: cadastre GROQ_API_KEY (grátis) nos Secrets das funções");
}

export const textoDe = (r: { content: any[] }) => r.content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
