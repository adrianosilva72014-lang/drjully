'use strict';
// Integração com o Sistema da Clínica (Supabase, tabelas clin_): cada pedido de agendamento e cada
// avaliação com IA feitos no site entram no sistema em "Solicitações do site".
// A chamada usa uma chave secreta (SISTEMA_TOKEN) conferida pelo banco; nunca vai para o navegador.
const config = require('./config');
const log = require('./logger');

const ativo = () => !!(config.sistema.url && config.sistema.key && config.sistema.token);

/**
 * Envia (ou atualiza, pelo mesmo `ref`) uma solicitação no sistema. Nunca lança erro:
 * se o sistema estiver fora do ar, o site continua funcionando e a falha fica no log.
 */
async function enviarSolicitacao(dados) {
  if (!ativo()) return { ok: false, motivo: 'nao_configurado' };
  const url = `${config.sistema.url}/rest/v1/rpc/clin_site_solicitacao`;
  const body = JSON.stringify({ p_token: config.sistema.token, p_dados: dados });
  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { apikey: config.sistema.key, 'Content-Type': 'application/json' },
        body,
        signal: AbortSignal.timeout(10000),
      });
      const txt = await r.text();
      if (r.ok) {
        const j = JSON.parse(txt || '{}');
        if (j.ok) return j;
        log.warn('sistema_recusou', { motivo: j.motivo || 'desconhecido', ref: dados.ref });
        return j;
      }
      // erro do servidor/limite: tenta de novo; erro de autorização/validação: não adianta repetir
      if (r.status < 500 && r.status !== 429) {
        log.error('sistema_erro', { status: r.status, ref: dados.ref, detalhe: txt.slice(0, 160) });
        return { ok: false, motivo: `http_${r.status}` };
      }
    } catch (e) {
      log.warn('sistema_falha_rede', { tentativa, ref: dados.ref, err: String(e.message).slice(0, 120) });
    }
    await new Promise((res) => setTimeout(res, 600 * tentativa));
  }
  log.error('sistema_indisponivel', { ref: dados.ref });
  return { ok: false, motivo: 'indisponivel' };
}

module.exports = { enviarSolicitacao, ativo };
