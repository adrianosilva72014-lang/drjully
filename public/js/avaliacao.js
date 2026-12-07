/* Dra. Jullyana Santana — Avaliação facial com simulação por IA (experiência tipo aplicativo) */
(function () {
  'use strict';
  var app = document.getElementById('app');
  var boot = {};
  try { boot = JSON.parse(document.getElementById('boot').textContent); } catch (e) { boot = {}; }
  var STORE = 'jss_assessment_v1';

  var ICONS = {
    wa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91A9.85 9.85 0 0 0 12.04 2Zm4.52 11.99c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.16.24-.64.8-.78.97-.14.16-.29.18-.54.06-.25-.12-1.05-.39-1.99-1.23a7.48 7.48 0 0 1-1.38-1.72c-.14-.25-.02-.38.11-.5.11-.11.25-.29.37-.43.12-.15.16-.25.25-.41.08-.17.04-.31-.02-.43-.06-.13-.56-1.35-.77-1.85-.2-.48-.41-.42-.56-.42h-.48a.92.92 0 0 0-.66.31c-.23.25-.87.85-.87 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.25 3.74.59.26 1.05.41 1.41.52.6.19 1.14.16 1.56.1.48-.07 1.47-.6 1.68-1.18.21-.58.21-1.08.14-1.18-.06-.1-.22-.16-.47-.28Z"/></svg>',
    spark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.5c.4 4.6 2.9 7.1 7.5 7.5-4.6.4-7.1 2.9-7.5 7.5-.4-4.6-2.9-7.1-7.5-7.5 4.6-.4 7.1-2.9 7.5-7.5Z"/></svg>',
    cam: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" d="M4 8h3l1.6-2.2h6.8L17 8h3v11H4z"/><circle cx="12" cy="13.2" r="3.6" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>',
    share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" d="M12 3v12M7 8l5-5 5 5M5 13v7h14v-7"/></svg>',
    arrows: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M9 7l-5 5 5 5M15 7l5 5-5 5"/></svg>',
    front: '<svg viewBox="0 0 40 48" aria-hidden="true"><path d="M20 5c-8 0-13 6.5-13 15 0 6 2 11.5 4.8 15.4C14.1 38.7 17 41.5 20 43c3-1.5 5.9-4.3 8.2-7.6C31 31.5 33 26 33 20c0-8.5-5-15-13-15Z" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M14 21c2-1 4-1 5 0M21 21c1-1 3-1 5 0M20 23v7c-1 1-1 2 0 2.4M16.5 36c2 1.3 5 1.3 7 0" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>',
    right: '<svg viewBox="0 0 40 48" aria-hidden="true"><path d="M17 5c7 0 13 5 13 13.5 0 2 1.8 4.5 3.5 6.5-1.2.9-2.6 1-3 1.4.3 1.2-.6 1.8-.9 2.2.6.8.2 1.8-.6 2.2.6 2-.4 3.6-2.5 3.8-2.6.2-4.3.3-5.5 1.6V43H9V31.5C6.6 28.6 5 24.6 5 20 5 11 10 5 17 5Z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
    left: '<svg viewBox="0 0 40 48" aria-hidden="true" style="transform:scaleX(-1)"><path d="M17 5c7 0 13 5 13 13.5 0 2 1.8 4.5 3.5 6.5-1.2.9-2.6 1-3 1.4.3 1.2-.6 1.8-.9 2.2.6.8.2 1.8-.6 2.2.6 2-.4 3.6-2.5 3.8-2.6.2-4.3.3-5.5 1.6V43H9V31.5C6.6 28.6 5 24.6 5 20 5 11 10 5 17 5Z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
    nariz: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c0 5-1 8-3.5 11.5-.8 1.2-.3 3 1.3 3.2 1 .1 1.6-.6 2.2-.6s1.2.7 2.2.6c1.6-.2 2.1-2 1.3-3.2C13 11 12 8 12 3Z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
    labios: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12c2.5-3.3 5-4.5 7-3.6.8.4 1.4.4 2 .1.6.3 1.2.3 2-.1 2-.9 4.5.3 7 3.6-2.4 3.6-5.4 5.4-9 5.4S5.4 15.6 3 12Zm0 0h18" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
    mandibula: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6c0 6 2 10 5 12.5 1.7 1.4 4.3 1.4 6 0C18 16 20 12 20 6" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
    perfil: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 2.5c4.5 0 8 3.4 8 8.5 0 1 .9 2.3 2 3.4-.8.6-1.6.6-1.9.9.2.7-.3 1.1-.5 1.3.3.5.1 1.1-.4 1.3.3 1.2-.3 2.2-1.6 2.3-1.6.1-2.6.2-3.4 1v1.3" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    testa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8c5-2 11-2 16 0M5 11.5c4.5-1.5 9.5-1.5 14 0M6 16c1.5-1.5 3-1.5 4 0M14 16c1-1.5 2.5-1.5 4 0" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
  };
  var REGIONS = [
    { id: 'nariz', label: 'Nariz', hint: 'Dorso e ponta do nariz' },
    { id: 'labios', label: 'Lábios', hint: 'Contorno e volume' },
    { id: 'mandibula', label: 'Mandíbula', hint: 'Contorno do rosto' },
    { id: 'perfil', label: 'Perfil completo', hint: 'Nariz, lábios e queixo' },
    { id: 'testa', label: 'Testa e olhar', hint: 'Linhas de expressão' },
  ];
  var PHOTO_INFO = {
    frontal: { label: 'Foto frontal', hint: 'Rosto de frente, olhando para a câmera', icon: 'front' },
    direita: { label: 'Lateral direita', hint: 'Perfil do lado direito', icon: 'right' },
    esquerda: { label: 'Lateral esquerda', hint: 'Perfil do lado esquerdo', icon: 'left' },
  };

  var S = {
    step: 0, dir: 1, cfg: null,
    data: { name: '', age: '', phone: '', region: '', procedure_id: null, consent_processing: false, consent_share_clinic: false, consent_whatsapp: false },
    photos: {}, previews: {},
    session: null, status: null, pollTimer: null, imgs: {},
  };

  // ---------- utilidades ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function brl(c) { return c == null ? '' : (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
  function firstName() { return (S.data.name || '').trim().split(/\s+/)[0]; }
  function proc() { var id = String(S.data.procedure_id); return (S.cfg.procedures || []).filter(function (p) { return String(p.id) === id; })[0] || null; }
  function toast(msg) {
    var t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, 3600);
  }
  function maskPhone(v) {
    var d = String(v).replace(/\D/g, '').slice(0, 11);
    if (d.length <= 2) return d.length ? '(' + d : '';
    if (d.length <= 6) return '(' + d.slice(0, 2) + ') ' + d.slice(2);
    if (d.length <= 10) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6);
    return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7);
  }
  function api(path, opts) {
    opts = opts || {};
    var headers = opts.headers || {};
    if (S.session) headers['X-Access-Token'] = S.session.token;
    if (opts.json) { headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(opts.json); }
    return fetch(path, { method: opts.method || 'GET', headers: headers, body: opts.body })
      .then(function (r) {
        var ct = r.headers.get('content-type') || '';
        var p = ct.indexOf('json') >= 0 ? r.json() : Promise.resolve({});
        return p.then(function (j) { if (!r.ok) { var e = new Error(j.error || 'Erro inesperado.'); e.status = r.status; e.body = j; throw e; } return j; });
      });
  }
  function saveSession() { try { sessionStorage.setItem(STORE, JSON.stringify(S.session)); } catch (e) { /* modo privado */ } }
  function clearSession() { try { sessionStorage.removeItem(STORE); } catch (e) { /* */ } S.session = null; }

  /** Reduz a foto no próprio celular (upload mais rápido; converte HEIC quando o navegador suporta). */
  function compress(file) {
    return new Promise(function (resolve) {
      if (!/^image\//.test(file.type) && !/\.(heic|heif)$/i.test(file.name)) return resolve(file);
      var url = URL.createObjectURL(file);
      var im = new Image();
      im.onload = function () {
        try {
          var max = 1600, w = im.naturalWidth, h = im.naturalHeight, k = Math.min(1, max / Math.max(w, h));
          var c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
          c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
          c.toBlob(function (b) { URL.revokeObjectURL(url); resolve(b && b.size > 1000 ? b : file); }, 'image/jpeg', 0.9);
        } catch (e) { URL.revokeObjectURL(url); resolve(file); }
      };
      im.onerror = function () { URL.revokeObjectURL(url); resolve(file); };
      im.src = url;
    });
  }

  // ---------- estrutura de tela ----------
  var TOTAL = 7;
  function frame(inner, opts) {
    opts = opts || {};
    var pct = Math.max(4, Math.min(100, (S.step / TOTAL) * 100));
    return '<div class="flow__bar">' +
      '<button class="flow__back" data-back aria-label="Voltar" ' + (opts.noBack ? 'disabled' : '') + '>←</button>' +
      '<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(pct) + '"><i style="width:' + pct + '%"></i></div>' +
      '<a class="flow__x" href="/" aria-label="Sair">×</a></div>' +
      '<section class="step ' + (S.dir < 0 ? 'is-back' : '') + '">' + inner + '</section>';
  }
  function render() {
    clearTimeout(S.pollTimer);
    var fn = STEPS[S.step];
    app.innerHTML = fn.html();
    if (fn.bind) fn.bind();
    var back = app.querySelector('[data-back]');
    if (back) back.addEventListener('click', function () { go(S.step - 1); });
    var focusEl = app.querySelector('[data-autofocus]');
    if (focusEl && window.innerWidth > 640) focusEl.focus();
    window.scrollTo(0, 0);
  }
  function go(n) { S.dir = n >= S.step ? 1 : -1; S.step = n; render(); }

  // ---------- passos ----------
  var STEPS = [
    { // 0 boas-vindas
      html: function () {
        return '<div class="welcome"><a class="flow__x welcome__x" href="/" aria-label="Sair">×</a>' +
          '<div class="orb" aria-hidden="true"><div class="orb__ring"></div><div class="orb__ring orb__ring--2"></div><div class="orb__ring orb__ring--3"></div></div>' +
          '<p class="eyebrow eyebrow--light">' + esc(boot.brand) + ' · ' + esc(boot.specialty) + '</p>' +
          '<h1>Uma experiência pensada para o seu rosto.</h1>' +
          '<p>Em poucos passos, você envia suas fotos e visualiza uma simulação ilustrativa do procedimento — criada com inteligência artificial, preservando a sua identidade.</p>' +
          '<button class="btn btn--gold btn--lg btn--block" data-next>' + ICONS.spark + '<span>Começar</span></button>' +
          '<p class="fine">Leva cerca de 2 minutos · Exclusivo para maiores de 18 anos · Fotos criptografadas e excluídas automaticamente em até ' + esc(boot.retention || 30) + ' dias.</p></div>';
      },
      bind: function () { app.querySelector('[data-next]').addEventListener('click', function () { go(1); }); },
    },
    { // 1 nome
      html: function () {
        return frame('<p class="eyebrow">Vamos começar</p><h1>Como podemos te chamar?</h1><p class="step__lead">Seu nome deixa a experiência mais pessoal.</p>' +
          '<form class="step__body" data-form novalidate><label class="field big-input"><span class="sr">Nome</span>' +
          '<input name="name" autocomplete="name" maxlength="80" placeholder="Seu nome" value="' + esc(S.data.name) + '" data-autofocus required></label>' +
          '<p class="form-error" data-err role="alert"></p>' +
          '<div class="step__foot"><button class="btn btn--dark btn--lg btn--block">Continuar</button></div></form>', { noBack: false });
      },
      bind: function () {
        formStep(function (f, err) {
          var v = f.name.value.trim();
          if (v.length < 2) return err('Digite seu nome.');
          S.data.name = v; go(2);
        });
      },
    },
    { // 2 idade
      html: function () {
        return frame('<p class="eyebrow">Olá, ' + esc(firstName()) + '</p><h1>Qual é a sua idade?</h1><p class="step__lead">A avaliação online é exclusiva para maiores de 18 anos.</p>' +
          '<form class="step__body" data-form novalidate><label class="field big-input"><span class="sr">Idade</span>' +
          '<input name="age" inputmode="numeric" pattern="[0-9]*" maxlength="3" placeholder="Ex.: 32" value="' + esc(S.data.age) + '" data-autofocus></label>' +
          '<p class="form-error" data-err role="alert"></p>' +
          '<div class="step__foot"><button class="btn btn--dark btn--lg btn--block">Continuar</button></div></form>');
      },
      bind: function () {
        formStep(function (f, err) {
          var n = parseInt(f.age.value, 10);
          if (!n || n < 1 || n > 100) return err('Informe uma idade válida.');
          if (n < 18) return err('Que bom ter você aqui! A simulação online é exclusiva para maiores de 18 anos. Fale com a clínica para orientações.');
          S.data.age = String(n); go(3);
        });
      },
    },
    { // 3 WhatsApp
      html: function () {
        return frame('<p class="eyebrow">Contato</p><h1>Qual é o seu WhatsApp?</h1><p class="step__lead">É por ele que você poderá receber sua simulação e falar com a equipe.</p>' +
          '<form class="step__body" data-form novalidate><label class="field big-input"><span class="sr">WhatsApp</span>' +
          '<input name="phone" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="(31) 99999-9999" value="' + esc(maskPhone(S.data.phone)) + '" data-autofocus></label>' +
          '<p class="form-error" data-err role="alert"></p>' +
          '<div class="step__foot"><button class="btn btn--dark btn--lg btn--block">Continuar</button></div></form>');
      },
      bind: function () {
        var inp = app.querySelector('input[name="phone"]');
        inp.addEventListener('input', function () { inp.value = maskPhone(inp.value); });
        formStep(function (f, err) {
          var d = f.phone.value.replace(/\D/g, '');
          if (d.length < 10 || d.length > 11) return err('Informe o número com DDD, ex.: (31) 99999-9999.');
          S.data.phone = d; go(4);
        });
      },
    },
    { // 4 região
      html: function () {
        var avail = REGIONS.filter(function (r) { return S.cfg.procedures.some(function (p) { return p.region === r.id; }); });
        return frame('<p class="eyebrow">Sua avaliação</p><h1>Qual região do rosto você deseja avaliar?</h1><p class="step__lead">Escolha a que mais chama sua atenção hoje.</p>' +
          '<div class="step__body options">' + avail.map(function (r) {
            return '<button class="option" data-region="' + r.id + '" aria-pressed="' + (S.data.region === r.id) + '">' +
              '<span class="option__icon">' + (ICONS[r.id] || ICONS.spark) + '</span><span><b>' + esc(r.label) + '</b><small>' + esc(r.hint) + '</small></span></button>';
          }).join('') + '</div>');
      },
      bind: function () {
        app.querySelectorAll('[data-region]').forEach(function (b) {
          b.addEventListener('click', function () {
            var r = b.getAttribute('data-region');
            if (S.data.region !== r) {
              S.data.region = r;
              var list = S.cfg.procedures.filter(function (p) { return p.region === r; });
              var cur = proc();
              if (!cur || cur.region !== r) S.data.procedure_id = list.length === 1 ? list[0].id : null;
            }
            app.querySelectorAll('[data-region]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
            setTimeout(function () { go(5); }, 220);
          });
        });
      },
    },
    { // 5 procedimento
      html: function () {
        var list = S.cfg.procedures.filter(function (p) { return p.region === S.data.region; });
        var others = S.cfg.procedures.filter(function (p) { return p.region !== S.data.region; });
        function opt(p) {
          return '<button class="option" data-proc="' + p.id + '" aria-pressed="' + (String(S.data.procedure_id) === String(p.id)) + '">' +
            '<span class="option__icon">' + (ICONS[p.region] || ICONS.spark) + '</span><span><b>' + esc(p.name) + '</b><small>' + esc(p.tagline) + '</small></span>' +
            (p.price_cents != null ? '<span class="option__price">' + brl(p.price_cents) + '</span>' : '') + '</button>';
        }
        return frame('<p class="eyebrow">Procedimento</p><h1>Qual procedimento você quer simular?</h1>' +
          '<div class="step__body"><div class="options">' + list.map(opt).join('') + '</div>' +
          (others.length ? '<details><summary class="link-btn">Ver outros procedimentos</summary><div class="options" style="margin-top:10px">' + others.map(opt).join('') + '</div></details>' : '') +
          '</div><div class="step__foot"><button class="btn btn--dark btn--lg btn--block" data-next ' + (S.data.procedure_id ? '' : 'disabled') + '>Continuar</button></div>');
      },
      bind: function () {
        var next = app.querySelector('[data-next]');
        app.querySelectorAll('[data-proc]').forEach(function (b) {
          b.addEventListener('click', function () {
            S.data.procedure_id = b.getAttribute('data-proc');
            app.querySelectorAll('[data-proc]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
            next.disabled = false;
          });
        });
        next.addEventListener('click', function () { if (S.data.procedure_id) go(6); });
      },
    },
    { // 6 consentimentos
      html: function () {
        var d = S.data;
        return frame('<p class="eyebrow">Privacidade</p><h1>Sua imagem, suas regras.</h1>' +
          '<p class="step__lead">Suas fotos são criptografadas, ficam em ambiente privado e são excluídas automaticamente em até ' + esc(boot.retention || 30) + ' dias.</p>' +
          '<form class="step__body" data-form novalidate>' +
          '<label class="consent consent--req"><input type="checkbox" name="consent_processing" ' + (d.consent_processing ? 'checked' : '') + '><span><b>Autorizo o uso das minhas fotografias para gerar a simulação</b>' +
          '<small>As fotos serão processadas pelo serviço de inteligência artificial contratado pela clínica, exclusivamente para criar a simulação ilustrativa.</small></span></label>' +
          '<label class="consent"><input type="checkbox" name="consent_share_clinic" ' + (d.consent_share_clinic ? 'checked' : '') + '><span><b>Permito que a equipe da Dra. Jullyana veja minhas fotos e a simulação</b>' +
          '<small>Assim ela pode preparar sua avaliação personalizada.</small></span></label>' +
          '<label class="consent"><input type="checkbox" name="consent_whatsapp" ' + (d.consent_whatsapp ? 'checked' : '') + '><span><b>Aceito receber mensagens pelo WhatsApp</b>' +
          '<small>Para receber minha simulação e o retorno da equipe. Posso cancelar quando quiser.</small></span></label>' +
          '<p class="disclaimer">A simulação é uma <b>representação ilustrativa</b>, não é promessa de resultado nem avaliação clínica. A indicação e os resultados de qualquer procedimento dependem de avaliação individual com a profissional. <a href="/privacidade" target="_blank" rel="noopener">Política de privacidade</a>.</p>' +
          '<p class="form-error" data-err role="alert"></p>' +
          '<div class="step__foot"><button class="btn btn--dark btn--lg btn--block">Concordo e continuar</button></div></form>');
      },
      bind: function () {
        formStep(function (f, err) {
          if (!f.consent_processing.checked) return err('Para gerar sua simulação, precisamos da sua autorização para usar as fotos.');
          S.data.consent_processing = true;
          S.data.consent_share_clinic = f.consent_share_clinic.checked;
          S.data.consent_whatsapp = f.consent_whatsapp.checked;
          go(7);
        });
      },
    },
    { // 7 fotos
      html: function () {
        var p = proc();
        var needLat = p && p.sim_angle === 'lateral';
        function tile(k) {
          var i = PHOTO_INFO[k];
          var req = k === 'frontal' ? 'Obrigatória' : (needLat ? 'Envie ao menos uma lateral' : 'Recomendada');
          var prev = S.previews[k];
          return '<label class="upload ' + (prev ? 'has-file' : '') + '" data-tile="' + k + '">' +
            '<input type="file" accept="image/*" name="' + k + '" aria-label="' + esc(i.label) + '">' +
            '<span class="upload__thumb">' + (prev ? '<img src="' + prev + '" alt="Pré-visualização ' + esc(i.label) + '">' : ICONS[i.icon]) + '</span>' +
            '<span><span class="req">' + req + '</span><b>' + esc(i.label) + '</b><small>' + (prev ? 'Toque para trocar' : esc(i.hint)) + '</small></span>' +
            (prev ? '<span class="upload__status">✓</span>' : '') + '</label>';
        }
        return frame('<p class="eyebrow">Fotografias</p><h1>Agora, suas fotos.</h1>' +
          '<p class="step__lead">Para uma simulação fiel, siga estas orientações:</p>' +
          '<div class="tips"><span>☀️ Luz natural, de frente para a janela</span><span>🙂 Expressão neutra, boca relaxada</span><span>💇‍♀️ Cabelo preso, rosto livre</span><span>📵 Sem filtros, óculos ou maquiagem pesada</span></div>' +
          '<div class="step__body"><div class="uploads">' + tile('frontal') + tile('direita') + tile('esquerda') + '</div>' +
          '<p class="form-error" data-err role="alert"></p></div>' +
          '<div class="step__foot"><button class="btn btn--gold btn--lg btn--block" data-submit>' + ICONS.spark + '<span>Gerar minha simulação</span></button>' +
          '<p class="fine center">Ao enviar, você confirma ter 18 anos ou mais e que as fotos são suas.</p></div>');
      },
      bind: function () {
        app.querySelectorAll('.upload input').forEach(function (inp) {
          inp.addEventListener('change', function () {
            var file = inp.files && inp.files[0];
            if (!file) return;
            if (file.size > 25 * 1024 * 1024) { toast('Foto muito grande. Escolha outra imagem.'); return; }
            var k = inp.name;
            compress(file).then(function (blob) {
              if (S.previews[k]) URL.revokeObjectURL(S.previews[k]);
              S.photos[k] = blob;
              S.previews[k] = URL.createObjectURL(blob);
              render();
            });
          });
        });
        app.querySelector('[data-submit]').addEventListener('click', submit);
      },
    },
  ];

  function formStep(onOk) {
    var f = app.querySelector('[data-form]');
    var errEl = app.querySelector('[data-err]');
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      errEl.textContent = '';
      onOk(f, function (m) { errEl.textContent = m; });
    });
  }

  // ---------- envio ----------
  function submit() {
    var p = proc();
    var errEl = app.querySelector('[data-err]');
    if (!S.photos.frontal) { errEl.textContent = 'Envie a foto frontal para continuar.'; return; }
    if (p && p.sim_angle === 'lateral' && !S.photos.direita && !S.photos.esquerda) {
      errEl.textContent = 'Para ' + p.name + ', envie também uma foto lateral do rosto.'; return;
    }
    var fd = new FormData();
    Object.keys(S.data).forEach(function (k) { fd.append(k, S.data[k] == null ? '' : String(S.data[k])); });
    Object.keys(S.photos).forEach(function (k) { fd.append(k, S.photos[k], k + '.jpg'); });
    showUploading(0);
    var xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/assessments');
    xhr.upload.onprogress = function (e) { if (e.lengthComputable) showUploading(e.loaded / e.total); };
    xhr.onload = function () {
      var j = {}; try { j = JSON.parse(xhr.responseText); } catch (e) { /* */ }
      if (xhr.status === 201) {
        S.session = { id: j.id, token: j.token };
        saveSession();
        startPolling();
      } else {
        go(7);
        setTimeout(function () { var el = app.querySelector('[data-err]'); if (el) el.textContent = j.error || 'Não foi possível enviar suas fotos. Tente novamente.'; }, 30);
      }
    };
    xhr.onerror = function () {
      go(7);
      setTimeout(function () { var el = app.querySelector('[data-err]'); if (el) el.textContent = 'Sem conexão. Verifique sua internet e tente novamente.'; }, 30);
    };
    xhr.send(fd);
  }

  var MESSAGES = ['Preparando suas fotografias', 'Criando sua simulação ilustrativa', 'Preservando cada traço seu', 'Refinando os detalhes', 'Quase pronto'];
  function processingHtml(title, sub) {
    return '<div class="processing" role="status"><div><div class="orb" aria-hidden="true"><div class="orb__ring"></div><div class="orb__ring orb__ring--2"></div><div class="orb__ring orb__ring--3"></div>' +
      '<svg class="orb__face" viewBox="0 0 120 160"><path d="M60 14c-24 0-38 20-38 46 0 18 6 34 14 46 7 10 15 18 24 22 9-4 17-12 24-22 8-12 14-28 14-46 0-26-14-46-38-46Z" fill="none" stroke="currentColor" stroke-width=".8"/><path d="M42 66c5-3 11-3 15 0M63 66c4-3 10-3 15 0M60 72v20c-3 3-3 6 0 7M50 112c6 4 14 4 20 0" fill="none" stroke="currentColor" stroke-width=".8" stroke-linecap="round"/></svg></div>' +
      '<h2>' + title + '</h2><p data-msg>' + sub + '</p><div class="shimmer"></div></div></div>';
  }
  function showUploading(frac) {
    var pct = Math.round(frac * 100);
    var existing = app.querySelector('[data-uploading]');
    if (existing) { existing.querySelector('[data-msg]').textContent = 'Enviando suas fotos com segurança · ' + pct + '%'; return; }
    app.innerHTML = '<div data-uploading>' + processingHtml('Estamos preparando sua experiência.', 'Enviando suas fotos com segurança · ' + pct + '%') + '</div>';
  }

  function startPolling() {
    var i = 0;
    app.innerHTML = processingHtml('Estamos preparando sua experiência.', MESSAGES[0]);
    var msgTimer = setInterval(function () {
      var el = app.querySelector('[data-msg]');
      if (!el) return clearInterval(msgTimer);
      i = Math.min(i + 1, MESSAGES.length - 1);
      el.style.opacity = 0;
      setTimeout(function () { el.textContent = MESSAGES[i]; el.style.opacity = 1; }, 300);
    }, 4200);
    var started = Date.now();
    (function poll() {
      api('/api/assessments/' + S.session.id).then(function (st) {
        S.status = st;
        if (st.sim_status === 'processando' && Date.now() - started < 5 * 60 * 1000) {
          S.pollTimer = setTimeout(poll, 2500);
          return;
        }
        clearInterval(msgTimer);
        showResult();
      }).catch(function (e) {
        clearInterval(msgTimer);
        if (e.status === 404) { clearSession(); S.step = 0; render(); return; }
        S.pollTimer = setTimeout(poll, 4000);
      });
    })();
  }

  function loadImage(kind) {
    return fetch('/api/assessments/' + S.session.id + '/file/' + kind, { headers: { 'X-Access-Token': S.session.token }, cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('img'); return r.blob(); })
      .then(function (b) { if (S.imgs[kind]) URL.revokeObjectURL(S.imgs[kind].url); S.imgs[kind] = { url: URL.createObjectURL(b), blob: b }; return S.imgs[kind]; });
  }

  // ---------- resultado ----------
  function showResult() {
    var st = S.status;
    if (st.sim_status === 'pronto' && st.simulation) {
      Promise.all([loadImage(st.simulation.source_kind), loadImage('simulacao')]).then(function (r) { renderResult(r[0].url, r[1].url); })
        .catch(function () { renderMessage('Não conseguimos carregar sua simulação.', 'Verifique sua conexão e tente novamente.', true); });
    } else if (st.sim_status === 'indisponivel') {
      renderMessage('Suas fotos foram recebidas.', 'A simulação por inteligência artificial está temporariamente indisponível, mas a equipe já recebeu sua solicitação e poderá preparar sua avaliação personalizada.', false);
    } else if (st.sim_status === 'expirado') {
      renderMessage('Esta simulação expirou.', 'Por privacidade, suas fotos e simulações são excluídas automaticamente. Você pode fazer uma nova avaliação quando quiser.', false, true);
    } else {
      renderMessage('Não foi possível gerar sua simulação.', st.sim_error || 'Tente novamente em instantes.', st.sim_count < st.max_simulations && st.features.ai);
    }
  }

  function renderMessage(title, text, canRetry, isNew) {
    app.innerHTML = '<div class="flow__bar"><span></span><div class="progress"><i style="width:100%"></i></div><a class="flow__x" href="/" aria-label="Sair">×</a></div>' +
      '<section class="step"><p class="eyebrow">Sua avaliação</p><h2>' + esc(title) + '</h2><p class="step__lead">' + esc(text) + '</p>' +
      '<div class="step__body final-actions">' +
      (canRetry ? '<button class="btn btn--gold btn--lg btn--block" data-retry>' + ICONS.spark + '<span>Tentar novamente</span></button>' : '') +
      (isNew ? '<button class="btn btn--dark btn--lg btn--block" data-new>Fazer nova avaliação</button>' : '') +
      '<button class="btn btn--dark btn--lg btn--block" data-eval>Solicitar avaliação personalizada</button>' +
      '<button class="btn btn--glass-dark btn--lg btn--block" data-team>' + ICONS.wa + '<span>Conversar com a equipe</span></button>' +
      '</div>' + deleteBlock() + '</section>';
    bindCommon();
    var retry = app.querySelector('[data-retry]');
    if (retry) retry.addEventListener('click', function () { regenerate({}); });
    var nw = app.querySelector('[data-new]');
    if (nw) nw.addEventListener('click', restart);
  }

  function renderResult(before, after) {
    var st = S.status;
    var left = st.max_simulations - st.sim_count;
    app.innerHTML = '<div class="flow__bar"><span></span><div class="progress"><i style="width:100%"></i></div><a class="flow__x" href="/" aria-label="Sair">×</a></div>' +
      '<section class="step"><p class="eyebrow">' + esc(st.procedure_name) + '</p><h2>Sua simulação está pronta.</h2>' +
      '<p class="step__lead">Arraste para comparar, ' + esc(firstName()) + '.</p>' +
      '<div class="compare" data-compare style="--pos:50%"><img src="' + before + '" alt="Sua foto original">' +
      '<div class="compare__after"><img src="' + after + '" alt="Simulação ilustrativa gerada por IA"></div>' +
      '<span class="compare__tag compare__tag--l">Antes</span><span class="compare__tag compare__tag--r">Simulação</span>' +
      '<div class="compare__line"></div><div class="compare__knob">' + ICONS.arrows + '</div>' +
      '<input class="compare__range" type="range" min="0" max="100" value="50" aria-label="Comparar antes e simulação"></div>' +
      '<p class="disclaimer" style="margin-top:14px">Representação <b>ilustrativa</b> gerada por inteligência artificial. Não é promessa de resultado nem avaliação clínica — a indicação e os resultados dependem de avaliação individual com a profissional.</p>' +
      '<div class="step__body final-actions" style="margin-top:18px">' +
      '<button class="btn btn--gold btn--lg btn--block" data-continue>Continuar</button>' +
      '<div class="row"><button class="btn btn--glass-dark" data-share>' + ICONS.share + '<span>Compartilhar</span></button>' +
      (left > 0 ? '<button class="btn btn--glass-dark" data-regen-open>' + ICONS.spark + '<span>Gerar outra</span></button>' : '') + '</div>' +
      (left > 0 ? '<div data-regen hidden class="notice"><p style="margin:0 0 10px"><b>Gerar outra simulação</b> · ' + left + ' restante' + (left > 1 ? 's' : '') + '</p>' +
        '<p class="fine" style="margin:0 0 6px">Foto</p><div class="pill-group" data-angle>' + st.photos.map(function (k) {
          return '<button aria-pressed="' + (k === st.simulation.source_kind) + '" data-v="' + k + '">' + esc(PHOTO_INFO[k].label) + '</button>';
        }).join('') + '</div>' +
        '<p class="fine" style="margin:12px 0 6px">Intensidade</p><div class="pill-group" data-intensity>' +
        '<button aria-pressed="' + (st.simulation.intensity !== 'moderada') + '" data-v="sutil">Sutil</button><button aria-pressed="' + (st.simulation.intensity === 'moderada') + '" data-v="moderada">Moderada</button></div>' +
        '<button class="btn btn--dark btn--block" style="margin-top:14px" data-regen-go>Gerar simulação</button></div>' : '') +
      '</div>' + deleteBlock() + '</section>';

    var cmp = app.querySelector('[data-compare]');
    var range = cmp.querySelector('input');
    // o "depois" aparece à direita da linha: inset à esquerda = posição
    range.addEventListener('input', function () { cmp.style.setProperty('--pos', range.value + '%'); });
    // pequena animação de apresentação
    var t0 = null;
    function intro(ts) {
      if (!t0) t0 = ts;
      var p = Math.min(1, (ts - t0) / 1600);
      var v = 50 + Math.sin(p * Math.PI * 2) * 18 * (1 - p);
      cmp.style.setProperty('--pos', v + '%'); range.value = v;
      if (p < 1) requestAnimationFrame(intro);
    }
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) requestAnimationFrame(intro);

    app.querySelector('[data-continue]').addEventListener('click', renderFinal);
    app.querySelector('[data-share]').addEventListener('click', share);
    var open = app.querySelector('[data-regen-open]');
    if (open) {
      var panel = app.querySelector('[data-regen]');
      open.addEventListener('click', function () { panel.hidden = !panel.hidden; });
      ['[data-angle]', '[data-intensity]'].forEach(function (sel) {
        app.querySelectorAll(sel + ' button').forEach(function (b) {
          b.addEventListener('click', function () { app.querySelectorAll(sel + ' button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); });
        });
      });
      app.querySelector('[data-regen-go]').addEventListener('click', function () {
        var a = app.querySelector('[data-angle] [aria-pressed="true"]');
        var it = app.querySelector('[data-intensity] [aria-pressed="true"]');
        regenerate({ angle: a ? a.getAttribute('data-v') : undefined, intensity: it ? it.getAttribute('data-v') : 'sutil' });
      });
    }
    bindCommon();
  }

  function renderFinal() {
    var st = S.status;
    var needConsent = !st.consent_whatsapp;
    app.innerHTML = '<div class="flow__bar"><button class="flow__back" data-back-result aria-label="Voltar">←</button><div class="progress"><i style="width:100%"></i></div><a class="flow__x" href="/" aria-label="Sair">×</a></div>' +
      '<section class="step"><div class="orb" aria-hidden="true" style="width:120px;margin:10px auto 26px"><div class="orb__ring"></div><div class="orb__ring orb__ring--2"></div><div class="orb__ring orb__ring--3"></div></div>' +
      '<h2 class="center">Gostou de conhecer essa possibilidade?</h2>' +
      '<p class="step__lead center">O próximo passo é uma avaliação personalizada com a Dra. Jullyana.</p>' +
      '<div class="step__body final-actions">' +
      (needConsent && st.features.whatsapp_api ? '<label class="consent"><input type="checkbox" data-wa-consent><span><b>Aceito receber mensagens pelo WhatsApp</b><small>Necessário para enviarmos sua simulação.</small></span></label>' : '') +
      '<button class="btn btn--gold btn--lg btn--block" data-send-wa>' + ICONS.wa + '<span>Enviar minha simulação pelo WhatsApp</span></button>' +
      '<button class="btn btn--dark btn--lg btn--block" data-eval>Solicitar avaliação personalizada</button>' +
      '<button class="btn btn--glass-dark btn--lg btn--block" data-team>' + ICONS.wa + '<span>Conversar com a equipe</span></button>' +
      '<p class="form-error" data-err role="alert"></p>' +
      '</div>' + deleteBlock() + '</section>';
    app.querySelector('[data-back-result]').addEventListener('click', showResult);
    app.querySelector('[data-send-wa]').addEventListener('click', sendWhatsApp);
    bindCommon();
  }

  function deleteBlock() {
    return '<div class="center" style="margin-top:22px"><button class="link-btn" data-del>Excluir meus dados e fotos agora</button>' +
      '<div data-del-confirm hidden class="notice" style="margin-top:8px"><p style="margin:0 0 10px">Tem certeza? Suas fotos, simulações e esta solicitação serão apagadas definitivamente.</p>' +
      '<div class="row"><button class="btn btn--ghost btn--sm" data-del-no>Cancelar</button><button class="btn btn--dark btn--sm" data-del-yes>Excluir</button></div></div></div>';
  }

  function bindCommon() {
    var ev = app.querySelector('[data-eval]');
    if (ev) ev.addEventListener('click', requestEvaluation);
    var team = app.querySelector('[data-team]');
    if (team) team.addEventListener('click', function () { openTeam(); });
    var del = app.querySelector('[data-del]');
    if (del) {
      var box = app.querySelector('[data-del-confirm]');
      del.addEventListener('click', function () { box.hidden = false; });
      app.querySelector('[data-del-no]').addEventListener('click', function () { box.hidden = true; });
      app.querySelector('[data-del-yes]').addEventListener('click', function () {
        api('/api/assessments/' + S.session.id, { method: 'DELETE' }).then(function () {
          clearSession();
          app.innerHTML = '<section class="step"><h2>Dados excluídos.</h2><p class="step__lead">Suas fotos, simulações e esta solicitação foram apagadas definitivamente.</p>' +
            '<div class="final-actions"><a class="btn btn--dark btn--lg btn--block" href="/">Voltar ao site</a></div></section>';
        }).catch(function (e) { toast(e.message); });
      });
    }
  }

  function regenerate(opts) {
    api('/api/assessments/' + S.session.id + '/regenerate', { method: 'POST', json: opts })
      .then(function () { startPolling(); })
      .catch(function (e) { toast(e.message); });
  }

  function requestEvaluation() {
    var btn = app.querySelector('[data-eval]');
    if (btn) btn.disabled = true;
    api('/api/assessments/' + S.session.id + '/request-evaluation', { method: 'POST', json: {} }).then(function (r) {
      S.status.evaluation_requested = true;
      if (btn) { btn.disabled = false; btn.innerHTML = '✓ <span>Avaliação solicitada</span>'; }
      if (r.wa_link) window.location.href = r.wa_link;
      else toast('Pedido enviado! A equipe entrará em contato pelo seu WhatsApp.');
    }).catch(function (e) { if (btn) btn.disabled = false; toast(e.message); });
  }

  function openTeam() {
    api('/api/public/config').then(function (c) {
      var n = (c.site.whatsapp_number || '').replace(/\D/g, '');
      if (!n) { toast('Em breve a equipe entrará em contato pelo seu WhatsApp.'); return; }
      var text = 'Olá! Sou ' + S.status.name + ' e fiz a simulação' + (S.status.procedure_name ? ' de ' + S.status.procedure_name : '') + ' no site. Gostaria de conversar com a equipe.';
      window.location.href = 'https://wa.me/' + n + '?text=' + encodeURIComponent(text);
    }).catch(function () { toast('Sem conexão. Tente novamente.'); });
  }

  function sendWhatsApp() {
    var st = S.status;
    var btn = app.querySelector('[data-send-wa]');
    var err = app.querySelector('[data-err]');
    err.textContent = '';
    if (!st.features.whatsapp_api) {
      // Envio automático ainda não ativado: a cliente baixa a imagem e conversa com a clínica.
      share().then(function () { err.textContent = 'O envio automático ainda não está ativo. Salve a imagem e compartilhe no WhatsApp.'; });
      return;
    }
    var chk = app.querySelector('[data-wa-consent]');
    if (!st.consent_whatsapp && (!chk || !chk.checked)) { err.textContent = 'Marque a autorização para recebermos seu consentimento de envio pelo WhatsApp.'; return; }
    btn.disabled = true;
    btn.querySelector('span').textContent = 'Enviando…';
    api('/api/assessments/' + S.session.id + '/whatsapp', { method: 'POST', json: { consent: true } }).then(function () {
      st.consent_whatsapp = true;
      btn.querySelector('span').textContent = 'Enviado para o seu WhatsApp ✓';
      toast('Simulação enviada! Confira seu WhatsApp.');
      if (chk) chk.closest('label').remove();
    }).catch(function (e) {
      btn.disabled = false;
      btn.querySelector('span').textContent = 'Enviar minha simulação pelo WhatsApp';
      err.textContent = e.message;
    });
  }

  function share() {
    var sim = S.imgs.simulacao;
    if (!sim) return Promise.resolve();
    var file;
    try { file = new File([sim.blob], 'minha-simulacao.jpg', { type: sim.blob.type || 'image/jpeg' }); } catch (e) { file = null; }
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      return navigator.share({ files: [file], title: 'Minha simulação', text: 'Simulação ilustrativa — ' + (boot.brand || '') })
        .catch(function () { /* cancelado */ });
    }
    var a = document.createElement('a');
    a.href = sim.url; a.download = 'minha-simulacao.jpg';
    document.body.appendChild(a); a.click(); a.remove();
    toast('Imagem salva no seu dispositivo.');
    return Promise.resolve();
  }

  function restart() {
    clearSession();
    S.photos = {}; S.previews = {}; S.status = null;
    go(0);
  }

  // ---------- início ----------
  api('/api/public/config').then(function (cfg) {
    S.cfg = cfg;
    var params = new URLSearchParams(location.search);
    var slug = params.get('p');
    if (slug) {
      var p = cfg.procedures.filter(function (x) { return x.slug === slug; })[0];
      if (p) { S.data.procedure_id = p.id; S.data.region = p.region; }
    }
    var saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(STORE) || 'null'); } catch (e) { saved = null; }
    if (saved && saved.id && saved.token && !params.has('nova')) {
      S.session = saved;
      startPolling();
    } else {
      render();
    }
  }).catch(function () {
    app.innerHTML = '<section class="step"><h2>Sem conexão.</h2><p class="step__lead">Verifique sua internet e tente novamente.</p><a class="btn btn--dark btn--lg" href="/avaliacao">Recarregar</a></section>';
  });
})();
