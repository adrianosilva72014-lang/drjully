'use strict';
// Dados iniciais (executado uma única vez, na primeira inicialização com banco vazio).
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const db = require('./db');
const config = require('./config');
const log = require('./logger');
const { savePublicImage } = require('./images');
const { randomToken } = require('./crypto');

const DEFAULT_SITE = {
  brand_name: 'Dra. Jullyana Santana',
  specialty: 'Estética Avançada',
  hero_title: 'Sua beleza, sua identidade.',
  hero_subtitle: 'Descubra possibilidades de realçar sua beleza com uma experiência personalizada.',
  whatsapp_number: '',
  whatsapp_default_message: 'Olá, Dra. Jullyana! Vim pelo site e gostaria de agendar uma avaliação.',
  whatsapp_procedure_message:
    'Olá, Dra. Jullyana! Vim pelo site e tenho interesse em {procedimento}. Gostaria de consultar valores e horários disponíveis.',
  instagram: 'dra.jullyanasantana',
  address: '',
  hours: '',
  about_title: 'Beleza com identidade',
  about_text:
    'Cada atendimento começa pela escuta. Os protocolos são pensados de forma personalizada, para tratar cada queixa de forma única — com a proposta de suavizar as marcas do tempo com naturalidade e realçar aquilo que já é seu.\n\nUm espaço criado para que você se sinta acolhida em cada etapa: da primeira conversa à avaliação e ao cuidado depois do procedimento.',
  seo_description:
    'Dra. Jullyana Santana — Estética Avançada. Toxina botulínica, preenchimento labial, rinomodelação, mandíbula e perfiloplastia com protocolos personalizados. Agende sua avaliação pelo WhatsApp.',
  show_prices: true,
  hero_image_id: null,
  about_image_id: null,
  about_image2_id: null,
  logo_image_id: null,
};

const PROCEDURES = [
  {
    slug: 'rinomodelacao', name: 'Rinomodelação', price_cents: 85000, region: 'nariz', sim_angle: 'lateral', sort: 1,
    tagline: 'Harmonia e refinamento do nariz, sem cirurgia.',
    description:
      'Técnica minimamente invasiva com ácido hialurônico que pode suavizar irregularidades do dorso nasal e valorizar a ponta do nariz, buscando mais equilíbrio entre os traços do rosto. A indicação e o planejamento são definidos somente após avaliação individual.',
    details: ['Procedimento sem cirurgia', 'Realizado com ácido hialurônico', 'Indicação definida em avaliação individual', 'Resultados variam de pessoa para pessoa'],
    sim_prompt:
      'non-surgical rhinomodeling with hyaluronic acid filler: softly camouflage any dorsal hump so the nasal bridge looks straighter, and subtly lift and refine the nasal tip. Do not make the nose smaller or narrower overall.',
    image: 'ilustracao-rinomodelacao',
  },
  {
    slug: 'perfiloplastia', name: 'Perfiloplastia', price_cents: 255000, region: 'perfil', sim_angle: 'lateral', sort: 2,
    tagline: 'Equilíbrio entre nariz, lábios e queixo para um perfil harmônico.',
    description:
      'Planejamento integrado do perfil facial, que pode combinar o tratamento de nariz, lábios e queixo para alcançar proporções mais equilibradas. Um protocolo pensado para o seu rosto, definido após avaliação.',
    details: ['Abordagem integrada do perfil', 'Planejamento personalizado', 'Indicação definida em avaliação individual', 'Resultados variam de pessoa para pessoa'],
    sim_prompt:
      'facial profile harmonization (profiloplasty) combining subtle nose refinement, gentle lip balance and slightly more chin projection, so the side profile line from nose to lips to chin looks more harmonious.',
    image: 'ilustracao-perfiloplastia',
  },
  {
    slug: 'labios', name: 'Lábios', price_cents: 85000, region: 'labios', sim_angle: 'frontal', sort: 3,
    tagline: 'Contorno, volume e proporção na medida da sua beleza.',
    description:
      'Preenchimento labial com ácido hialurônico para realçar contorno, volume e proporção dos lábios, respeitando o formato natural da sua boca e o seu estilo.',
    details: ['Realizado com ácido hialurônico', 'Respeita o formato natural dos lábios', 'Indicação definida em avaliação individual', 'Resultados variam de pessoa para pessoa'],
    sim_prompt:
      'lip filler: slightly increase lip volume with a balanced proportion between upper and lower lip and a subtly more defined lip border. Keep the natural lip color, texture and mouth width.',
    image: 'ilustracao-labios',
  },
  {
    slug: 'mandibula', name: 'Mandíbula', price_cents: 85000, region: 'mandibula', sim_angle: 'frontal', sort: 4,
    tagline: 'Contorno definido e elegante para o rosto.',
    description:
      'Preenchimento estratégico da linha mandibular com ácido hialurônico para valorizar o contorno do rosto e o ângulo da mandíbula, buscando um resultado elegante e proporcional.',
    details: ['Realizado com ácido hialurônico', 'Valoriza o contorno do rosto', 'Indicação definida em avaliação individual', 'Resultados variam de pessoa para pessoa'],
    sim_prompt:
      'jawline contouring with filler: subtly sharpen and define the jawline and the mandibular angle, with a clean contour from chin to ear. Do not slim the cheeks or change the face width elsewhere.',
    image: 'ilustracao-mandibula',
  },
  {
    slug: 'botox', name: 'Botox', price_cents: 85000, region: 'testa', sim_angle: 'frontal', sort: 5,
    tagline: 'Expressões suavizadas, olhar descansado e naturalidade.',
    description:
      'Aplicação de toxina botulínica em protocolo personalizado, para tratar cada queixa de forma única: suavizar linhas de expressão da testa, entre as sobrancelhas e ao redor dos olhos, com naturalidade.',
    details: ['Toxina botulínica', 'Protocolo personalizado para cada queixa', 'Indicação definida em avaliação individual', 'Resultados variam de pessoa para pessoa'],
    sim_prompt:
      'botulinum toxin: soften the dynamic expression lines on the forehead, between the eyebrows (glabella) and the crow\'s feet around the eyes, keeping a natural, still expressive look and natural skin texture.',
    image: 'ilustracao-botox',
  },
];

