'use strict';
// Simuladores locais da OpenAI, Gemini e WhatsApp Graph API — usados SOMENTE nos testes automatizados,
// para validar o código de integração real (formato das requisições, respostas, falhas e novas tentativas).
const http = require('http');
const sharp = require('sharp');

function startMock(port) {
  const state = { calls: [], aiMode: 'ok', failOnce: false };
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks);
    const call = { method: req.method, url: req.url, headers: req.headers, body };
    state.calls.push(call);
    const json = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };

    if (req.url === '/v1/images/edits') {
      if (req.headers.authorization !== 'Bearer test-openai') return json(401, { error: { message: 'bad key' } });
      const text = body.toString('latin1');
      if (!text.includes('name="image[]"') || !text.includes('name="prompt"') || !text.includes('name="model"')) {
        return json(400, { error: { message: 'missing fields' } });
      }
      if (state.failOnce) { state.failOnce = false; return json(500, { error: { message: 'temporary' } }); }
      if (state.aiMode === 'refuse') return json(400, { error: { message: 'Your request was rejected by the safety system.', code: 'moderation_blocked' } });
      // devolve uma imagem com proporção diferente, para testar o ajuste ao tamanho original
      const img = await sharp({ create: { width: 1024, height: 1536, channels: 3, background: '#d8b48a' } }).jpeg().toBuffer();
      return json(200, { data: [{ b64_json: img.toString('base64') }] });
    }
    const gm = req.url.match(/^\/v1beta\/models\/([^:]+):generateContent$/);
    if (gm) {
      if (req.headers['x-goog-api-key'] !== 'test-gemini') return json(403, { error: { message: 'bad key' } });
      const j = JSON.parse(body.toString());
      if (!j.contents?.[0]?.parts?.[0]?.inline_data?.data) return json(400, { error: { message: 'no image' } });
      const img = await sharp({ create: { width: 800, height: 1000, channels: 3, background: '#c9a56a' } }).png().toBuffer();
      return json(200, { candidates: [{ content: { parts: [{ text: 'ok' }, { inlineData: { mimeType: 'image/png', data: img.toString('base64') } }] } }] });
    }
    if (req.url === '/rest/v1/rpc/clin_site_solicitacao') {
      if (req.headers.apikey !== 'sb_publishable_teste') return json(401, { message: 'apikey' });
      const j = JSON.parse(body.toString());
      if (j.p_token !== 'segredo-do-sistema') return json(403, { code: '42501', message: 'não autorizado' });
      call.json = j;
      return json(200, { ok: true, id: 's' + j.p_dados.ref });
    }
    const wm = req.url.match(/^\/v21\.0\/PNID\/(media|messages)$/);
    if (wm) {
      if (req.headers.authorization !== 'Bearer test-wa') return json(401, { error: { code: 190, message: 'token' } });
      if (wm[1] === 'media') return json(200, { id: 'media-123' });
      const j = JSON.parse(body.toString());
      call.json = j;
      if (j.to === '5511900000000') return json(400, { error: { code: 131026, message: 'undeliverable' } });
      return json(200, { messaging_product: 'whatsapp', messages: [{ id: 'wamid.' + state.calls.length }] });
    }
    json(404, { error: { message: 'not found' } });
  });
  return new Promise((resolve) => server.listen(port, () => resolve({ server, state })));
}

module.exports = { startMock };
