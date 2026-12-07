'use strict';
// Validação e re-codificação de imagens. Toda imagem enviada é decodificada e re-gerada
// pelo sharp: isso descarta metadados (EXIF/GPS) e neutraliza arquivos maliciosos disfarçados.
const sharp = require('sharp');
const db = require('./db');

sharp.cache(false);
const ACCEPTED = new Set(['jpeg', 'png', 'webp', 'gif', 'avif', 'heif', 'tiff']);

class ImageError extends Error {
  constructor(msg) {
    super(msg);
    this.status = 400;
    this.expose = true;
  }
}

async function inspect(buf) {
  let meta;
  try {
    meta = await sharp(buf, { limitInputPixels: 50e6 }).metadata();
  } catch {
    throw new ImageError('Arquivo de imagem inválido ou corrompido.');
  }
  if (!ACCEPTED.has(meta.format)) throw new ImageError('Formato de imagem não suportado. Envie JPG, PNG ou WEBP.');
  if (!meta.width || !meta.height || meta.width < 200 || meta.height < 200) {
    throw new ImageError('A imagem é muito pequena. Envie uma foto com pelo menos 200×200 pixels.');
  }
  return meta;
}

/** Imagens públicas do site (procedimentos, galeria, retrato). Salva no banco e retorna o id. */
async function savePublicImage(buf, client = db) {
  await inspect(buf);
  const base = sharp(buf, { limitInputPixels: 50e6 }).rotate();
  const { data, info } = await base.clone()
    .resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 84 }).toBuffer({ resolveWithObject: true });
  const thumb = await base.clone().resize({ width: 640, height: 640, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 }).toBuffer();
  const row = await client.query(
    'INSERT INTO images (mime, data, thumb, width, height) VALUES ($1,$2,$3,$4,$5) RETURNING id',
    ['image/webp', data, thumb, info.width, info.height]
  );
  return row.rows[0].id;
}

/** Fotos faciais: normaliza orientação, remove metadados, limita a 1600px, JPEG. */
async function normalizeFacePhoto(buf) {
  await inspect(buf);
  const { data, info } = await sharp(buf, { limitInputPixels: 50e6 })
    .rotate()
    .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, mime: 'image/jpeg' };
}

/**
 * Ajusta a simulação ao tamanho exato da foto original (para o comparador deslizante alinhar)
 * e aplica o selo "Simulação ilustrativa".
 */
async function finalizeSimulation(simBuf, width, height) {
  const resized = await sharp(simBuf, { limitInputPixels: 50e6 })
    .rotate()
    .resize(width, height, { fit: 'cover', position: 'centre' })
    .toBuffer();
  const fs = Math.max(13, Math.round(width / 42));
  const padX = Math.round(fs * 0.9);
  const label = 'SIMULAÇÃO ILUSTRATIVA · NÃO É PROMESSA DE RESULTADO';
  const boxW = Math.min(width - 2 * padX, Math.round(label.length * fs * 0.62) + padX * 2);
  const boxH = Math.round(fs * 2.1);
  const svg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <rect x="${(width - boxW) / 2}" y="${height - boxH - padX}" rx="${boxH / 2}" width="${boxW}" height="${boxH}" fill="rgba(14,13,11,0.55)"/>
      <text x="50%" y="${height - padX - boxH / 2}" dominant-baseline="central" text-anchor="middle"
        font-family="Helvetica, Arial, sans-serif" font-size="${fs}" letter-spacing="1.5" fill="#F3E7CF">${label}</text>
    </svg>`
  );
  const out = await sharp(resized).composite([{ input: svg, top: 0, left: 0 }]).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
  return { data: out, width, height, mime: 'image/jpeg' };
}

module.exports = { savePublicImage, normalizeFacePhoto, finalizeSimulation, ImageError, inspect };
