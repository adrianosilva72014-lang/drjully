/* Dra. Jullyana Santana — interações do site público */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var boot = {};
  try { boot = JSON.parse(($('#boot') || {}).textContent || '{}'); } catch (e) { boot = {}; }

  // Navegação: vidro ao rolar
  var nav = $('[data-nav]');
  if (nav && !nav.classList.contains('nav--solid')) {
    var onScroll = function () { nav.classList.toggle('is-scrolled', window.scrollY > 40); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  // Menu mobile
  var menu = $('[data-menu]');
  var toggle = $('[data-menu-toggle]');
  function setMenu(open) {
    if (!menu || !toggle) return;
    menu.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    document.body.classList.toggle('menu-open', open);
    document.body.style.overflow = open ? 'hidden' : '';
  }
  if (toggle) toggle.addEventListener('click', function () { setMenu(menu.hidden); });
  $$('[data-menu] a').forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });

  // Revelação suave ao rolar
  var items = $$('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    items.forEach(function (el) { io.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add('is-in'); });
  }

  // ---------- Sheet de agendamento (WhatsApp) ----------
  var sheet = $('[data-sheet]');
  var form = $('[data-lead-form]');
  var select = $('[data-proc-select]');
  var lastFocus = null;
  if (select && boot.procedures) {
    boot.procedures.forEach(function (p) {
      var o = document.createElement('option');
      o.value = p.id; o.textContent = p.name;
      select.appendChild(o);
    });
  }
  function openSheet(procId) {
    if (!sheet) return;
    setMenu(false);
    lastFocus = document.activeElement;
    form.hidden = false;
    $('[data-done]', sheet).hidden = true;
    $('[data-error]', sheet).textContent = '';
    if (select) select.value = procId || '';
    sheet.hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(function () { var n = form.querySelector('input[name="name"]'); if (n && window.innerWidth > 640) n.focus(); }, 50);
  }
  function closeSheet() {
    if (!sheet) return;
    sheet.hidden = true;
    document.body.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-book]');
    if (b) { ev.preventDefault(); openSheet(b.getAttribute('data-book-proc')); return; }
    if (ev.target.closest('[data-sheet-close]')) closeSheet();
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') { closeSheet(); closeLb(); setMenu(false); }
  });

  if (form) {
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var err = $('[data-error]', form);
      var btn = form.querySelector('button[type="submit"]');
      var fd = new FormData(form);
      var name = String(fd.get('name') || '').trim();
      if (name.length < 2) { err.textContent = 'Informe seu nome para continuarmos.'; form.querySelector('input[name="name"]').focus(); return; }
      err.textContent = '';
      btn.disabled = true;
      var payload = {
        name: name, kind: fd.get('kind'), procedure_id: fd.get('procedure_id') || null,
        preferred: fd.get('preferred') || '', website: fd.get('website') || '',
      };
      fetch('/api/leads', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (res) {
          btn.disabled = false;
          if (!res.ok) { err.textContent = res.j.error || 'Não foi possível enviar. Tente novamente.'; return; }
          form.hidden = true;
          var done = $('[data-done]', sheet);
          var link = $('[data-done-link]', sheet);
          done.hidden = false;
          if (res.j.wa_link) {
            link.hidden = false; link.href = res.j.wa_link;
            if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) { window.location.href = res.j.wa_link; }
          } else {
            link.hidden = true;
            $('[data-done-text]', sheet).textContent = 'Recebemos sua solicitação! Nossa equipe entrará em contato em breve.';
          }
          form.reset();
        })
        .catch(function () { btn.disabled = false; err.textContent = 'Sem conexão. Verifique sua internet e tente novamente.'; });
    });
  }

  // ---------- Galeria ----------
  $$('[data-filter]').forEach(function (tab) {
    tab.addEventListener('click', function () {
      var f = tab.getAttribute('data-filter');
      $$('[data-filter]').forEach(function (t) { t.setAttribute('aria-selected', String(t === tab)); });
      $$('[data-gallery] [data-cat]').forEach(function (it) {
        it.hidden = !(f === 'all' || it.getAttribute('data-cat') === f);
        if (!it.hidden) it.classList.add('is-in');
      });
    });
  });
  var lb = $('[data-lb]');
  function closeLb() { if (lb && !lb.hidden) { lb.hidden = true; document.body.style.overflow = ''; } }
  $$('[data-lightbox]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!lb) return;
      var im = lb.querySelector('img');
      im.src = b.getAttribute('data-lightbox');
      im.alt = b.getAttribute('data-caption') || '';
      lb.querySelector('p').textContent = b.getAttribute('data-caption') || '';
      lb.hidden = false;
      document.body.style.overflow = 'hidden';
    });
  });
  if (lb) lb.addEventListener('click', function (ev) { if (ev.target === lb || ev.target.closest('[data-lb-close]')) closeLb(); });
  // ---------- Carrossel de resultados ----------
  var slider = $('[data-slider]');
  $$('[data-slide]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!slider) return;
      var card = slider.querySelector('.slide');
      var step = card ? card.getBoundingClientRect().width + 20 : slider.clientWidth * 0.8;
      slider.scrollBy({ left: step * Number(b.getAttribute('data-slide')), behavior: 'smooth' });
    });
  });

  // ---------- Barra fixa (celular) ----------
  var dock = $('[data-dock]');
  var hero = $('.hero');
  if (dock) {
    var onDock = function () {
      var limit = hero ? hero.offsetTop + hero.offsetHeight * 0.6 : 300;
      dock.classList.toggle('is-on', window.scrollY > limit);
    };
    window.addEventListener('scroll', onDock, { passive: true });
    onDock();
  }
})();