const GALLERY = [
  ['clinica-logo', 'Nosso espaço', 'clinica'],
  ['clinica-sala', 'Sala de atendimento', 'clinica'],
  ['dra-recepcao', 'Dra. Jullyana Santana', 'profissional'],
  ['dra-atendimento', 'Atendimento', 'profissional'],
  ['dra-produtos', 'Dra. Jullyana Santana', 'profissional'],
  ['dra-labios', 'Dra. Jullyana Santana', 'profissional'],
  ['dra-toxina', 'Dra. Jullyana Santana', 'profissional'],
  ['resultado-01', 'Toxina botulínica · glabela', 'resultados'],
  ['resultado-02', 'Toxina botulínica · região dos olhos', 'resultados'],
  ['resultado-04', 'Toxina botulínica · testa', 'resultados'],
  ['resultado-03', 'Toxina botulínica · região dos olhos', 'resultados'],
  ['resultado-07', 'Toxina botulínica · glabela', 'resultados'],
  ['resultado-12', 'Toxina botulínica · testa', 'resultados'],
  ['resultado-06', 'Toxina botulínica · região dos olhos', 'resultados'],
  ['resultado-11', 'Toxina botulínica · testa', 'resultados'],
  ['resultado-05', 'Toxina botulínica · testa e glabela', 'resultados'],
  ['resultado-08', 'Toxina botulínica · testa e glabela', 'resultados'],
  ['resultado-09', 'Toxina botulínica · glabela', 'resultados'],
  ['resultado-10', 'Toxina botulínica · glabela', 'resultados'],
];

async function seedImages() {
  const dir = path.join(__dirname, '..', 'seed', 'images');
  const ids = {};
  if (!fs.existsSync(dir)) return ids;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.webp')) continue; // fotos da Dra. + ilustrações do catálogo
    ids[f.replace(/\.webp$/, '')] = await savePublicImage(fs.readFileSync(path.join(dir, f)), db);
  }
  return ids;
}

async function seed() {
  const done = await db.one("SELECT value FROM settings WHERE key='seeded'");
  if (!done) {
    log.info('seed_start');
    const img = await seedImages();
    const site = {
      ...DEFAULT_SITE,
      hero_image_id: img['dra-retrato'] || null,
      about_image_id: img['dra-recepcao'] || null,
      about_image2_id: img['logo-placa'] || null,
      whatsapp_number: process.env.WHATSAPP_PUBLIC_NUMBER || '',
    };
    await db.query('INSERT INTO settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO NOTHING', ['site', site]);
    for (const p of PROCEDURES) {
      await db.query(
        `INSERT INTO procedures (slug,name,tagline,description,details,price_cents,region,sim_angle,sim_prompt,image_id,sort)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT (slug) DO NOTHING`,
        [p.slug, p.name, p.tagline, p.description, JSON.stringify(p.details), p.price_cents, p.region, p.sim_angle,
          p.sim_prompt, img[p.image] || null, p.sort]
      );
    }
    let i = 0;
    for (const [key, caption, category] of GALLERY) {
      if (img[key]) await db.query('INSERT INTO gallery (image_id, caption, category, sort) VALUES ($1,$2,$3,$4)', [img[key], caption, category, i++]);
    }
    await db.query("INSERT INTO settings (key, value) VALUES ('seeded', 'true')");
    log.info('seed_done');
  }
  await ensureOwner();
}

async function ensureOwner() {
  const count = await db.one('SELECT count(*)::int AS n FROM users');
  if (count.n > 0) return;
  let { email, password, name } = config.admin;
  if (!email || !password) {
    if (config.isProd) {
      log.warn('admin_not_configured', { hint: 'Defina ADMIN_EMAIL e ADMIN_PASSWORD para criar o acesso da proprietária.' });
      return;
    }
    email = 'admin@localhost';
    password = randomToken(9);
    // Somente em desenvolvimento local: credencial temporária exibida no terminal.
    process.stdout.write(`\n  Painel (dev): ${email} / ${password}\n\n`);
  }
  if (password.length < 10) {
    log.warn('admin_password_too_short', { hint: 'ADMIN_PASSWORD precisa ter pelo menos 10 caracteres.' });
    return;
  }
  await db.query('INSERT INTO users (name,email,password_hash,role) VALUES ($1,$2,$3,$4)', [
    name, email.toLowerCase(), await bcrypt.hash(password, 12), 'proprietaria',
  ]);
  log.info('owner_created', { email: email.toLowerCase() });
}

module.exports = { seed, DEFAULT_SITE };
