'use strict';
// Orquestra a geração da simulação: escolhe a foto, chama a IA, pós-processa, criptografa e salva.
const db = require('./db');
const config = require('./config');
const log = require('./logger');
const ai = require('./ai');
const wa = require('./whatsapp');
const { encrypt, decrypt } = require('./crypto');
const { finalizeSimulation } = require('./images');

const running = new Set();

async function storeFile(assessmentId, kind, img, extra = {}, client = db) {
  const enc = encrypt(img.data);
  const r = await client.query(
    `INSERT INTO assessment_files (assessment_id,kind,source_kind,intensity,mime,iv,tag,data,width,height)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
    [assessmentId, kind, extra.source_kind || null, extra.intensity || null, img.mime, enc.iv, enc.tag, enc.data, img.width, img.height]
  );
  return r.rows[0].id;
}

async function loadFile(where, params) {
  const f = await db.one(`SELECT * FROM assessment_files WHERE ${where} LIMIT 1`, params);
  if (!f) return null;
  return { ...f, buffer: decrypt({ iv: f.iv, tag: f.tag, data: f.data }) };
}

async function pickSource(assessmentId, angle) {
  const rows = await db.many('SELECT kind FROM assessment_files WHERE assessment_id=$1 AND kind IN (\'frontal\',\'direita\',\'esquerda\')', [assessmentId]);
  const have = new Set(rows.map((r) => r.kind));
  const order = angle === 'lateral' ? ['direita', 'esquerda', 'frontal']
    : ['frontal', 'direita', 'esquerda'].includes(angle) ? [angle, 'frontal', 'direita', 'esquerda'] : ['frontal', 'direita', 'esquerda'];
  return order.find((k) => have.has(k)) || null;
}

function formatDate(d) {
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }).format(new Date(d));
}

/** Notifica a clínica (modelo aprovado, só texto + link seguro para o painel). Nunca lança erro. */
async function notifyClinic(assessment, motivo = 'Nova avaliação') {
  const to = config.whatsapp.clinicNotifyPhone;
  if (!to || !config.whatsappConfigured()) return false;
  try {
    await wa.sendTemplate(to, config.whatsapp.templateClinic, [
      motivo,
      assessment.name,
      assessment.phone,
      assessment.procedure_name || '-',
      formatDate(assessment.created_at),
      `${config.publicUrl}/admin/#/avaliacoes/${assessment.id}`,
    ], { assessment_id: assessment.id });
    await db.query('UPDATE assessments SET clinic_notified_at=now() WHERE id=$1', [assessment.id]);
    return true;
  } catch (e) {
    log.warn('clinic_notify_failed', { id: assessment.id, err: String(e.message).slice(0, 200) });
    return false;
  }
}

/** Gera uma simulação. Não lança: o resultado fica registrado em sim_status/sim_error. */
async function runSimulation(assessmentId, { angle, intensity = 'sutil' } = {}) {
  if (running.has(assessmentId)) return;
  running.add(assessmentId);
  try {
    const a = await db.one(
      `SELECT a.*, p.sim_prompt, p.sim_angle, p.name AS pname FROM assessments a
       LEFT JOIN procedures p ON p.id=a.procedure_id WHERE a.id=$1`, [assessmentId]
    );
    if (!a) return;
    const source = await pickSource(assessmentId, angle || a.sim_angle || 'frontal');
    if (!source) {
      await db.query("UPDATE assessments SET sim_status='erro', sim_error=$2, updated_at=now() WHERE id=$1", [assessmentId, 'Nenhuma fotografia disponível.']);
      return;
    }
    await db.query("UPDATE assessments SET sim_status='processando', sim_error='', updated_at=now() WHERE id=$1", [assessmentId]);
    const photo = await loadFile('assessment_id=$1 AND kind=$2', [assessmentId, source]);
    const prompt = a.sim_prompt || `subtle aesthetic enhancement related to: ${a.procedure_name}`;
    const raw = await ai.simulate({ data: photo.buffer, mime: photo.mime }, prompt, intensity);
    const final = await finalizeSimulation(raw, photo.width, photo.height);
    await storeFile(assessmentId, 'simulacao', final, { source_kind: source, intensity });
    await db.query("UPDATE assessments SET sim_status='pronto', sim_error='', sim_count=sim_count+1, updated_at=now() WHERE id=$1", [assessmentId]);
  } catch (e) {
    const msg = e.userMessage || 'Não foi possível gerar sua simulação agora. Tente novamente em instantes.';
    log.error('simulation_failed', { id: assessmentId, err: String(e.message).slice(0, 300) });
    await db.query("UPDATE assessments SET sim_status='erro', sim_error=$2, updated_at=now() WHERE id=$1", [assessmentId, msg]).catch(() => {});
  } finally {
    running.delete(assessmentId);
    const a = await db.one('SELECT * FROM assessments WHERE id=$1', [assessmentId]).catch(() => null);
    if (a && !a.clinic_notified_at) await notifyClinic(a, 'Nova avaliação pelo site');
  }
}

module.exports = { runSimulation, storeFile, loadFile, notifyClinic, isRunning: (id) => running.has(id) };
