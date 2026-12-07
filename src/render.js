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
<meta name="theme-color" content="#0E0D0B">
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
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500&display=swap">
<link rel="stylesheet" href="/css/site.css?v=${ASSET_V}">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body class="${bodyClass}">
${body}
<script src="/js/site.js?v=${ASSET_V}" defer></script>
</body>
</html>`;
}

function header(site, { solid = false } = {}) {
  return `
<header class="nav ${solid ? 'nav--solid' : ''}" data-nav>
  <a class="brand" href="/" aria-label="${e(site.brand_name)} — início">
    ${site.logo_image_id ? `<img src="${img(site.logo_image_id, true)}" alt="" class="brand__logo">` : ''}
    <span class="brand__name">Jullyana Santana</span>
    <span class="brand__sub">${e(site.specialty || 'Estética Avançada')}</span>
  </a>
  <nav class="nav__links" aria-label="Principal">
    <a href="/#procedimentos">Procedimentos</a>
    <a href="/#simulacao">Simulação</a>
    <a href="/#sobre">Sobre</a>
    <a href="/#galeria">Galeria</a>
    <a href="/#contato">Contato</a>
  </nav>
  <button class="btn btn--glass btn--sm nav__cta" data-book>Agendar</button>
  <button class="nav__menu" aria-label="Abrir menu" aria-expanded="false" data-menu-toggle><span></span><span></span></button>
</header>
<div class="menu-sheet" data-menu hidden>
  <nav aria-label="Menu">
    <a href="/#procedimentos">Procedimentos</a>
    <a href="/avaliacao">Simulação com IA</a>
    <a href="/#sobre">Sobre a Dra. Jullyana</a>
    <a href="/#galeria">Galeria</a>
    <a href="/#contato">Contato</a>
  </nav>
  <button class="btn btn--gold btn--block" data-book>Agendar pelo WhatsApp</button>
</div>`;
}

function footer(site) {
  return `
