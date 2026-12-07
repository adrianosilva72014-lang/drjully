'use strict';
// Páginas públicas renderizadas no servidor (SEO: conteúdo completo no HTML, dados estruturados, OG).
const db = require('./db');
const config = require('./config');
const wa = require('./whatsapp');
const { getSite, escapeHtml: e, formatBRL } = require('./util');

const ASSET_V = Date.now().toString(36); // invalida cache de CSS/JS a cada deploy
const img = (id, thumb) => (id ? `/media/${id}.webp${thumb ? '?s=thumb' : ''}` : '');
const abs = (p) => (p.startsWith('http') ? p : `${config.publicUrl}${p}`);

const ICON = {
  shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" d="M12 3 5 6v5c0 4.4 3 8.3 7 10 4-1.7 7-5.6 7-10V6l-7-3Z"/><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" d="m9 12 2 2 4-4"/></svg>',
  user: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.8" fill="none" stroke="currentColor" stroke-width="1.5"/><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" d="M4.8 20c1.3-3.4 4-5.2 7.2-5.2s5.9 1.8 7.2 5.2"/></svg>',
  heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10Z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" d="M12 5v14M5 12h14"/></svg>',
  left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" d="M15 6l-6 6 6 6"/></svg>',
  right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" d="M9 6l6 6-6 6"/></svg>',
  wa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91A9.85 9.85 0 0 0 12.04 2Zm0 18.15h-.01a8.23 8.23 0 0 1-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24a8.24 8.24 0 0 1 8.24 8.25c0 4.54-3.7 8.23-8.23 8.23Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.16.24-.64.8-.78.97-.14.16-.29.18-.54.06-.25-.12-1.05-.39-1.99-1.23a7.48 7.48 0 0 1-1.38-1.72c-.14-.25-.02-.38.11-.5.11-.11.25-.29.37-.43.12-.15.16-.25.25-.41.08-.17.04-.31-.02-.43-.06-.13-.56-1.35-.77-1.85-.2-.48-.41-.42-.56-.42h-.48a.92.92 0 0 0-.66.31c-.23.25-.87.85-.87 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.25 3.74.59.26 1.05.41 1.41.52.6.19 1.14.16 1.56.1.48-.07 1.47-.6 1.68-1.18.21-.58.21-1.08.14-1.18-.06-.1-.22-.16-.47-.28Z"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" d="M5 12h14M13 6l6 6-6 6"/></svg>',
  ig: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="17.4" cy="6.6" r="1.1" fill="currentColor"/></svg>',
  spark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.5c.4 4.6 2.9 7.1 7.5 7.5-4.6.4-7.1 2.9-7.5 7.5-.4-4.6-2.9-7.1-7.5-7.5 4.6-.4 7.1-2.9 7.5-7.5Zm6.5 12c.2 2 1.2 3 3 3.2-1.8.2-2.8 1.2-3 3.3-.2-2.1-1.2-3.1-3-3.3 1.8-.2 2.8-1.2 3-3.2Z"/></svg>',
};

function waHref(site, text) {
  return wa.waLink(site.whatsapp_number, text) || '#contato';
}

