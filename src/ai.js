'use strict';
// Integração real com serviço de edição de imagens por IA (OpenAI Images API ou Google Gemini).
// A chave fica somente no servidor. Nenhuma simulação é "inventada": sem chave configurada,
// a funcionalidade informa que está indisponível.
const config = require('./config');
const log = require('./logger');

class AiError extends Error {
  constructor(message, { retryable = false, userMessage } = {}) {
    super(message);
    this.retryable = retryable;
    this.userMessage = userMessage || 'Não foi possível gerar sua simulação agora. Tente novamente em instantes.';
  }
}

const INTENSITY = {
  sutil: 'Intensity: SUBTLE — a delicate, barely-there change, as a conservative first session would look.',
  moderada: 'Intensity: MODERATE — a noticeable but still natural and balanced change.',
};

function buildPrompt(procedurePrompt, intensity) {
  return [
    'You are editing a real client photo for an aesthetic clinic consultation. Create a photorealistic, ILLUSTRATIVE simulation of the following non-surgical aesthetic procedure:',
    procedurePrompt,
    INTENSITY[intensity] || INTENSITY.sutil,
    'STRICT IDENTITY RULES: it must remain exactly the same person. Keep identical facial identity, bone structure outside the treated area, skin tone, skin texture, pores, freckles, moles, eyes, eye color, eyebrows, eyelashes, hair, hairline, ears, expression, apparent age, makeup, jewelry, clothing, pose, head angle, camera framing, lighting and background.',
    'Change ONLY the treated area. Do not beautify, retouch or smooth the skin, do not slim the face, do not whiten teeth, do not add makeup, do not change the gender presentation.',
    'Output a single natural photograph with the same framing as the input. No text, no labels, no watermark, no borders, no side-by-side layout.',
  ].join('\n');
}

async function withTimeout(fn) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), config.ai.timeoutMs);
  try {
    return await fn(ctrl.signal);
  } catch (e) {
    if (e.name === 'AbortError') throw new AiError('ai_timeout', { retryable: true, userMessage: 'O serviço de simulação demorou mais que o esperado. Tente novamente.' });
    if (e instanceof AiError) throw e;
    throw new AiError(`ai_network: ${e.message}`, { retryable: true });
  } finally {
    clearTimeout(timer);
  }
}

function classifyHttp(status, bodyText) {
  const snippet = String(bodyText || '').slice(0, 300);
  if (status === 401 || status === 403) return new AiError(`ai_auth ${status}: ${snippet}`, { userMessage: 'A simulação está temporariamente indisponível.' });
  if (status === 429) return new AiError(`ai_rate_limited: ${snippet}`, { retryable: true, userMessage: 'Muitas simulações no momento. Tente novamente em alguns minutos.' });
  if (status >= 500) return new AiError(`ai_server ${status}: ${snippet}`, { retryable: true });
  if (/safety|moderation|policy|blocked/i.test(snippet)) {
    return new AiError(`ai_refused: ${snippet}`, { userMessage: 'Não conseguimos gerar a simulação com esta foto. Tente outra fotografia, bem iluminada e sem filtros.' });
  }
  return new AiError(`ai_bad_request ${status}: ${snippet}`);
}

async function openaiEdit(image, prompt) {
  const a = config.ai;
  const form = new FormData();
  form.append('model', a.openaiModel);
  form.append('prompt', prompt);
  form.append('image[]', new Blob([image.data], { type: image.mime }), 'foto.jpg');
  form.append('n', '1');
  form.append('size', 'auto');
  form.append('quality', a.openaiQuality);
  form.append('output_format', 'jpeg');
  // input_fidelity só existe na família gpt-image-1.x; modelos mais novos rejeitam o parâmetro.
  if (/^gpt-image-1/.test(a.openaiModel)) form.append('input_fidelity', 'high');
  return withTimeout(async (signal) => {
    const r = await fetch(`${a.openaiBase}/v1/images/edits`, {
      method: 'POST', headers: { Authorization: `Bearer ${a.openaiKey}` }, body: form, signal,
    });
    const text = await r.text();
    if (!r.ok) throw classifyHttp(r.status, text);
    let json;
    try { json = JSON.parse(text); } catch { throw new AiError('ai_invalid_json', { retryable: true }); }
    const b64 = json?.data?.[0]?.b64_json;
    if (!b64) throw new AiError('ai_empty_response');
    return Buffer.from(b64, 'base64');
  });
}

async function geminiEdit(image, prompt) {
  const a = config.ai;
  const body = {
    contents: [{ role: 'user', parts: [{ inline_data: { mime_type: image.mime, data: image.data.toString('base64') } }, { text: prompt }] }],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
  };
  return withTimeout(async (signal) => {
    const r = await fetch(`${a.geminiBase}/v1beta/models/${encodeURIComponent(a.geminiModel)}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': a.geminiKey }, body: JSON.stringify(body), signal,
    });
    const text = await r.text();
    if (!r.ok) throw classifyHttp(r.status, text);
    let json;
    try { json = JSON.parse(text); } catch { throw new AiError('ai_invalid_json', { retryable: true }); }
    if (json?.promptFeedback?.blockReason) throw classifyHttp(400, `blocked ${json.promptFeedback.blockReason}`);
    const parts = json?.candidates?.[0]?.content?.parts || [];
    const img = parts.find((p) => p.inline_data?.data || p.inlineData?.data);
    if (!img) {
      const reason = json?.candidates?.[0]?.finishReason || 'no_image';
      throw classifyHttp(400, `no image returned (${reason}) safety`);
    }
    return Buffer.from((img.inline_data || img.inlineData).data, 'base64');
  });
}

/**
 * Gera a simulação. Faz até 3 tentativas para falhas temporárias (rede, 429, 5xx, timeout).
 * @returns {Promise<Buffer>} imagem gerada (bruta, antes do pós-processamento)
 */
async function simulate(image, procedurePrompt, intensity = 'sutil') {
  if (!config.aiConfigured()) {
    throw new AiError('ai_not_configured', { userMessage: 'A simulação por IA ainda não foi ativada pela clínica.' });
  }
  const prompt = buildPrompt(procedurePrompt, intensity);
  const run = config.ai.provider === 'gemini' ? geminiEdit : openaiEdit;
  const base = Number(process.env.AI_RETRY_BASE_MS || 2500);
  const delays = [0, base, base * 2.8];
  let last;
  for (let i = 0; i < delays.length; i++) {
    if (delays[i]) await new Promise((r) => setTimeout(r, delays[i]));
    try {
      const out = await run(image, prompt);
      log.info('ai_ok', { provider: config.ai.provider, attempt: i + 1 });
      return out;
    } catch (e) {
      last = e instanceof AiError ? e : new AiError(e.message);
      log.warn('ai_attempt_failed', { provider: config.ai.provider, attempt: i + 1, err: last.message.slice(0, 200) });
      if (!last.retryable) break;
    }
  }
  throw last;
}

module.exports = { simulate, buildPrompt, AiError };