<footer class="footer">
  <div class="footer__brand">
    <span class="brand__name">Jullyana Santana</span>
    <span class="brand__sub">${e(site.specialty || 'Estética Avançada')}</span>
  </div>
  <div class="footer__cols">
    <div>
      <h4>Navegue</h4>
      <a href="/#procedimentos">Procedimentos</a>
      <a href="/avaliacao">Simulação com IA</a>
      <a href="/#galeria">Galeria</a>
    </div>
    <div>
      <h4>Contato</h4>
      ${site.whatsapp_number ? `<a href="${e(waHref(site, site.whatsapp_default_message))}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
      ${site.instagram ? `<a href="https://instagram.com/${e(site.instagram)}" target="_blank" rel="noopener">@${e(site.instagram)}</a>` : ''}
      ${site.address ? `<span>${e(site.address)}</span>` : ''}
      ${site.hours ? `<span>${e(site.hours)}</span>` : ''}
    </div>
  </div>
  <p class="footer__legal">
    © ${new Date().getFullYear()} ${e(site.brand_name)} · ${e(site.specialty)} ·
    <a href="/privacidade">Privacidade e LGPD</a><br>
    As informações deste site têm caráter informativo e não substituem a avaliação individual.
  </p>
</footer>
<button class="fab" data-book aria-label="Falar pelo WhatsApp">${ICON.wa}</button>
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

function procedureCard(p, site) {
  const price = site.show_prices !== false && p.price_cents != null ? formatBRL(p.price_cents) : '';
  return `
<article class="card reveal" data-proc="${p.id}">
  <a class="card__media" href="/procedimentos/${e(p.slug)}" aria-label="${e(p.name)}">
    ${p.image_id ? `<img src="${img(p.image_id, true)}" alt="${e(p.name)} — ${e(site.brand_name)}" loading="lazy" decoding="async">` : '<span class="card__ph"></span>'}
  </a>
  <div class="card__body">
    <div class="card__head">
      <h3><a href="/procedimentos/${e(p.slug)}">${e(p.name)}</a></h3>
      ${price ? `<span class="price">${price}</span>` : ''}
    </div>
    <p class="card__tag">${e(p.tagline)}</p>
    <div class="card__actions">
      <a class="btn btn--dark btn--sm" href="/avaliacao?p=${e(p.slug)}">${ICON.spark}<span>Quero avaliar meu rosto</span></a>
      <button class="btn btn--glass-dark btn--sm" data-book data-book-proc="${p.id}">${ICON.wa}<span>Consultar e agendar</span></button>
    </div>
  </div>
</article>`;
}

async function renderHome() {
  const { site, procedures } = await loadData();
  const gallery = await db.many('SELECT * FROM gallery WHERE active ORDER BY sort, id');
  const cats = { clinica: 'Clínica', profissional: 'Profissional', resultados: 'Resultados' };
  const present = [...new Set(gallery.map((g) => g.category))];
  const title = `${site.brand_name} | ${site.specialty} — ${site.hero_title}`;

  const body = `
${header(site)}
<main>
<section class="hero" id="inicio">
  <div class="hero__media">
    ${site.hero_image_id ? `<img src="${img(site.hero_image_id)}" alt="${e(site.brand_name)}" fetchpriority="high" decoding="async">` : ''}
  </div>
  <div class="hero__glow" aria-hidden="true"></div>
  <div class="hero__content">
    <p class="eyebrow eyebrow--light">${e(site.brand_name)} · ${e(site.specialty)}</p>
    <h1 class="display">${e(site.hero_title)}</h1>
    <p class="hero__sub">${e(site.hero_subtitle)}</p>
    <div class="hero__actions">
      <a class="btn btn--gold btn--lg" href="/avaliacao">${ICON.spark}<span>Iniciar minha avaliação</span></a>
      <button class="btn btn--glass btn--lg" data-book>${ICON.wa}<span>Agendar pelo WhatsApp</span></button>
    </div>
    <a class="hero__link" href="#procedimentos">Conheça nossos procedimentos ${ICON.arrow}</a>
  </div>
</section>

<section class="values" aria-label="Diferenciais">
  <div class="values__track">
    <span>Protocolos personalizados</span><i></i><span>Naturalidade</span><i></i><span>Avaliação individual</span><i></i>
    <span>Simulação com inteligência artificial</span><i></i><span>Atendimento acolhedor</span><i></i>
    <span aria-hidden="true">Protocolos personalizados</span><i></i><span aria-hidden="true">Naturalidade</span><i></i><span aria-hidden="true">Avaliação individual</span><i></i>
    <span aria-hidden="true">Simulação com inteligência artificial</span><i></i><span aria-hidden="true">Atendimento acolhedor</span><i></i>
  </div>
</section>

<section class="section" id="procedimentos">
  <header class="section__head reveal">
    <p class="eyebrow">Procedimentos</p>
    <h2 class="display-md">Realce o que já é seu</h2>
    <p class="muted">Cada protocolo é planejado para o seu rosto, após avaliação individual.</p>
  </header>
  <div class="grid">${procedures.map((p) => procedureCard(p, site)).join('')}</div>
</section>

<section class="ai" id="simulacao">
  <div class="ai__inner">
    <div class="ai__text reveal">
      <p class="eyebrow eyebrow--light">Experiência exclusiva</p>
      <h2 class="display-md">Visualize uma possibilidade no seu próprio rosto</h2>
      <p>Envie suas fotos, escolha o procedimento e receba uma <strong>simulação ilustrativa</strong> criada com inteligência artificial — antes mesmo da sua avaliação.</p>
      <ol class="steps">
        <li><span>01</span><div><b>Conte sobre você</b><small>Nome, idade e WhatsApp.</small></div></li>
        <li><span>02</span><div><b>Escolha a região</b><small>Nariz, lábios, mandíbula, perfil ou expressões.</small></div></li>
        <li><span>03</span><div><b>Envie suas fotos</b><small>Frontal e laterais, com orientação passo a passo.</small></div></li>
        <li><span>04</span><div><b>Compare antes e depois</b><small>E receba sua simulação pelo WhatsApp.</small></div></li>
      </ol>
      <a class="btn btn--gold btn--lg" href="/avaliacao">${ICON.spark}<span>Iniciar minha avaliação</span></a>
      <p class="fine">Simulação meramente ilustrativa, não é promessa de resultado nem avaliação clínica. Suas fotos são criptografadas e excluídas automaticamente.</p>
    </div>
    <div class="ai__visual reveal" aria-hidden="true">
      <div class="orb"><div class="orb__ring"></div><div class="orb__ring orb__ring--2"></div><div class="orb__ring orb__ring--3"></div>
        <svg class="orb__face" viewBox="0 0 120 160"><path d="M60 14c-24 0-38 20-38 46 0 18 6 34 14 46 7 10 15 18 24 22 9-4 17-12 24-22 8-12 14-28 14-46 0-26-14-46-38-46Z" fill="none" stroke="currentColor" stroke-width=".8"/><path d="M42 66c5-3 11-3 15 0M63 66c4-3 10-3 15 0M60 72v20c-3 3-3 6 0 7M50 112c6 4 14 4 20 0" fill="none" stroke="currentColor" stroke-width=".8" stroke-linecap="round"/></svg>
      </div>
    </div>
  </div>
</section>

<section class="section about" id="sobre">
  <div class="about__media reveal">
    ${site.about_image_id ? `<img class="about__main" src="${img(site.about_image_id)}" alt="${e(site.brand_name)}" loading="lazy" decoding="async">` : ''}
    ${site.about_image2_id ? `<img class="about__badge" src="${img(site.about_image2_id, true)}" alt="Logotipo ${e(site.brand_name)}" loading="lazy" decoding="async">` : ''}
  </div>
  <div class="about__text reveal">
    <p class="eyebrow">Sobre</p>
    <h2 class="display-md">${e(site.about_title)}</h2>
    <p class="about__name">${e(site.brand_name)} <span>· ${e(site.specialty)}</span></p>
    ${String(site.about_text || '').split(/\n{2,}/).map((p) => `<p>${e(p)}</p>`).join('')}
    <div class="about__actions">
      <button class="btn btn--dark" data-book>${ICON.wa}<span>Agendar uma conversa</span></button>
      ${site.instagram ? `<a class="btn btn--glass-dark" href="https://instagram.com/${e(site.instagram)}" target="_blank" rel="noopener">${ICON.ig}<span>@${e(site.instagram)}</span></a>` : ''}
    </div>
  </div>
</section>

${gallery.length ? `
<section class="section gallery" id="galeria">
  <header class="section__head reveal">
    <p class="eyebrow">Galeria</p>
    <h2 class="display-md">Nosso universo</h2>
  </header>
  <div class="tabs" role="tablist" aria-label="Filtrar galeria">
    <button role="tab" aria-selected="true" data-filter="all">Todos</button>
    ${present.map((c) => `<button role="tab" aria-selected="false" data-filter="${c}">${cats[c] || c}</button>`).join('')}
  </div>
  <div class="masonry" data-gallery>
    ${gallery.map((g) => `
    <figure class="masonry__item reveal" data-cat="${e(g.category)}">
      <button class="masonry__btn" data-lightbox="${img(g.image_id)}" data-caption="${e(g.caption)}" aria-label="Ampliar: ${e(g.caption || 'foto')}">
        <img src="${img(g.image_id, true)}" alt="${e(g.caption || site.brand_name)}" loading="lazy" decoding="async">
      </button>
      ${g.caption ? `<figcaption>${e(g.caption)}</figcaption>` : ''}
    </figure>`).join('')}
  </div>
  ${present.includes('resultados') ? '<p class="fine center">Resultados reais de pacientes. Os resultados variam de pessoa para pessoa e dependem de avaliação individual.</p>' : ''}
</section>` : ''}

<section class="section contact" id="contato">
  <div class="contact__card reveal">
    <p class="eyebrow">Agende</p>
    <h2 class="display-md">Seu momento começa aqui</h2>
    <p class="muted">Fale com a equipe pelo WhatsApp para agendar sua avaliação ou tirar dúvidas.</p>
    <div class="contact__actions">
      <button class="btn btn--gold btn--lg" data-book>${ICON.wa}<span>Agendar pelo WhatsApp</span></button>
      <a class="btn btn--glass-dark btn--lg" href="/avaliacao">${ICON.spark}<span>Fazer minha simulação</span></a>
    </div>
    ${(site.address || site.hours) ? `<p class="contact__info">${site.address ? e(site.address) : ''}${site.address && site.hours ? '<br>' : ''}${site.hours ? e(site.hours) : ''}</p>` : ''}
  </div>
</section>
</main>
<div class="lightbox" data-lb hidden><button class="lightbox__close" data-lb-close aria-label="Fechar">×</button><img alt=""><p></p></div>
${footer(site)}
<script type="application/json" id="boot">${JSON.stringify({
  procedures: procedures.map((p) => ({ id: p.id, name: p.name })),
  whatsapp: !!site.whatsapp_number,
}).replace(/</g, '\\u003c')}</script>`;

  const jsonld = {
    '@context': 'https://schema.org',
    '@type': 'HealthAndBeautyBusiness',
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
<main class="proc">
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
    <div class="grid">${others.map((o) => procedureCard(o, site)).join('')}</div></section>` : ''}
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
<main class="legal">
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