function layout({ site, title, description, canonical, ogImage, body, jsonld, bodyClass = '' }) {
  const brand = e(site.brand_name || 'Dra. Jullyana Santana');
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${e(title)}</title>
<meta name="description" content="${e(description)}">
<link rel="canonical" href="${e(abs(canonical))}">
<meta name="theme-color" content="#F7F2EA">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta property="og:type" content="website">
<meta property="og:locale" content="pt_BR">
<meta property="og:site_name" content="${brand}">
<meta property="og:title" content="${e(title)}">
<meta property="og:description" content="${e(description)}">
<meta property="og:url" content="${e(abs(canonical))}">
${ogImage ? `<meta property="og:image" content="${e(abs(ogImage))}">` : ''}
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/img/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/img/apple-touch-icon.png">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="preload" href="/fonts/cormorant-garamond-latin-500-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/manrope-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/css/site.css?v=${ASSET_V}">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body class="${bodyClass}">
${body}
<script src="/js/site.js?v=${ASSET_V}" defer></script>
</body>
</html>`;
}

function monogram() {
  return '<span class="mono" aria-hidden="true"><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="22.5" fill="none" stroke="currentColor" stroke-width="1"/><text x="24" y="30.5" text-anchor="middle" font-family="Cormorant Garamond, serif" font-size="19" font-style="italic" fill="currentColor">JS</text></svg></span>';
}

function header(site, { solid = false } = {}) {
  return `
<a class="skip" href="#conteudo">Pular para o conteúdo</a>
<header class="nav ${solid ? 'nav--solid' : ''}" data-nav>
  <a class="brand" href="/" aria-label="${e(site.brand_name)} — início">
    ${site.logo_image_id ? `<img src="${img(site.logo_image_id, true)}" alt="" class="brand__logo">` : monogram()}
    <span class="brand__txt"><span class="brand__name">Jullyana Santana</span>
    <span class="brand__sub">${e(site.specialty || 'Estética Avançada')}</span></span>
  </a>
  <nav class="nav__links" aria-label="Principal">
    <a href="/#procedimentos">Procedimentos</a>
    <a href="/#resultados">Resultados</a>
    <a href="/#simulacao">Simulação com IA</a>
    <a href="/#sobre">Sobre</a>
    <a href="/#duvidas">Dúvidas</a>
  </nav>
  <button class="btn btn--dark btn--sm nav__cta" data-book>${ICON.wa}<span>Agendar</span></button>
  <button class="nav__menu" aria-label="Abrir menu" aria-expanded="false" data-menu-toggle><span></span><span></span></button>
</header>
<div class="menu-sheet" data-menu hidden>
  <nav aria-label="Menu">
    <a href="/#procedimentos">Procedimentos</a>
    <a href="/#resultados">Resultados</a>
    <a href="/avaliacao">Simulação com IA</a>
    <a href="/#sobre">Sobre a Dra. Jullyana</a>
    <a href="/#duvidas">Dúvidas</a>
  </nav>
  <div class="menu-sheet__foot">
    <button class="btn btn--gold btn--block btn--lg" data-book>${ICON.wa}<span>Agendar pelo WhatsApp</span></button>
    ${site.instagram ? `<a class="menu-sheet__ig" href="https://instagram.com/${e(site.instagram)}" target="_blank" rel="noopener">${ICON.ig}@${e(site.instagram)}</a>` : ''}
  </div>
</div>`;
}

function footer(site, { dock = true } = {}) {
  return `
<footer class="footer">
  <div class="footer__top">
    <div class="footer__brand">
      ${monogram()}
      <span class="brand__name">Jullyana Santana</span>
      <span class="brand__sub">${e(site.specialty || 'Estética Avançada')}</span>
      <p class="footer__claim">Beleza com identidade.</p>
    </div>
    <div class="footer__cols">
      <div>
        <h4>Navegue</h4>
        <a href="/#procedimentos">Procedimentos</a>
        <a href="/#resultados">Resultados</a>
        <a href="/avaliacao">Simulação com IA</a>
        <a href="/#duvidas">Dúvidas frequentes</a>
      </div>
      <div>
        <h4>Contato</h4>
        ${site.whatsapp_number ? `<a href="${e(waHref(site, site.whatsapp_default_message))}" target="_blank" rel="noopener">WhatsApp</a>` : '<button class="footer__link" data-book>WhatsApp</button>'}
        ${site.instagram ? `<a href="https://instagram.com/${e(site.instagram)}" target="_blank" rel="noopener">@${e(site.instagram)}</a>` : ''}
        ${site.address ? `<span>${e(site.address)}</span>` : ''}
        ${site.hours ? `<span>${e(site.hours)}</span>` : ''}
      </div>
    </div>
  </div>
  <p class="footer__legal">
    © ${new Date().getFullYear()} ${e(site.brand_name)} · ${e(site.specialty)} ·
    <a href="/privacidade">Privacidade e LGPD</a><br>
    As informações deste site têm caráter informativo e não substituem a avaliação individual.
  </p>
</footer>
<button class="fab" data-book aria-label="Falar pelo WhatsApp">${ICON.wa}</button>
${dock ? `<div class="dock" data-dock>
  <a class="btn btn--glass-dark dock__ai" href="/avaliacao">${ICON.spark}<span>Simular com IA</span></a>
  <button class="btn btn--gold dock__wa" data-book>${ICON.wa}<span>Agendar</span></button>
</div>` : ''}
${bookingSheet()}`;
}

function bookingSheet() {
  return `
<div class="sheet" data-sheet hidden>
  <div class="sheet__backdrop" data-sheet-close></div>
  <div class="sheet__panel" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
    <div class="sheet__grip" aria-hidden="true"></div>
    <button class="sheet__close" data-sheet-close aria-label="Fechar">×</button>
    <form class="sheet__form" data-lead-form novalidate>
      <p class="eyebrow">Atendimento</p>
      <h3 id="sheet-title" class="display-sm">Vamos conversar?</h3>
      <p class="muted">Conte rapidinho o que você procura. Abriremos o WhatsApp com sua mensagem pronta.</p>
      <div class="seg" role="radiogroup" aria-label="Tipo de contato">
        <label><input type="radio" name="kind" value="agendamento" checked><span>Agendar</span></label>
        <label><input type="radio" name="kind" value="informacao"><span>Tirar dúvidas</span></label>
      </div>
      <label class="field"><span>Seu nome</span><input name="name" autocomplete="given-name" required maxlength="80" placeholder="Como podemos te chamar?"></label>
      <label class="field"><span>Procedimento de interesse</span>
        <select name="procedure_id" data-proc-select><option value="">Ainda não sei / Avaliação</option></select></label>
      <fieldset class="chips"><legend>Melhor período</legend>
        <label><input type="radio" name="preferred" value="Manhã"><span>Manhã</span></label>
        <label><input type="radio" name="preferred" value="Tarde"><span>Tarde</span></label>
        <label><input type="radio" name="preferred" value="Noite"><span>Noite</span></label>
      </fieldset>
      <input type="text" name="website" tabindex="-1" autocomplete="off" class="hp" aria-hidden="true">
      <p class="form-error" data-error role="alert"></p>
      <button class="btn btn--gold btn--block btn--lg" type="submit">${ICON.wa}<span>Continuar no WhatsApp</span></button>
    </form>
    <div class="sheet__done" data-done hidden>
      <div class="check" aria-hidden="true"></div>
      <h3 class="display-sm">Tudo pronto</h3>
      <p class="muted" data-done-text>Sua mensagem já está escrita. É só tocar para abrir o WhatsApp.</p>
      <a class="btn btn--gold btn--block btn--lg" data-done-link target="_blank" rel="noopener">${ICON.wa}<span>Abrir WhatsApp</span></a>
    </div>
  </div>
</div>`;
}

async function loadData() {
  const site = await getSite();
  const procedures = await db.many('SELECT * FROM procedures WHERE active ORDER BY sort, id');
  return { site, procedures };
}

function procedureCard(p, site, n) {
  const price = site.show_prices !== false && p.price_cents != null ? formatBRL(p.price_cents) : '';
  return `
<article class="pcard reveal" data-proc="${p.id}">
  <a class="pcard__media" href="/procedimentos/${e(p.slug)}" tabindex="-1" aria-hidden="true">
    ${p.image_id ? `<img src="${img(p.image_id, true)}" alt="" loading="lazy" decoding="async">` : '<span class="card__ph"></span>'}
    ${n ? `<span class="pcard__n">${String(n).padStart(2, '0')}</span>` : ''}
  </a>
  <div class="pcard__body">
    <div class="pcard__head">
      <h3><a href="/procedimentos/${e(p.slug)}">${e(p.name)}</a></h3>
      ${price ? `<span class="price">${price}</span>` : ''}
    </div>
    <p class="pcard__tag">${e(p.tagline)}</p>
    <div class="pcard__actions">
      <a class="btn btn--dark btn--sm" href="/avaliacao?p=${e(p.slug)}">${ICON.spark}<span>Quero avaliar meu rosto</span></a>
      <button class="btn btn--line btn--sm" data-book data-book-proc="${p.id}">${ICON.wa}<span>Consultar e agendar</span></button>
    </div>
  </div>
</article>`;
}

const FAQ = (site) => [
  ['Como funciona a simulação com inteligência artificial?',
    `Você responde algumas perguntas rápidas, escolhe o procedimento e envia fotos do rosto. Em instantes, recebe uma imagem ilustrativa para comparar antes e depois. A simulação é apenas uma referência visual: não é promessa de resultado nem substitui a avaliação.`],
  ['Preciso passar por avaliação antes do procedimento?',
    'Sim. A indicação, a técnica e o planejamento de cada procedimento são definidos somente após avaliação individual com a profissional.'],
  ['A rinomodelação é uma cirurgia?',
    'Não. A rinomodelação é uma técnica minimamente invasiva, realizada com ácido hialurônico, sem cirurgia.'],
  ['O resultado fica natural?',
    'A proposta de cada protocolo é realçar aquilo que já é seu, com naturalidade. Os resultados variam de pessoa para pessoa e dependem da avaliação individual.'],
  ['Minhas fotos ficam seguras?',
    `Sim. As fotos são criptografadas, ficam em ambiente privado e são apagadas automaticamente em até ${config.retentionDays} dias. Você também pode excluí-las a qualquer momento, conforme a LGPD.`],
  ['Como faço para agendar?',
    `Toque em “Agendar pelo WhatsApp”, informe seu nome e o procedimento de interesse. A conversa abre com a mensagem pronta para a equipe ${site.brand_name}.`],
];

async function renderHome() {
  const { site, procedures } = await loadData();
  const gallery = await db.many('SELECT * FROM gallery WHERE active ORDER BY sort, id');
  const results = gallery.filter((g) => g.category === 'resultados');
  const space = gallery.filter((g) => g.category === 'clinica');
  const people = gallery.filter((g) => g.category === 'profissional');
  const others = gallery.filter((g) => !['resultados', 'clinica', 'profissional'].includes(g.category));
  const title = `${site.brand_name} | ${site.specialty} — ${site.hero_title}`;
  const heroTitle = String(site.hero_title || '');
  const cut = heroTitle.indexOf(', ');
  const h1 = cut > 0 ? `${e(heroTitle.slice(0, cut + 1))} <em>${e(heroTitle.slice(cut + 2))}</em>` : e(heroTitle);
  const people2 = people.filter((g) => g.image_id !== site.about_image_id && g.image_id !== site.hero_image_id);
  const portrait2 = people2[1] || people2[0];
  const ctaShot = people2.length > 2 ? people2[people2.length - 1] : null;
  const mosaic = [...space, ...people2.filter((g) => g !== portrait2 && g !== ctaShot), ...others].slice(0, 5);
  const shot = (g, cls = '') => `<button class="shot ${cls}" data-lightbox="${img(g.image_id)}" data-caption="${e(g.caption)}" aria-label="Ampliar: ${e(g.caption || 'foto')}"><img src="${img(g.image_id, true)}" alt="${e(g.caption || site.brand_name)}" loading="lazy" decoding="async"></button>`;
  const faq = FAQ(site);

  const body = `
${header(site)}
<main id="conteudo">
<section class="hero" id="inicio">
  <div class="hero__text">
    <p class="eyebrow"><span class="dot"></span>${e(site.brand_name)} · ${e(site.specialty)}</p>
    <h1 class="display">${h1}</h1>
    <p class="hero__sub">${e(site.hero_subtitle)}</p>
    <div class="hero__actions">
      <a class="btn btn--gold btn--lg" href="/avaliacao">${ICON.spark}<span>Iniciar minha avaliação</span></a>
      <button class="btn btn--line btn--lg" data-book>${ICON.wa}<span>Agendar pelo WhatsApp</span></button>
    </div>
    <a class="hero__link" href="#procedimentos">Conheça nossos procedimentos ${ICON.arrow}</a>
    <ul class="hero__trust" aria-label="Diferenciais">
      <li>${ICON.user}<span>Avaliação individual</span></li>
      <li>${ICON.spark}<span>Simulação com IA</span></li>
      <li>${ICON.shield}<span>Fotos protegidas (LGPD)</span></li>
    </ul>
  </div>
  <div class="hero__visual">
    <div class="arch">
      ${site.hero_image_id ? `<img src="${img(site.hero_image_id)}" alt="${e(site.brand_name)}" fetchpriority="high" decoding="async">` : ''}
    </div>
    ${portrait2 ? `<div class="hero__mini"><img src="${img(portrait2.image_id, true)}" alt="" loading="lazy" decoding="async"></div>` : ''}
    <a class="glass-card hero__card" href="/avaliacao">
      <span class="glass-card__icon">${ICON.spark}</span>
      <span><b>Veja antes de decidir</b><small>Simulação facial com inteligência artificial</small></span>
    </a>
    ${results.length ? `<a class="glass-card hero__card2" href="#resultados"><b>${results.length}</b><small>resultados reais<br>na galeria</small></a>` : ''}
  </div>
</section>

<div class="ticker" aria-hidden="true"><div class="ticker__track">
  ${[0, 1].map(() => procedures.map((p) => `<span>${e(p.name)}</span><i></i>`).join('') + '<span>Naturalidade</span><i></i><span>Protocolos personalizados</span><i></i>').join('')}
</div></div>

<section class="section" id="procedimentos">
  <header class="section__head reveal">
    <p class="eyebrow">Procedimentos</p>
    <h2 class="display-md">Realce o que <em>já é seu</em></h2>
    <p class="lead">Cada protocolo é planejado para o seu rosto, após avaliação individual. Valores transparentes, atendimento próximo.</p>
  </header>
  <div class="pgrid">
    ${procedures.map((p, n) => procedureCard(p, site, n + 1)).join('')}
    <aside class="pcard pcard--cta reveal">
      <p class="eyebrow eyebrow--light">Em dúvida?</p>
      <h3>Descubra o que combina com o seu rosto</h3>
      <p>Faça a simulação com IA e receba uma prévia ilustrativa antes da sua avaliação.</p>
      <a class="btn btn--gold" href="/avaliacao">${ICON.spark}<span>Fazer minha simulação</span></a>
    </aside>
  </div>
</section>

${results.length ? `
<section class="results" id="resultados">
  <div class="results__inner">
    <header class="results__head reveal">
      <div>
        <p class="eyebrow eyebrow--light">Resultados reais</p>
        <h2 class="display-md">Naturalidade que <em>se vê</em></h2>
        <p class="lead">Antes e depois de pacientes atendidas pela Dra. Jullyana. Toque para ampliar.</p>
      </div>
      <div class="results__nav">
        <button class="round" data-slide="-1" aria-label="Anterior">${ICON.left}</button>
        <button class="round" data-slide="1" aria-label="Próximo">${ICON.right}</button>
      </div>
    </header>
    <div class="slider" data-slider tabindex="0" aria-label="Resultados antes e depois">
      ${results.map((g) => `<figure class="slide">${shot(g)}${g.caption ? `<figcaption>${e(g.caption)}</figcaption>` : ''}</figure>`).join('')}
    </div>
    <p class="fine">Resultados reais de pacientes, publicados com autorização. Os resultados variam de pessoa para pessoa e dependem de avaliação individual.</p>
  </div>
</section>` : ''}

<section class="section ai" id="simulacao">
  <div class="ai__visual reveal" aria-hidden="true">
    <div class="phone">
      <div class="phone__screen">
        <div class="phone__top"><span></span></div>
        <p class="phone__label">Sua simulação está pronta</p>
        <div class="phone__img">
          ${procedures[0] && procedures[0].image_id ? `<img src="${img(procedures[0].image_id, true)}" alt="" loading="lazy">` : ''}
          <span class="phone__tag phone__tag--l">Antes</span><span class="phone__tag phone__tag--r">Depois</span>
          <span class="phone__line"></span><span class="phone__knob">${ICON.left}${ICON.right}</span>
        </div>
        <span class="phone__btn">Solicitar avaliação</span>
        <span class="phone__btn phone__btn--ghost">Enviar pelo WhatsApp</span>
      </div>
    </div>
    <div class="ai__halo"></div>
  </div>
  <div class="ai__text reveal">
    <p class="eyebrow">Experiência exclusiva</p>
    <h2 class="display-md">Visualize uma possibilidade <em>no seu próprio rosto</em></h2>
    <p class="lead">Envie suas fotos, escolha o procedimento e receba uma <strong>simulação ilustrativa</strong> criada com inteligência artificial, antes mesmo da sua avaliação.</p>
    <ol class="steps">
      <li><span>1</span><div><b>Conte sobre você</b><small>Nome, idade e WhatsApp.</small></div></li>
      <li><span>2</span><div><b>Escolha o procedimento</b><small>Nariz, lábios, mandíbula, perfil ou expressões.</small></div></li>
      <li><span>3</span><div><b>Envie suas fotos</b><small>Frontal e laterais, com orientação passo a passo.</small></div></li>
      <li><span>4</span><div><b>Compare antes e depois</b><small>E receba sua simulação pelo WhatsApp.</small></div></li>
    </ol>
    <a class="btn btn--gold btn--lg" href="/avaliacao">${ICON.spark}<span>Iniciar minha avaliação</span></a>
    <p class="fine">${ICON.shield} Simulação meramente ilustrativa, não é promessa de resultado nem avaliação clínica. Suas fotos são criptografadas e excluídas automaticamente.</p>
  </div>
</section>

<section class="about" id="sobre">
  <div class="about__inner">
    <div class="about__media reveal">
      <div class="arch arch--sm">
        ${site.about_image_id ? `<img src="${img(site.about_image_id)}" alt="${e(site.brand_name)}" loading="lazy" decoding="async">` : ''}
      </div>
      ${site.about_image2_id ? `<img class="about__badge" src="${img(site.about_image2_id, true)}" alt="Logotipo ${e(site.brand_name)}" loading="lazy" decoding="async">` : ''}
    </div>
    <div class="about__text reveal">
      <p class="eyebrow">Sobre</p>
      <h2 class="display-md">${e(site.about_title)}</h2>
      <p class="about__name">${e(site.brand_name)} <span>· ${e(site.specialty)}</span></p>
      ${String(site.about_text || '').split(/\n{2,}/).map((p, n) => n === 0 ? `<p class="about__quote">${e(p)}</p>` : `<p>${e(p)}</p>`).join('')}
      <div class="about__actions">
        <button class="btn btn--dark btn--lg" data-book>${ICON.wa}<span>Agendar uma conversa</span></button>
        ${site.instagram ? `<a class="btn btn--line btn--lg" href="https://instagram.com/${e(site.instagram)}" target="_blank" rel="noopener">${ICON.ig}<span>@${e(site.instagram)}</span></a>` : ''}
      </div>
    </div>
  </div>
</section>

<section class="section journey">
  <header class="section__head section__head--center reveal">
    <p class="eyebrow">Sua jornada</p>
    <h2 class="display-md">Cuidado em <em>cada etapa</em></h2>
  </header>
  <ol class="journey__list">
    <li class="reveal"><span class="journey__n">01</span><h3>Primeira conversa</h3><p>Você conta o que deseja pelo WhatsApp, sem compromisso.</p></li>
    <li class="reveal"><span class="journey__n">02</span><h3>Avaliação individual</h3><p>Escuta atenta e análise do seu rosto para entender cada queixa.</p></li>
    <li class="reveal"><span class="journey__n">03</span><h3>Protocolo personalizado</h3><p>Um plano pensado para você, com naturalidade e proporção.</p></li>
    <li class="reveal"><span class="journey__n">04</span><h3>Acompanhamento</h3><p>Atenção e cuidado também depois do procedimento.</p></li>
  </ol>
</section>

${mosaic.length ? `
<section class="section space" id="galeria">
  <header class="section__head reveal">
    <p class="eyebrow">Nosso universo</p>
    <h2 class="display-md">Um espaço criado <em>para você</em></h2>
  </header>
  <div class="mosaic reveal">
    ${mosaic.map((g, n) => shot(g, `mosaic__${n + 1}`)).join('')}
  </div>
</section>` : ''}

<section class="section faq" id="duvidas">
  <header class="section__head reveal">
    <p class="eyebrow">Dúvidas frequentes</p>
    <h2 class="display-md">Tudo o que você <em>precisa saber</em></h2>
    <p class="lead">Não encontrou sua pergunta? <button class="inline-link" data-book>Fale com a equipe pelo WhatsApp.</button></p>
  </header>
  <div class="faq__list">
    ${faq.map(([q, a], n) => `<details class="faq__item reveal"${n === 0 ? ' open' : ''}><summary>${e(q)}<span class="faq__icon">${ICON.plus}</span></summary><p>${e(a)}</p></details>`).join('')}
  </div>
</section>

<section class="cta" id="contato">
  <div class="cta__inner reveal">
    ${site.about_image_id || site.hero_image_id ? `<div class="cta__img"><img src="${img(ctaShot ? ctaShot.image_id : (site.about_image_id || site.hero_image_id), true)}" alt="" loading="lazy" decoding="async"></div>` : ''}
    <div class="cta__text">
      <p class="eyebrow eyebrow--light">Agende</p>
      <h2 class="display-md">Seu momento <em>começa aqui</em></h2>
      <p>Fale com a equipe pelo WhatsApp para agendar sua avaliação ou tirar dúvidas. A mensagem já vai pronta.</p>
      <div class="cta__actions">
        <button class="btn btn--gold btn--lg" data-book>${ICON.wa}<span>Agendar pelo WhatsApp</span></button>
        <a class="btn btn--glass btn--lg" href="/avaliacao">${ICON.spark}<span>Fazer minha simulação</span></a>
      </div>
      ${(site.address || site.hours) ? `<p class="cta__info">${site.address ? e(site.address) : ''}${site.address && site.hours ? '<br>' : ''}${site.hours ? e(site.hours) : ''}</p>` : ''}
    </div>
  </div>
</section>
</main>
<div class="lightbox" data-lb hidden><button class="lightbox__close" data-lb-close aria-label="Fechar">×</button><img alt=""><p></p></div>
${footer(site)}
<script type="application/json" id="boot">${JSON.stringify({
  procedures: procedures.map((p) => ({ id: p.id, name: p.name })),
  whatsapp: !!site.whatsapp_number,
}).replace(/</g, '\\u003c')}</script>`;

  const business = {
    '@type': 'HealthAndBeautyBusiness',
    '@id': `${config.publicUrl}/#clinica`,
    name: `${site.brand_name} — ${site.specialty}`,
    url: config.publicUrl,
    image: site.hero_image_id ? abs(img(site.hero_image_id)) : undefined,
    telephone: site.whatsapp_number ? `+${site.whatsapp_number}` : undefined,
    address: site.address || undefined,
    sameAs: site.instagram ? [`https://instagram.com/${site.instagram}`] : undefined,
    makesOffer: procedures.map((p) => ({
      '@type': 'Offer',
      itemOffered: { '@type': 'Service', name: p.name, description: p.tagline },
      ...(site.show_prices !== false && p.price_cents != null ? { price: (p.price_cents / 100).toFixed(2), priceCurrency: 'BRL' } : {}),
    })),
  };
  const jsonld = {
    '@context': 'https://schema.org',
    '@graph': [business, {
      '@type': 'FAQPage',
      mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
    }],
  };
  return layout({ site, title, description: site.seo_description, canonical: '/', ogImage: img(site.hero_image_id), body, jsonld, bodyClass: 'home' });
}

