'use strict';
// Política de retenção (LGPD): fotografias faciais e simulações são excluídas automaticamente
// após RETENTION_DAYS dias. Os dados de contato da solicitação permanecem para o atendimento.
const db = require('./db');
const config = require('./config');
const log = require('./logger');

async function purgeExpired() {
  const days = Math.max(1, config.retentionDays);
  const r = await db.query(
    `WITH del AS (
       DELETE FROM assessment_files f USING assessments a
       WHERE f.assessment_id=a.id AND a.created_at < now() - ($1 || ' days')::interval
       RETURNING f.assessment_id)
     UPDATE assessments SET files_purged_at=now(), sim_status=CASE WHEN sim_status='pronto' THEN 'expirado' ELSE sim_status END
     WHERE id IN (SELECT DISTINCT assessment_id FROM del)`,
    [String(days)]
  );
  await db.query('DELETE FROM sessions WHERE expires_at < now()');
  if (r.rowCount) log.info('retention_purged', { assessments: r.rowCount, days });
  return r.rowCount;
}

/** Simulações interrompidas por reinício do servidor ficam marcadas para nova tentativa. */
async function recoverInterrupted() {
  await db.query(
    "UPDATE assessments SET sim_status='erro', sim_error='A simulação foi interrompida. Toque em gerar novamente.' WHERE sim_status='processando'"
  );
}

function start() {
  const tick = () => purgeExpired().catch((e) => log.error('retention_failed', { err: e.message }));
  tick();
  return setInterval(tick, 60 * 60 * 1000).unref();
}

module.exports = { purgeExpired, recoverInterrupted, start };