async function renderProcedure(slug) {
  const { site, procedures } = await loadData();
  const p = procedures.find((x) => x.slug === slug);
  if (!p) return null;
  const price = site.show_prices !== false && p.price_cents != null ? formatBRL(p.price_cents) : '';
  const others = procedures.filter((x) => x.id !== p.id);
  const body = `
${header(site, { solid: true })}
<main class="proc" id="conteudo">
  <section class="proc__hero">
    <div class="proc__media reveal">${p.image_id ? `<img src="${img(p.image_id)}" alt="${e(p.name)} — ${e(site.brand_name)}" fetchpriority="high">` : '<span class="card__ph"></span>'}</div>
    <div class="proc__text reveal">
      <a class="back" href="/#procedimentos">← Procedimentos</a>
      <p class="eyebrow">${e(site.specialty)}</p>
      <h1 class="display-md">${e(p.name)}</h1>
      <p class="proc__tag">${e(p.tagline)}</p>
      ${price ? `<p class="price price--lg">${price}</p>` : ''}
      <p>${e(p.description)}</p>
      ${p.details?.length ? `<ul class="checks">${p.details.map((d) => `<li>${e(d)}</li>`).join('')}</ul>` : ''}
      <div class="proc__actions">
        <a class="btn btn--dark btn--lg" href="/avaliacao?p=${e(p.slug)}">${ICON.spark}<span>Quero avaliar meu rosto</span></a>
        <button class="btn btn--gold btn--lg" data-book data-book-proc="${p.id}">${ICON.wa}<span>Consultar e agendar</span></button>
      </div>
      <p class="fine">A indicação, a técnica e os resultados dependem de avaliação individual com a profissional.</p>
    </div>
  </section>
  ${others.length ? `<section class="section"><header class="section__head"><p class="eyebrow">Conheça também</p></header>
    <div class="pgrid pgrid--small">${others.map((o) => procedureCard(o, site)).join('')}</div></section>` : ''}
</main>
${footer(site)}
<script type="application/json" id="boot">${JSON.stringify({ procedures: procedures.map((x) => ({ id: x.id, name: x.name })), whatsapp: !!site.whatsapp_number }).replace(/</g, '\\u003c')}</script>`;
  const jsonld = {
    '@context': 'https://schema.org', '@type': 'Service', name: p.name, description: p.description,
    provider: { '@type': 'HealthAndBeautyBusiness', name: `${site.brand_name} — ${site.specialty}`, url: config.publicUrl },
    ...(price ? { offers: { '@type': 'Offer', price: (p.price_cents / 100).toFixed(2), priceCurrency: 'BRL' } } : {}),
  };
  return layout({
    site, title: `${p.name} | ${site.brand_name} — ${site.specialty}`, description: `${p.tagline} ${p.description}`.slice(0, 300),
    canonical: `/procedimentos/${p.slug}`, ogImage: img(p.image_id), body, jsonld, bodyClass: 'page',
  });
}

async function renderPrivacy() {
  const site = await getSite();
  const provider = config.ai.provider === 'gemini' ? 'Google (Gemini API)' : 'OpenAI';
  const body = `
${header(site, { solid: true })}
<main class="legal" id="conteudo">
  <p class="eyebrow">Privacidade</p>
  <h1 class="display-md">Política de Privacidade e LGPD</h1>
  <p>Esta política explica como ${e(site.brand_name)} — ${e(site.specialty)} trata seus dados pessoais neste site, conforme a Lei Geral de Proteção de Dados (Lei nº 13.709/2018).</p>
  <h2>Quais dados coletamos</h2>
  <ul>
    <li><b>Solicitações de contato:</b> nome, WhatsApp (opcional), procedimento de interesse e melhor período.</li>
    <li><b>Avaliação com simulação:</b> nome, idade, WhatsApp, região do rosto, procedimento e as fotografias do rosto que você enviar, além da simulação gerada.</li>
  </ul>
  <h2>Para que usamos</h2>
  <p>Para responder ao seu contato, gerar a simulação ilustrativa que você solicitou e, se você autorizar, permitir que a equipe veja suas fotos para preparar sua avaliação e enviar mensagens pelo WhatsApp.</p>
  <h2>Base legal e consentimento</h2>
  <p>Fotografias do rosto são tratadas com proteção reforçada. Só as processamos com o seu <b>consentimento explícito</b>, registrado com data e hora, que pode ser revogado a qualquer momento.</p>
  <h2>Inteligência artificial</h2>
  <p>Para gerar a simulação, a fotografia escolhida é enviada de forma segura ao serviço de IA contratado pela clínica (${e(provider)}), que atua apenas como operador, para processar a imagem. A simulação é <b>meramente ilustrativa</b>: não é promessa de resultado, diagnóstico nem avaliação clínica. A decisão sobre qualquer procedimento cabe à profissional habilitada, após avaliação presencial.</p>
  <h2>Segurança e retenção</h2>
  <p>As fotografias e simulações são armazenadas <b>criptografadas</b> (AES-256), em ambiente privado, acessíveis apenas por você (pelo link seguro da sua sessão) e pela equipe autorizada, quando você permitir. Elas são <b>excluídas automaticamente em até ${config.retentionDays} dias</b>. Você pode excluí-las antes, a qualquer momento, pelo botão “Excluir meus dados” ao final da simulação.</p>
  <h2>Seus direitos</h2>
  <p>Você pode solicitar confirmação, acesso, correção, anonimização, portabilidade ou exclusão dos seus dados e revogar consentimentos. Para isso, fale com a clínica ${site.whatsapp_number ? `pelo <a href="${e(waHref(site, 'Olá! Gostaria de fazer uma solicitação sobre meus dados pessoais (LGPD).'))}" target="_blank" rel="noopener">WhatsApp</a>` : 'pelos canais de atendimento'}.</p>
  <h2>Menores de idade</h2>
  <p>A avaliação com simulação online é exclusiva para maiores de 18 anos.</p>
  <p class="fine">Última atualização: dezembro de 2026.</p>
</main>
${footer(site)}
<script type="application/json" id="boot">{"procedures":[],"whatsapp":${site.whatsapp_number ? 'true' : 'false'}}</script>`;
  return layout({ site, title: `Privacidade e LGPD | ${site.brand_name}`, description: 'Política de privacidade e proteção de dados (LGPD).', canonical: '/privacidade', body, bodyClass: 'page' });
}

async function renderAssessment() {
  const site = await getSite();
  const body = `
<div id="app" class="flow" aria-live="polite"></div>
<noscript><p class="legal">Ative o JavaScript para fazer sua avaliação.</p></noscript>
<script type="application/json" id="boot">${JSON.stringify({ brand: site.brand_name, specialty: site.specialty, retention: config.retentionDays }).replace(/</g, '\\u003c')}</script>
<script src="/js/avaliacao.js?v=${ASSET_V}" defer></script>`;
  return layout({
    site, title: `Avaliação e simulação com IA | ${site.brand_name}`,
    description: 'Envie suas fotos e visualize uma simulação ilustrativa do procedimento no seu próprio rosto. Experiência exclusiva Dra. Jullyana Santana.',
    canonical: '/avaliacao', body, bodyClass: 'flow-page',
  });
}

async function renderSitemap() {
  const procs = await db.many('SELECT slug, updated_at FROM procedures WHERE active');
  const urls = ['/', '/avaliacao', '/privacidade', ...procs.map((p) => `/procedimentos/${p.slug}`)];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map((u) => `  <url><loc>${e(abs(u))}</loc></url>`).join('\n')}\n</urlset>\n`;
}

module.exports = { renderHome, renderProcedure, renderPrivacy, renderAssessment, renderSitemap };
