/* Painel administrativo — Dra. Jullyana Santana */
(function () {
  'use strict';
  var root = document.getElementById('root');
  var modalRoot = document.getElementById('modal-root');
  var ME = null, PERMS = [], ROLES = {}, PROCS = [], BADGES = {};

  // ---------- utilidades ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function can(p) { return PERMS.indexOf(p) >= 0; }
  function brl(c) { return c == null ? '—' : (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
  function dt(s) { return s ? new Date(s).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'; }
  function day(s) { return new Date(s).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }); }
  function hm(s) { return new Date(s).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); }
  function phoneFmt(p) {
    var d = String(p || '').replace(/\D/g, '');
    if (d.indexOf('55') === 0 && d.length >= 12) d = d.slice(2);
    if (d.length === 11) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7);
    if (d.length === 10) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6);
    return p || '';
  }
  function waLink(phone, text) { var d = String(phone || '').replace(/\D/g, ''); return d ? 'https://wa.me/' + d + (text ? '?text=' + encodeURIComponent(text) : '') : ''; }
  function localInput(d) { var x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 16); }
  var LABEL = {
    novo: 'Novo', avaliacao_solicitada: 'Pediu avaliação', em_contato: 'Em contato', agendado: 'Agendado', concluido: 'Concluído', arquivado: 'Arquivado',
    confirmado: 'Confirmado', realizado: 'Realizado', cancelado: 'Cancelado', faltou: 'Faltou',
    pendente: 'Pendente', processando: 'Gerando', pronto: 'Simulação pronta', erro: 'Erro na simulação', indisponivel: 'IA desativada', expirado: 'Fotos excluídas',
    agendamento: 'Agendamento', informacao: 'Informações', avaliacao: 'Avaliação',
    clinica: 'Clínica', profissional: 'Profissional', resultados: 'Resultados',
    enviado: 'Enviado', entregue: 'Entregue', lido: 'Lido', falhou: 'Falhou', recebido: 'Recebido',
  };
  function badge(s) { return '<span class="badge badge--' + esc(s) + '">' + esc(LABEL[s] || s) + '</span>'; }
  function toast(msg) {
    var t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, 3400);
  }
  function api(method, path, body) {
    var opts = { method: method, headers: { 'X-Requested-With': 'fetch' }, credentials: 'same-origin' };
    if (body instanceof FormData) opts.body = body;
    else if (body !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    return fetch('/api/admin' + path, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 401 && path !== '/login') { ME = null; renderLogin(); }
        if (!r.ok) { var e = new Error(j.error || 'Erro inesperado.'); e.status = r.status; e.body = j; throw e; }
        return j;
      });
    });
  }
  function fail(e) { toast(e.message || 'Erro inesperado.'); }

  var I = {
    home: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/></svg>',
    inbox: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M4 13l2-8h12l2 8v6H4zM4 13h5l1 2h4l1-2h5"/></svg>',
    cal: '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M4 10h16M9 3v4M15 3v4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    users: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="19" cy="12" r="1.8" fill="currentColor"/></svg>',
    spark: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2.5c.4 4.6 2.9 7.1 7.5 7.5-4.6.4-7.1 2.9-7.5 7.5-.4-4.6-2.9-7.1-7.5-7.5 4.6-.4 7.1-2.9 7.5-7.5Z"/></svg>',
    tag: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5" fill="currentColor"/></svg>',
    img: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="9" cy="10" r="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M4 18l5-5 4 4 3-3 4 4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
    wa: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M4 20l1.3-4.2A8 8 0 1 1 8.4 19z"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.6"/><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/></svg>',
    shield: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/></svg>',
    team: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.4" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M3 20c1-3.5 3.3-5 6-5s5 1.5 6 5M16 5.5a3 3 0 0 1 0 6M18 14.5c1.6.6 2.6 2.4 3 4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  };
  var NAV = [
    { r: 'inicio', t: 'Início', i: 'home', tab: true },
    { r: 'solicitacoes', t: 'Solicitações', i: 'inbox', tab: true, badge: 'req' },
    { r: 'agenda', t: 'Agenda', i: 'cal', tab: true },
    { r: 'clientes', t: 'Clientes', i: 'users', tab: true },
    { r: 'procedimentos', t: 'Procedimentos', i: 'tag' },
    { r: 'galeria', t: 'Galeria', i: 'img' },
    { r: 'whatsapp', t: 'WhatsApp', i: 'wa' },
    { r: 'configuracoes', t: 'Configurações', i: 'gear' },
    { r: 'equipe', t: 'Equipe', i: 'team', perm: 'users' },
    { r: 'auditoria', t: 'Auditoria', i: 'shield', perm: 'audit' },
  ];

  // ---------- modal ----------
  function openModal(html, onBind) {
    modalRoot.innerHTML = '<div class="modal"><div class="sheet__backdrop" data-close></div><div class="sheet__panel" role="dialog" aria-modal="true">' +
      '<div class="sheet__grip"></div><button class="sheet__close" data-close aria-label="Fechar">×</button>' + html + '</div></div>';
    document.body.style.overflow = 'hidden';
    modalRoot.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', closeModal); });
    if (onBind) onBind(modalRoot.querySelector('.sheet__panel'));
  }
  function closeModal() { modalRoot.innerHTML = ''; document.body.style.overflow = ''; }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });

  function confirmBox(text, okLabel) {
    return new Promise(function (resolve) {
      openModal('<h2>Confirmar</h2><p>' + esc(text) + '</p><div class="row"><button class="btn btn--ghost" data-no>Cancelar</button><button class="btn btn--dark" data-yes>' + esc(okLabel || 'Confirmar') + '</button></div>', function (p) {
        p.querySelector('[data-no]').addEventListener('click', function () { closeModal(); resolve(false); });
        p.querySelector('[data-yes]').addEventListener('click', function () { closeModal(); resolve(true); });
      });
    });
  }

  /** Formulário genérico. fields: [{name,label,type,options,value,required,hint,full}] */
  function field(f) {
    var v = f.value == null ? '' : f.value;
    var req = f.required ? ' required' : '';
    if (f.type === 'checkbox') return '<label class="switch"><input type="checkbox" name="' + f.name + '"' + (v ? ' checked' : '') + '> ' + esc(f.label) + '</label>';
    var input;
    if (f.type === 'textarea') input = '<textarea name="' + f.name + '"' + req + ' rows="' + (f.rows || 4) + '">' + esc(v) + '</textarea>';
    else if (f.type === 'select') {
      input = '<select name="' + f.name + '"' + req + '>' + f.options.map(function (o) {
        return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(v) ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
      }).join('') + '</select>';
    } else input = '<input name="' + f.name + '" type="' + (f.type || 'text') + '" value="' + esc(v) + '"' + req + (f.placeholder ? ' placeholder="' + esc(f.placeholder) + '"' : '') + (f.inputmode ? ' inputmode="' + f.inputmode + '"' : '') + '>';
    return '<label class="field"><span>' + esc(f.label) + '</span>' + input + (f.hint ? '<small class="fine">' + esc(f.hint) + '</small>' : '') + '</label>';
  }
  function formHtml(fields, submitLabel, extra) {
    return '<form class="form" novalidate>' + fields.map(function (f) { return Array.isArray(f) ? '<div class="row2">' + f.map(field).join('') + '</div>' : field(f); }).join('') +
      (extra || '') + '<p class="form-error" data-err role="alert"></p><button class="btn btn--dark btn--lg btn--block" type="submit">' + esc(submitLabel || 'Salvar') + '</button></form>';
  }
  function readForm(form) {
    var out = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name) return;
      out[el.name] = el.type === 'checkbox' ? el.checked : el.value;
    });
    return out;
  }
  function modalForm(title, fields, submitLabel, onSubmit, extra) {
    openModal('<h2>' + esc(title) + '</h2>' + formHtml(fields, submitLabel, extra), function (p) {
      var form = p.querySelector('form');
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var btn = form.querySelector('[type=submit]');
        var err = form.querySelector('[data-err]');
        err.textContent = ''; btn.disabled = true;
        Promise.resolve(onSubmit(readForm(form), form)).then(function (keep) { btn.disabled = false; if (!keep) closeModal(); })
          .catch(function (e) { btn.disabled = false; err.textContent = e.message; });
      });
    });
  }

  // ---------- login ----------
  function renderLogin() {
    closeModal();
    root.innerHTML = '<div class="login"><form class="login__card" novalidate>' +
      '<div class="brand"><span class="brand__name">Jullyana Santana</span><span class="brand__sub">Painel administrativo</span></div>' +
      '<label class="field"><span>E-mail</span><input name="email" type="email" autocomplete="username" required></label>' +
      '<label class="field"><span>Senha</span><input name="password" type="password" autocomplete="current-password" required></label>' +
      '<p class="form-error" data-err role="alert"></p>' +
      '<button class="btn btn--dark btn--lg btn--block" type="submit">Entrar</button>' +
      '<a class="fine center" href="/">← Voltar ao site</a></form></div>';
    var f = root.querySelector('form');
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var err = f.querySelector('[data-err]'); err.textContent = '';
      var btn = f.querySelector('button'); btn.disabled = true;
      api('POST', '/login', { email: f.email.value, password: f.password.value })
        .then(function () { return boot(); })
        .catch(function (e) { btn.disabled = false; err.textContent = e.message; });
    });
  }

  // ---------- estrutura ----------
  function shell(route, title, content, action) {
    var items = NAV.filter(function (n) { return !n.perm || can(n.perm); });
    var side = '<aside class="side"><div class="brand"><span class="brand__name">Jullyana Santana</span><span class="brand__sub">Painel</span></div>' +
      items.map(function (n) {
        return '<a href="#/' + n.r + '" class="' + (route === n.r ? 'is-on' : '') + '">' + I[n.i] + '<span>' + n.t + '</span>' +
          (n.badge && BADGES[n.badge] ? '<span class="dot">' + BADGES[n.badge] + '</span>' : '') + '</a>';
      }).join('') +
      '<div class="side__foot"><span>' + esc(ME.name) + ' · ' + esc(ROLES[ME.role] || ME.role) + '</span><a href="/sistema" target="_blank" rel="noopener">Sistema da clínica ↗</a><a href="/" target="_blank" rel="noopener">Ver site ↗</a><button data-logout>Sair</button></div></aside>';
    var tabs = '<nav class="tabbar" aria-label="Navegação">' + items.filter(function (n) { return n.tab; }).map(function (n) {
      return '<a href="#/' + n.r + '" class="' + (route === n.r ? 'is-on' : '') + '">' + I[n.i] + '<span>' + n.t + '</span>' +
        (n.badge && BADGES[n.badge] ? '<span class="dot">' + BADGES[n.badge] + '</span>' : '') + '</a>';
    }).join('') + '<a href="#/mais" class="' + (['mais', 'procedimentos', 'galeria', 'whatsapp', 'configuracoes', 'equipe', 'auditoria'].indexOf(route) >= 0 ? 'is-on' : '') + '">' + I.more + '<span>Mais</span></a></nav>';
    root.innerHTML = '<div class="shell">' + side + '<main class="main"><div class="topbar"><h1>' + esc(title) + '</h1>' + (action || '') + '</div><div data-view>' + content + '</div></main>' + tabs + '</div>';
    var lo = root.querySelector('[data-logout]');
    if (lo) lo.addEventListener('click', logout);
    return root.querySelector('[data-view]');
  }
  function logout() { api('POST', '/logout', {}).then(function () { ME = null; renderLogin(); }).catch(fail); }
  function loading(route, title) { shell(route, title, '<div class="empty"><div class="shimmer"></div></div>'); }

  // ---------- roteador ----------
  function router() {
    if (!ME) return;
    var h = location.hash.replace(/^#\/?/, '') || 'inicio';
    var parts = h.split('/');
    var views = {
      inicio: viewHome, solicitacoes: viewRequests, avaliacoes: viewAssessment, agenda: viewAgenda, clientes: viewClients,
      procedimentos: viewProcedures, galeria: viewGallery, whatsapp: viewWhatsApp, configuracoes: viewSettings,
      equipe: viewTeam, auditoria: viewAudit, mais: viewMore,
    };
    closeModal();
    (views[parts[0]] || viewHome)(parts[1]);
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', router);

  function refreshBadges() {
    return api('GET', '/dashboard').then(function (d) { BADGES.req = (d.counts.leads_novos || 0) + (d.counts.avaliacoes_novas || 0); return d; });
  }

  // ---------- Início ----------
  function viewHome() {
    loading('inicio', 'Olá, ' + ME.name.split(' ')[0].replace(/^Dra\.?$/, ME.name.split(' ')[1] || ''));
    refreshBadges().then(function (d) {
      var c = d.counts, s = d.setup;
      var checks = [
        [s.whatsapp_number, 'Número de WhatsApp do site', 'Configurações → WhatsApp público', '#/configuracoes'],
        [s.ai, 'Simulação por IA ativa' + (s.ai ? ' (' + s.ai_provider + ')' : ''), 'Defina a chave da IA no servidor (veja o README)'],
        [s.whatsapp_api, 'WhatsApp Business Cloud API', 'Defina WHATSAPP_TOKEN e WHATSAPP_PHONE_NUMBER_ID'],
        [s.clinic_notify, 'Notificações da clínica', 'Defina CLINIC_NOTIFY_PHONE'],
        [s.webhook_secret, 'Webhook do WhatsApp protegido', 'Defina WHATSAPP_APP_SECRET'],
        [s.sistema, 'Integração com o Sistema da Clínica', 'Defina SISTEMA_SUPABASE_URL, SISTEMA_SUPABASE_KEY e SISTEMA_TOKEN'],
      ];
      var html = '<div class="kpis">' +
        '<a class="kpi kpi--gold" href="#/solicitacoes"><b>' + (c.avaliacoes_novas + c.leads_novos) + '</b><span>Solicitações novas</span></a>' +
        '<a class="kpi" href="#/agenda"><b>' + c.agenda_hoje + '</b><span>Atendimentos hoje</span></a>' +
        '<a class="kpi" href="#/solicitacoes"><b>' + c.avaliacoes_30d + '</b><span>Avaliações IA (30 dias)</span></a>' +
        '<a class="kpi" href="#/clientes"><b>' + c.clientes + '</b><span>Clientes</span></a></div>' +
        '<div class="grid2"><div>' +
        '<div class="panel"><h2>Próximos atendimentos</h2><div class="list">' + (d.upcoming.length ? d.upcoming.map(function (a) {
          return '<a class="item" href="#/agenda"><span class="time">' + hm(a.starts_at) + '</span><span class="item__main"><b>' + esc(a.client_name) + '</b><small>' +
            esc(a.procedure_name || 'Atendimento') + ' · ' + new Date(a.starts_at).toLocaleDateString('pt-BR') + '</small></span>' + badge(a.status) + '</a>';
        }).join('') : '<p class="empty">Nenhum atendimento futuro.</p>') + '</div></div>' +
        '<div class="panel"><h2>Atividade recente</h2><div class="list">' + (d.recent.length ? d.recent.map(function (r) {
          var href = r.tipo === 'avaliacao' ? '#/avaliacoes/' + r.id : '#/solicitacoes';
          return '<a class="item" href="' + href + '"><span class="avatar">' + esc((r.name || '?')[0]) + '</span><span class="item__main"><b>' + esc(r.name) + '</b><small>' +
            (r.tipo === 'avaliacao' ? 'Avaliação com IA' : 'Solicitação pelo site') + (r.procedure_name ? ' · ' + esc(r.procedure_name) : '') + '</small></span>' +
            '<span class="item__side">' + badge(r.status) + '<span>' + dt(r.created_at) + '</span></span></a>';
        }).join('') : '<p class="empty">Ainda não há solicitações.</p>') + '</div></div></div>' +
        '<div class="panel"><h2>Configuração</h2>' + checks.map(function (k) {
          return '<div class="check-row"><i class="' + (k[0] ? 'ok' : 'no') + '">' + (k[0] ? '✓' : '!') + '</i><span>' + esc(k[1]) +
            (k[0] ? '' : '<br><small class="fine">' + esc(k[2]) + '</small>') + '</span></div>';
        }).join('') + '<p class="fine">Fotos faciais são excluídas automaticamente após ' + s.retention_days + ' dias.</p></div></div>';
      shell('inicio', 'Olá, ' + ME.name.split(' ').slice(0, 2).join(' '), html);
    }).catch(fail);
  }

  // ---------- Solicitações ----------
  var reqTab = 'avaliacoes', reqStatus = '';
  function viewRequests() {
    loading('solicitacoes', 'Solicitações');
    var path = reqTab === 'avaliacoes' ? '/assessments' : '/leads';
    Promise.all([api('GET', path + (reqStatus ? '?status=' + reqStatus : '')), refreshBadges()]).then(function (r) {
      var rows = r[0];
      var statuses = reqTab === 'avaliacoes' ? ['', 'novo', 'avaliacao_solicitada', 'em_contato', 'agendado', 'concluido', 'arquivado'] : ['', 'novo', 'em_contato', 'agendado', 'concluido', 'arquivado'];
      var html = '<div class="chipbar"><button data-tab="avaliacoes" aria-pressed="' + (reqTab === 'avaliacoes') + '">' + I.spark + ' Avaliações com IA</button>' +
        '<button data-tab="leads" aria-pressed="' + (reqTab === 'leads') + '">Agendamentos e dúvidas</button></div>' +
        '<div class="chipbar">' + statuses.map(function (s) { return '<button data-st="' + s + '" aria-pressed="' + (reqStatus === s) + '">' + (s ? LABEL[s] : 'Todas') + '</button>'; }).join('') + '</div>' +
        '<div class="list">' + (rows.length ? rows.map(reqTab === 'avaliacoes' ? assessmentRow : leadRow).join('') : '<p class="empty">Nenhuma solicitação aqui.</p>') + '</div>';
      var v = shell('solicitacoes', 'Solicitações', html);
      v.querySelectorAll('[data-tab]').forEach(function (b) { b.addEventListener('click', function () { reqTab = b.getAttribute('data-tab'); reqStatus = ''; viewRequests(); }); });
      v.querySelectorAll('[data-st]').forEach(function (b) { b.addEventListener('click', function () { reqStatus = b.getAttribute('data-st'); viewRequests(); }); });
      v.querySelectorAll('[data-lead]').forEach(function (b) {
        b.addEventListener('click', function () { openLead(rows.filter(function (x) { return String(x.id) === b.getAttribute('data-lead'); })[0]); });
      });
    }).catch(fail);
  }
  function assessmentRow(a) {
    return '<a class="item" href="#/avaliacoes/' + a.id + '"><span class="avatar">' + esc(a.name[0]) + '</span><span class="item__main"><b>' + esc(a.name) + ', ' + a.age + '</b>' +
      '<small>' + esc(a.procedure_name) + ' · ' + phoneFmt(a.phone) + '</small></span><span class="item__side">' + badge(a.status) + badge(a.sim_status) + '<span>' + dt(a.created_at) + '</span></span></a>';
  }
  function leadRow(l) {
    return '<button class="item" data-lead="' + l.id + '"><span class="avatar">' + esc(l.name[0]) + '</span><span class="item__main"><b>' + esc(l.name) + '</b>' +
      '<small>' + esc(LABEL[l.kind] || l.kind) + (l.procedure_name ? ' · ' + esc(l.procedure_name) : '') + (l.preferred ? ' · ' + esc(l.preferred) : '') + '</small></span>' +
      '<span class="item__side">' + badge(l.status) + '<span>' + dt(l.created_at) + '</span></span></button>';
  }
  function openLead(l) {
    var statusOpts = ['novo', 'em_contato', 'agendado', 'concluido', 'arquivado'].map(function (s) { return [s, LABEL[s]]; });
    var info = '<dl class="kv"><dt>Tipo</dt><dd>' + esc(LABEL[l.kind] || l.kind) + '</dd><dt>Procedimento</dt><dd>' + esc(l.procedure_name || '—') + '</dd>' +
      '<dt>Período</dt><dd>' + esc(l.preferred || '—') + '</dd><dt>WhatsApp</dt><dd>' + (l.phone ? phoneFmt(l.phone) : 'Não informado (a cliente abriu o WhatsApp da clínica)') + '</dd>' +
      (l.message ? '<dt>Mensagem</dt><dd>' + esc(l.message) + '</dd>' : '') + '<dt>Recebida</dt><dd>' + dt(l.created_at) + '</dd></dl>' +
      '<div class="actions">' + (l.phone ? '<a class="btn btn--glass-dark btn--sm" target="_blank" rel="noopener" href="' + esc(waLink(l.phone, 'Olá, ' + l.name.split(' ')[0] + '! Aqui é da equipe da Dra. Jullyana Santana.')) + '">Abrir WhatsApp</a>' : '') +
      '<button class="btn btn--glass-dark btn--sm" data-mkclient>Cadastrar cliente</button><button class="btn btn--glass-dark btn--sm" data-mkappt>Agendar</button>' +
      (can('delete') ? '<button class="btn btn--ghost btn--sm" data-del>Excluir</button>' : '') + '</div><h3 class="eyebrow" style="margin-top:20px">Acompanhamento</h3>';
    modalForm(l.name, [
      { name: 'status', label: 'Status', type: 'select', options: statusOpts, value: l.status },
      { name: 'notes', label: 'Anotações internas', type: 'textarea', value: l.notes },
    ], 'Salvar', function (d) { return api('PUT', '/leads/' + l.id, d).then(function () { toast('Salvo.'); viewRequests(); }); });
    var p = modalRoot.querySelector('.sheet__panel');
    p.querySelector('h2').insertAdjacentHTML('afterend', info);
    p.querySelector('[data-mkclient]').addEventListener('click', function () {
      api('POST', '/leads/' + l.id + '/client', {}).then(function (c) { toast('Cliente cadastrada.'); location.hash = '#/clientes/' + c.id; }).catch(fail);
    });
    p.querySelector('[data-mkappt]').addEventListener('click', function () { apptForm({ client_name: l.name, phone: l.phone, procedure_id: l.procedure_id }); });
    var del = p.querySelector('[data-del]');
    if (del) del.addEventListener('click', function () {
      confirmBox('Excluir esta solicitação?', 'Excluir').then(function (ok) { if (ok) api('DELETE', '/leads/' + l.id).then(function () { toast('Excluída.'); viewRequests(); }).catch(fail); });
    });
  }

  // ---------- Avaliação (detalhe) ----------
  function viewAssessment(id) {
    if (!id) { location.hash = '#/solicitacoes'; return; }
    loading('solicitacoes', 'Avaliação');
    api('GET', '/assessments/' + id).then(function (a) {
      var KIND = { frontal: 'Frontal', direita: 'Lateral direita', esquerda: 'Lateral esquerda', simulacao: 'Simulação' };
      var photos = a.consent_share_clinic
        ? (a.files.length ? '<div class="photos">' + a.files.map(function (f) {
          return '<figure><a href="/api/admin/assessments/' + a.id + '/files/' + f.id + '" target="_blank" rel="noopener"><img src="/api/admin/assessments/' + a.id + '/files/' + f.id + '" alt="' + esc(KIND[f.kind]) + '" loading="lazy"></a>' +
            '<figcaption>' + esc(KIND[f.kind]) + (f.kind === 'simulacao' ? ' · ' + esc(f.intensity || '') + ' · ' + esc(KIND[f.source_kind] || '') : '') + '</figcaption></figure>';
        }).join('') + '</div>' : '<p class="empty">' + (a.files_purged_at ? 'As fotografias foram excluídas em ' + dt(a.files_purged_at) + ' (política de retenção).' : 'Sem fotografias.') + '</p>')
        : '<p class="fine-warn">A cliente não autorizou o compartilhamento das fotografias com a equipe. Os dados de contato continuam disponíveis.</p>';
      var statusOpts = ['novo', 'avaliacao_solicitada', 'em_contato', 'agendado', 'concluido', 'arquivado'].map(function (s) { return [s, LABEL[s]]; });
      var first = a.name.split(' ')[0];
      var html = '<p><a class="fine" href="#/solicitacoes">← Solicitações</a></p><div class="grid2"><div>' +
        '<div class="panel"><h2>Fotografias e simulação</h2>' + photos + '</div>' +
        '<div class="panel"><h2>Mensagens</h2>' + (a.messages.length ? a.messages.slice().reverse().map(msgHtml).join('') : '<p class="empty">Nenhuma mensagem registrada.</p>') + '</div></div>' +
        '<div><div class="panel"><h2>' + esc(a.name) + '</h2><dl class="kv">' +
        '<dt>Idade</dt><dd>' + a.age + ' anos</dd><dt>WhatsApp</dt><dd>' + phoneFmt(a.phone) + '</dd><dt>Procedimento</dt><dd>' + esc(a.procedure_name) + '</dd>' +
        '<dt>Região</dt><dd>' + esc(a.region || '—') + '</dd><dt>Simulação</dt><dd>' + badge(a.sim_status) + ' ' + (a.sim_error ? '<small class="fine">' + esc(a.sim_error) + '</small>' : '') + ' (' + a.sim_count + ')</dd>' +
        '<dt>Pediu avaliação</dt><dd>' + (a.evaluation_requested_at ? dt(a.evaluation_requested_at) : 'Não') + '</dd><dt>Recebida</dt><dd>' + dt(a.created_at) + '</dd>' +
        '<dt>Consentimentos</dt><dd>Uso das fotos ✓ · Compartilhar com equipe ' + (a.consent_share_clinic ? '✓' : '✗') + ' · WhatsApp ' + (a.consent_whatsapp ? '✓' : '✗') +
        '<br><small class="fine">' + dt(a.consent_at) + ' · versão ' + esc(a.consent_version) + '</small></dd></dl>' +
        '<div class="actions"><a class="btn btn--gold btn--sm" target="_blank" rel="noopener" href="' + esc(waLink(a.phone, 'Olá, ' + first + '! Aqui é da equipe da Dra. Jullyana Santana. Vimos sua simulação de ' + a.procedure_name + '.')) + '">Abrir WhatsApp</a>' +
        '<button class="btn btn--glass-dark btn--sm" data-send>Enviar pela API</button><button class="btn btn--glass-dark btn--sm" data-appt>Agendar</button>' +
        (a.client_id ? '<a class="btn btn--glass-dark btn--sm" href="#/clientes/' + a.client_id + '">Ficha da cliente</a>' : '') + '</div></div>' +
        '<div class="panel"><h2>Acompanhamento</h2>' + formHtml([
          { name: 'status', label: 'Status', type: 'select', options: statusOpts, value: a.status },
          { name: 'notes', label: 'Anotações internas', type: 'textarea', value: a.notes },
        ], 'Salvar acompanhamento') + '</div>' +
        (can('delete') ? '<div class="panel"><h2>Dados pessoais</h2><p class="fine">As fotos são excluídas automaticamente após ' + a.retention_days + ' dias.</p><div class="actions">' +
          (a.files.length ? '<button class="btn btn--ghost btn--sm" data-delfiles>Excluir fotos agora</button>' : '') +
          '<button class="btn btn--ghost btn--sm" data-delall>Excluir avaliação</button></div></div>' : '') + '</div></div>';
      var v = shell('solicitacoes', 'Avaliação com IA', html);
      var f = v.querySelector('form');
      f.addEventListener('submit', function (ev) {
        ev.preventDefault();
        api('PUT', '/assessments/' + a.id, readForm(f)).then(function () { toast('Acompanhamento salvo.'); refreshBadges(); }).catch(function (e) { f.querySelector('[data-err]').textContent = e.message; });
      });
      v.querySelector('[data-send]').addEventListener('click', function () { composer(a.phone, first); });
      v.querySelector('[data-appt]').addEventListener('click', function () { apptForm({ client_id: a.client_id, client_name: a.name, phone: a.phone, procedure_id: a.procedure_id }); });
      var df = v.querySelector('[data-delfiles]');
      if (df) df.addEventListener('click', function () {
        confirmBox('Excluir definitivamente as fotos e simulações desta cliente?', 'Excluir fotos').then(function (ok) { if (ok) api('POST', '/assessments/' + a.id + '/files/delete', {}).then(function () { toast('Fotos excluídas.'); viewAssessment(a.id); }).catch(fail); });
      });
      var da = v.querySelector('[data-delall]');
      if (da) da.addEventListener('click', function () {
        confirmBox('Excluir esta avaliação, com fotos e simulações?', 'Excluir').then(function (ok) { if (ok) api('DELETE', '/assessments/' + a.id).then(function () { toast('Avaliação excluída.'); location.hash = '#/solicitacoes'; }).catch(fail); });
      });
    }).catch(function (e) { fail(e); location.hash = '#/solicitacoes'; });
  }
  function msgHtml(m) {
    return '<div class="msg ' + (m.direction === 'out' ? 'msg--out' : '') + '">' + esc(m.body) + '<small>' + dt(m.created_at) + ' · ' + esc(LABEL[m.status] || m.status) + (m.error ? ' · ' + esc(m.error) : '') + '</small></div>';
  }

  // ---------- WhatsApp: compositor ----------
  function composer(phone, firstName) {
    modalForm('Mensagem pelo WhatsApp', [
      { name: 'phone', label: 'WhatsApp', value: phoneFmt(phone), required: true, inputmode: 'tel' },
      { name: 'first_name', label: 'Primeiro nome (para o modelo)', value: firstName || '' },
      { name: 'mode', label: 'Tipo de envio', type: 'select', value: 'text', options: [['text', 'Texto livre (cliente falou nas últimas 24h)'], ['template', 'Modelo aprovado (qualquer momento)']] },
      { name: 'text', label: 'Mensagem', type: 'textarea', required: true },
    ], 'Enviar', function (d, form) {
      return api('POST', '/whatsapp/send', d).then(function () { toast('Mensagem enviada.'); }).catch(function (e) {
        var link = e.body && e.body.wa_link;
        var err = form.querySelector('[data-err]');
        err.innerHTML = esc(e.message) + (link ? ' <a href="' + esc(link) + '" target="_blank" rel="noopener">Enviar manualmente pelo WhatsApp ↗</a>' : '');
        if (e.body && e.body.needs_template) form.mode.value = 'template';
        return true; // mantém aberto
      });
    }, '<p class="fine">Pelas regras do WhatsApp, mensagens iniciadas pela clínica após 24h sem resposta da cliente precisam usar um modelo aprovado pela Meta.</p>');
  }

  // ---------- Agenda ----------
  var agendaPast = false;
  function viewAgenda() {
    loading('agenda', 'Agenda');
    var now = Date.now();
    var q = agendaPast ? '?from=' + new Date(now - 90 * 864e5).toISOString() + '&to=' + new Date(now).toISOString()
      : '?from=' + new Date(now - 864e5 / 2).toISOString() + '&to=' + new Date(now + 120 * 864e5).toISOString();
    Promise.all([api('GET', '/appointments' + q), loadProcs()]).then(function (r) {
      var rows = r[0];
      if (agendaPast) rows.reverse();
      var groups = {};
      rows.forEach(function (a) { var k = day(a.starts_at); (groups[k] = groups[k] || []).push(a); });
      var html = '<div class="chipbar"><button data-p="0" aria-pressed="' + !agendaPast + '">Próximos</button><button data-p="1" aria-pressed="' + agendaPast + '">Anteriores</button></div>' +
        (rows.length ? Object.keys(groups).map(function (k) {
          return '<p class="day">' + esc(k) + '</p><div class="list">' + groups[k].map(function (a) {
            return '<button class="item" data-a="' + a.id + '"><span class="time">' + hm(a.starts_at) + '</span><span class="item__main"><b>' + esc(a.client_name) + '</b><small>' +
              esc(a.procedure_name || 'Atendimento') + ' · ' + a.duration_min + ' min' + (a.phone ? ' · ' + phoneFmt(a.phone) : '') + '</small></span>' + badge(a.status) + '</button>';
          }).join('') + '</div>';
        }).join('') : '<p class="empty">Nenhum agendamento ' + (agendaPast ? 'nos últimos 90 dias' : 'futuro') + '.</p>');
      var v = shell('agenda', 'Agenda', html, '<button class="btn btn--dark btn--sm" data-new>+ Novo</button>');
      root.querySelector('[data-new]').addEventListener('click', function () { apptForm({}); });
      v.querySelectorAll('[data-p]').forEach(function (b) { b.addEventListener('click', function () { agendaPast = b.getAttribute('data-p') === '1'; viewAgenda(); }); });
      v.querySelectorAll('[data-a]').forEach(function (b) {
        b.addEventListener('click', function () { apptForm(rows.filter(function (x) { return String(x.id) === b.getAttribute('data-a'); })[0]); });
      });
    }).catch(fail);
  }
  function loadProcs() { return api('GET', '/procedures').then(function (p) { PROCS = p; return p; }); }
  function apptForm(a) {
    loadProcs().then(function () {
      var editing = !!a.id;
      var start = a.starts_at ? localInput(a.starts_at) : localInput(new Date(Math.ceil(Date.now() / 36e5) * 36e5 + 864e5));
      var fields = [
        { name: 'client_name', label: 'Cliente', value: a.client_name || '', required: true },
        { name: 'phone', label: 'WhatsApp', value: phoneFmt(a.phone), inputmode: 'tel' },
        { name: 'procedure_id', label: 'Procedimento', type: 'select', value: a.procedure_id || '', options: [['', 'Avaliação / outro']].concat(PROCS.map(function (p) { return [p.id, p.name]; })) },
        [{ name: 'starts_at', label: 'Data e horário', type: 'datetime-local', value: start, required: true },
          { name: 'duration_min', label: 'Duração (min)', type: 'number', value: a.duration_min || 60, inputmode: 'numeric' }],
        { name: 'status', label: 'Status', type: 'select', value: a.status || 'agendado', options: ['agendado', 'confirmado', 'realizado', 'cancelado', 'faltou'].map(function (s) { return [s, LABEL[s]]; }) },
        { name: 'notes', label: 'Observações', type: 'textarea', value: a.notes || '', rows: 3 },
      ];
      var extra = editing ? '<div class="actions">' + (a.phone ? '<a class="btn btn--glass-dark btn--sm" target="_blank" rel="noopener" href="' + esc(waLink(a.phone, 'Olá, ' + a.client_name.split(' ')[0] + '! Confirmando seu horário com a Dra. Jullyana Santana em ' + new Date(a.starts_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) + '.')) + '">Confirmar pelo WhatsApp</a>' : '') +
        '<button type="button" class="btn btn--ghost btn--sm" data-del>Excluir agendamento</button></div>' : '';
      function save(d, force) {
        d.starts_at = new Date(d.starts_at).toISOString();
        if (a.client_id) d.client_id = a.client_id;
        if (force) d.force = true;
        return api(editing ? 'PUT' : 'POST', '/appointments' + (editing ? '/' + a.id : ''), d);
      }
      modalForm(editing ? 'Editar agendamento' : 'Novo agendamento', fields, 'Salvar', function (d) {
        if (!d.starts_at) throw new Error('Informe data e horário.');
        return save(d).catch(function (e) {
          if (e.body && e.body.conflict) {
            return confirmBox(e.message + ' Deseja marcar mesmo assim?', 'Marcar mesmo assim').then(function (ok) {
              if (!ok) return true;
              return save(d, true).then(function () { toast('Agendamento salvo.'); if (location.hash.indexOf('agenda') >= 0) viewAgenda(); });
            });
          }
          throw e;
        }).then(function (keep) { if (keep !== true) { toast('Agendamento salvo.'); if (location.hash.indexOf('agenda') >= 0 || location.hash === '') viewAgenda(); } return keep; });
      }, extra);
      var del = modalRoot.querySelector('[data-del]');
      if (del) del.addEventListener('click', function () {
        confirmBox('Excluir este agendamento?', 'Excluir').then(function (ok) { if (ok) api('DELETE', '/appointments/' + a.id).then(function () { toast('Excluído.'); viewAgenda(); }).catch(fail); });
      });
    }).catch(fail);
  }

  // ---------- Clientes ----------
  var clientQ = '';
  function viewClients(id) {
    if (id) return viewClient(id);
    loading('clientes', 'Clientes');
    api('GET', '/clients?q=' + encodeURIComponent(clientQ)).then(function (rows) {
      var html = '<div class="search"><input type="search" placeholder="Buscar por nome ou telefone" value="' + esc(clientQ) + '" data-q></div><div class="list">' +
        (rows.length ? rows.map(function (c) {
          return '<a class="item" href="#/clientes/' + c.id + '"><span class="avatar">' + esc(c.name[0]) + '</span><span class="item__main"><b>' + esc(c.name) + '</b><small>' +
            (c.phone ? phoneFmt(c.phone) : 'Sem telefone') + ' · ' + c.agendamentos + ' agend. · ' + c.avaliacoes + ' aval.</small></span></a>';
        }).join('') : '<p class="empty">Nenhuma cliente encontrada.</p>') + '</div>';
      var v = shell('clientes', 'Clientes', html, '<button class="btn btn--dark btn--sm" data-new>+ Nova</button>');
      root.querySelector('[data-new]').addEventListener('click', function () { clientForm({}); });
      var inp = v.querySelector('[data-q]'), t;
      inp.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { clientQ = inp.value; viewClients(); setTimeout(function () { var i = root.querySelector('[data-q]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 60); }, 350); });
    }).catch(fail);
  }
  function clientFields(c) {
    return [
      { name: 'name', label: 'Nome', value: c.name || '', required: true },
      [{ name: 'phone', label: 'WhatsApp', value: phoneFmt(c.phone), inputmode: 'tel' }, { name: 'birth_date', label: 'Nascimento', type: 'date', value: c.birth_date ? String(c.birth_date).slice(0, 10) : '' }],
      { name: 'email', label: 'E-mail', type: 'email', value: c.email || '' },
      { name: 'notes', label: 'Observações', type: 'textarea', value: c.notes || '' },
      { name: 'whatsapp_opt_in', label: 'Autorizou receber mensagens pelo WhatsApp', type: 'checkbox', value: c.whatsapp_opt_in },
    ];
  }
  function clientForm(c) {
    modalForm(c.id ? 'Editar cliente' : 'Nova cliente', clientFields(c), 'Salvar', function (d) {
      return api(c.id ? 'PUT' : 'POST', '/clients' + (c.id ? '/' + c.id : ''), d).then(function (r) { toast('Cliente salva.'); location.hash = '#/clientes/' + r.id; if (c.id) viewClient(c.id); });
    });
  }
  function viewClient(id) {
    loading('clientes', 'Cliente');
    api('GET', '/clients/' + id).then(function (c) {
      var html = '<p><a class="fine" href="#/clientes">← Clientes</a></p><div class="grid2"><div>' +
        '<div class="panel"><h2>Agendamentos</h2><div class="list">' + (c.appointments.length ? c.appointments.map(function (a) {
          return '<div class="item"><span class="item__main"><b>' + new Date(a.starts_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) + '</b><small>' + esc(a.procedure_name || 'Atendimento') + '</small></span>' + badge(a.status) + '</div>';
        }).join('') : '<p class="empty">Sem agendamentos.</p>') + '</div></div>' +
        '<div class="panel"><h2>Avaliações com IA</h2><div class="list">' + (c.assessments.length ? c.assessments.map(function (a) {
          return '<a class="item" href="#/avaliacoes/' + a.id + '"><span class="item__main"><b>' + esc(a.procedure_name) + '</b><small>' + dt(a.created_at) + '</small></span>' + badge(a.status) + '</a>';
        }).join('') : '<p class="empty">Sem avaliações.</p>') + '</div></div>' +
        (c.leads.length ? '<div class="panel"><h2>Solicitações pelo site</h2><div class="list">' + c.leads.map(function (l) {
          return '<div class="item"><span class="item__main"><b>' + esc(LABEL[l.kind] || l.kind) + (l.procedure_name ? ' · ' + esc(l.procedure_name) : '') + '</b><small>' + dt(l.created_at) + '</small></span>' + badge(l.status) + '</div>';
        }).join('') + '</div></div>' : '') + '</div>' +
        '<div><div class="panel"><h2>' + esc(c.name) + '</h2><dl class="kv"><dt>WhatsApp</dt><dd>' + (c.phone ? phoneFmt(c.phone) : '—') + '</dd><dt>E-mail</dt><dd>' + esc(c.email || '—') + '</dd>' +
        '<dt>Nascimento</dt><dd>' + (c.birth_date ? new Date(String(c.birth_date).slice(0, 10) + 'T12:00').toLocaleDateString('pt-BR') : '—') + '</dd><dt>Opt-in WhatsApp</dt><dd>' + (c.whatsapp_opt_in ? 'Sim' : 'Não') + '</dd>' +
        '<dt>Desde</dt><dd>' + dt(c.created_at) + '</dd>' + (c.notes ? '<dt>Notas</dt><dd>' + esc(c.notes) + '</dd>' : '') + '</dl>' +
        '<div class="actions"><button class="btn btn--dark btn--sm" data-edit>Editar</button><button class="btn btn--glass-dark btn--sm" data-appt>Agendar</button>' +
        (c.phone ? '<a class="btn btn--glass-dark btn--sm" target="_blank" rel="noopener" href="' + esc(waLink(c.phone)) + '">Abrir WhatsApp</a><button class="btn btn--glass-dark btn--sm" data-send>Enviar pela API</button>' : '') +
        (can('delete') ? '<button class="btn btn--ghost btn--sm" data-del>Excluir</button>' : '') + '</div></div></div></div>';
      var v = shell('clientes', 'Ficha da cliente', html);
      v.querySelector('[data-edit]').addEventListener('click', function () { clientForm(c); });
      v.querySelector('[data-appt]').addEventListener('click', function () { apptForm({ client_id: c.id, client_name: c.name, phone: c.phone }); });
      var s = v.querySelector('[data-send]');
      if (s) s.addEventListener('click', function () { composer(c.phone, c.name.split(' ')[0]); });
      var d = v.querySelector('[data-del]');
      if (d) d.addEventListener('click', function () {
        confirmBox('Excluir a ficha de ' + c.name + '? Agendamentos permanecem, sem vínculo.', 'Excluir').then(function (ok) { if (ok) api('DELETE', '/clients/' + c.id).then(function () { toast('Cliente excluída.'); location.hash = '#/clientes'; }).catch(fail); });
      });
    }).catch(function (e) { fail(e); location.hash = '#/clientes'; });
  }

  // ---------- Procedimentos ----------
  var REGION_OPTS = [['nariz', 'Nariz'], ['labios', 'Lábios'], ['mandibula', 'Mandíbula'], ['perfil', 'Perfil'], ['testa', 'Testa e olhar'], ['olhos', 'Olhos'], ['rosto', 'Rosto (geral)']];
  function viewProcedures() {
    loading('procedimentos', 'Procedimentos');
    loadProcs().then(function (rows) {
      var html = '<div class="list">' + rows.map(function (p) {
        return '<button class="item proc-row" data-p="' + p.id + '">' + (p.image_id ? '<img src="/media/' + p.image_id + '.webp?s=thumb" alt="">' : '<span class="avatar">' + esc(p.name[0]) + '</span>') +
          '<span class="item__main"><b>' + esc(p.name) + '</b><small>' + esc(p.tagline) + '</small></span><span class="item__side"><b>' + brl(p.price_cents) + '</b>' + (p.active ? '' : badge('off').replace('off', 'off').replace('>off<', '>Oculto<')) + '</span></button>';
      }).join('') + '</div>';
      var v = shell('procedimentos', 'Procedimentos', html, can('content') ? '<button class="btn btn--dark btn--sm" data-new>+ Novo</button>' : '');
      var nb = root.querySelector('[data-new]');
      if (nb) nb.addEventListener('click', function () { procForm({ active: true, region: 'rosto', sim_angle: 'frontal', details: [] }); });
      v.querySelectorAll('[data-p]').forEach(function (b) { b.addEventListener('click', function () { procForm(rows.filter(function (x) { return String(x.id) === b.getAttribute('data-p'); })[0]); }); });
    }).catch(fail);
  }
  function procForm(p) {
    if (!can('content')) { toast('Seu nível de acesso permite apenas visualizar procedimentos.'); return; }
    var editing = !!p.id;
    var img = editing ? '<div class="img-field">' + (p.image_id ? '<img src="/media/' + p.image_id + '.webp?s=thumb" alt="">' : '<span class="avatar">—</span>') +
      '<label class="btn btn--glass-dark btn--sm">Trocar fotografia<input type="file" accept="image/*" hidden data-img></label></div>' : '<p class="fine">Você poderá enviar a fotografia depois de salvar.</p>';
    var fields = [
      { name: 'name', label: 'Nome', value: p.name || '', required: true },
      [{ name: 'price', label: 'Preço (R$)', value: p.price_cents != null ? (p.price_cents / 100).toFixed(2).replace('.', ',') : '', inputmode: 'decimal', placeholder: '850,00' },
        { name: 'sort', label: 'Ordem', type: 'number', value: p.sort || 0 }],
      { name: 'tagline', label: 'Frase curta', value: p.tagline || '' },
      { name: 'description', label: 'Descrição', type: 'textarea', value: p.description || '' },
      { name: 'details', label: 'Informações relevantes (uma por linha)', type: 'textarea', value: (p.details || []).join('\n'), rows: 4 },
      [{ name: 'region', label: 'Região (avaliação)', type: 'select', value: p.region, options: REGION_OPTS },
        { name: 'sim_angle', label: 'Foto para simular', type: 'select', value: p.sim_angle, options: [['frontal', 'Frontal'], ['lateral', 'Lateral']] }],
      { name: 'sim_prompt', label: 'Instrução para a IA (avançado, em inglês)', type: 'textarea', value: p.sim_prompt || '', rows: 3, hint: 'Descreva só a mudança do procedimento. As regras de preservar a identidade já são aplicadas automaticamente.' },
      { name: 'active', label: 'Exibir no site', type: 'checkbox', value: p.active },
    ];
    var extra = editing && can('delete') ? '<button type="button" class="btn btn--ghost btn--sm" data-del>Excluir procedimento</button>' : '';
    modalForm(editing ? p.name : 'Novo procedimento', fields, 'Salvar', function (d) {
      return api(editing ? 'PUT' : 'POST', '/procedures' + (editing ? '/' + p.id : ''), d).then(function (r) {
        toast('Procedimento salvo.'); viewProcedures();
        if (!editing) setTimeout(function () { procForm(r); }, 150);
      });
    }, extra);
    var panel = modalRoot.querySelector('.sheet__panel');
    panel.querySelector('h2').insertAdjacentHTML('afterend', img);
    var fi = panel.querySelector('[data-img]');
    if (fi) fi.addEventListener('change', function () {
      if (!fi.files[0]) return;
      var fd = new FormData(); fd.append('image', fi.files[0]);
      toast('Enviando fotografia…');
      api('POST', '/procedures/' + p.id + '/image', fd).then(function (r) { toast('Fotografia atualizada.'); closeModal(); viewProcedures(); setTimeout(function () { procForm(r); }, 200); }).catch(fail);
    });
    var del = panel.querySelector('[data-del]');
    if (del) del.addEventListener('click', function () {
      confirmBox('Excluir ' + p.name + '? Se quiser apenas esconder do site, desmarque "Exibir no site".', 'Excluir').then(function (ok) {
        if (ok) api('DELETE', '/procedures/' + p.id).then(function () { toast('Excluído.'); viewProcedures(); }).catch(fail);
      });
    });
  }

  // ---------- Galeria ----------
  function viewGallery() {
    loading('galeria', 'Galeria');
    api('GET', '/gallery').then(function (rows) {
      var html = (can('content') ? '<div class="panel"><div class="row2"><label class="field"><span>Categoria das novas fotos</span><select data-cat><option value="clinica">Clínica</option><option value="profissional">Profissional</option><option value="resultados">Resultados</option></select></label>' +
        '<label class="btn btn--dark" style="align-self:end">+ Adicionar fotos<input type="file" accept="image/*" multiple hidden data-up></label></div>' +
        '<p class="fine">Resultados de pacientes só devem ser publicados com autorização por escrito e respeitando as normas do seu conselho profissional.</p></div>' : '') +
        '<div class="gal">' + rows.map(function (g) {
          return '<div class="gal__item ' + (g.active ? '' : 'is-off') + '"><img src="/media/' + g.image_id + '.webp?s=thumb" alt="' + esc(g.caption) + '" loading="lazy">' +
            '<div><span>' + esc(g.caption || LABEL[g.category]) + '<br><small class="fine">' + esc(LABEL[g.category]) + (g.active ? '' : ' · oculta') + '</small></span>' +
            (can('content') ? '<button class="btn btn--ghost btn--sm" data-g="' + g.id + '">Editar</button>' : '') + '</div></div>';
        }).join('') + '</div>' + (rows.length ? '' : '<p class="empty">Nenhuma foto na galeria.</p>');
      var v = shell('galeria', 'Galeria', html);
      var up = v.querySelector('[data-up]');
      if (up) up.addEventListener('change', function () {
        var files = Array.prototype.slice.call(up.files);
        var cat = v.querySelector('[data-cat]').value;
        var i = 0;
        (function next() {
          if (i >= files.length) { toast(files.length + ' foto(s) adicionada(s).'); viewGallery(); return; }
          toast('Enviando ' + (i + 1) + ' de ' + files.length + '…');
          var fd = new FormData(); fd.append('image', files[i]); fd.append('category', cat); fd.append('caption', '');
          api('POST', '/gallery', fd).then(function () { i++; next(); }).catch(function (e) { fail(e); viewGallery(); });
        })();
      });
      v.querySelectorAll('[data-g]').forEach(function (b) {
        b.addEventListener('click', function () {
          var g = rows.filter(function (x) { return String(x.id) === b.getAttribute('data-g'); })[0];
          modalForm('Editar foto', [
            { name: 'caption', label: 'Legenda', value: g.caption },
            [{ name: 'category', label: 'Categoria', type: 'select', value: g.category, options: [['clinica', 'Clínica'], ['profissional', 'Profissional'], ['resultados', 'Resultados']] },
              { name: 'sort', label: 'Ordem', type: 'number', value: g.sort }],
            { name: 'active', label: 'Exibir no site', type: 'checkbox', value: g.active },
          ], 'Salvar', function (d) { return api('PUT', '/gallery/' + g.id, d).then(function () { toast('Foto atualizada.'); viewGallery(); }); },
          '<button type="button" class="btn btn--ghost btn--sm" data-del>Excluir foto</button>');
          modalRoot.querySelector('h2').insertAdjacentHTML('afterend', '<img src="/media/' + g.image_id + '.webp?s=thumb" alt="" style="width:120px;border-radius:14px;margin-bottom:12px">');
          modalRoot.querySelector('[data-del]').addEventListener('click', function () {
            confirmBox('Excluir esta foto da galeria?', 'Excluir').then(function (ok) { if (ok) api('DELETE', '/gallery/' + g.id).then(function () { toast('Foto excluída.'); viewGallery(); }).catch(fail); });
          });
        });
      });
    }).catch(fail);
  }

  // ---------- WhatsApp ----------
  function viewWhatsApp() {
    loading('whatsapp', 'WhatsApp');
    api('GET', '/dashboard').then(function (d) {
      var s = d.setup;
      var html = '<div class="grid2"><div class="panel"><h2>Histórico por número</h2><div class="search"><input type="tel" inputmode="tel" placeholder="Digite o WhatsApp da cliente" data-ph></div><div data-msgs><p class="empty">Busque um número para ver as mensagens.</p></div></div>' +
        '<div class="panel"><h2>Integração</h2>' +
        '<div class="check-row"><i class="' + (s.whatsapp_api ? 'ok' : 'no') + '">' + (s.whatsapp_api ? '✓' : '!') + '</i><span>Cloud API ' + (s.whatsapp_api ? 'conectada' : 'não configurada') + '</span></div>' +
        '<div class="check-row"><i class="' + (s.clinic_notify ? 'ok' : 'no') + '">' + (s.clinic_notify ? '✓' : '!') + '</i><span>Notificação de novas solicitações</span></div>' +
        '<div class="check-row"><i class="' + (s.webhook_secret ? 'ok' : 'no') + '">' + (s.webhook_secret ? '✓' : '!') + '</i><span>Webhook (status e respostas)</span></div>' +
        '<p class="fine">Sem a API configurada, o painel oferece o envio manual pelo app do WhatsApp.</p>' +
        '<button class="btn btn--dark btn--block" data-new>Nova mensagem</button></div></div>';
      var v = shell('whatsapp', 'WhatsApp', html);
      v.querySelector('[data-new]').addEventListener('click', function () { composer('', ''); });
      var inp = v.querySelector('[data-ph]'), t;
      inp.addEventListener('input', function () {
        clearTimeout(t);
        t = setTimeout(function () {
          var digits = inp.value.replace(/\D/g, '');
          if (digits.length < 10) return;
          api('GET', '/whatsapp/messages?phone=' + digits).then(function (m) {
            v.querySelector('[data-msgs]').innerHTML = m.length ? m.slice().reverse().map(msgHtml).join('') : '<p class="empty">Nenhuma mensagem com este número.</p>';
          }).catch(fail);
        }, 400);
      });
    }).catch(fail);
  }

  // ---------- Configurações ----------
  function viewSettings() {
    loading('configuracoes', 'Configurações');
    api('GET', '/settings').then(function (s) {
      var edit = can('content');
      function imgBox(key, label) {
        return '<div class="img-field" style="margin-bottom:12px">' + (s[key] ? '<img src="/media/' + s[key] + '.webp?s=thumb" alt="">' : '<span class="avatar">—</span>') +
          '<span style="flex:1"><b style="font-weight:500">' + label + '</b><br>' + (edit ? '<label class="btn btn--glass-dark btn--sm" style="margin-top:6px">Trocar<input type="file" accept="image/*" hidden data-simg="' + key + '"></label>' +
          (s[key] ? ' <button class="btn btn--ghost btn--sm" data-rimg="' + key + '">Remover</button>' : '') : '') + '</span></div>';
      }
      var html = '<div class="grid2"><div class="panel"><h2>Textos e contato</h2>' + formHtml([
        { name: 'whatsapp_number', label: 'WhatsApp da clínica (botões do site)', value: phoneFmt(s.whatsapp_number), inputmode: 'tel', placeholder: '(31) 99999-9999' },
        { name: 'whatsapp_default_message', label: 'Mensagem automática padrão', type: 'textarea', value: s.whatsapp_default_message, rows: 2 },
        { name: 'whatsapp_procedure_message', label: 'Mensagem automática por procedimento', type: 'textarea', value: s.whatsapp_procedure_message, rows: 3, hint: 'Use {procedimento} para inserir o nome do procedimento escolhido.' },
        [{ name: 'instagram', label: 'Instagram', value: s.instagram }, { name: 'hours', label: 'Horário de atendimento', value: s.hours }],
        { name: 'address', label: 'Endereço', value: s.address },
        { name: 'hero_title', label: 'Título da página inicial', value: s.hero_title },
        { name: 'hero_subtitle', label: 'Subtítulo da página inicial', type: 'textarea', value: s.hero_subtitle, rows: 2 },
        { name: 'about_title', label: 'Título da seção Sobre', value: s.about_title },
        { name: 'about_text', label: 'Apresentação e história (Sobre)', type: 'textarea', value: s.about_text, rows: 7, hint: 'Separe parágrafos com uma linha em branco. Use apenas informações verdadeiras sobre formação e registros.' },
        { name: 'seo_description', label: 'Descrição para o Google (SEO)', type: 'textarea', value: s.seo_description, rows: 3 },
        { name: 'show_prices', label: 'Exibir preços no site', type: 'checkbox', value: s.show_prices },
      ], 'Salvar configurações') + '</div><div>' +
        '<div class="panel"><h2>Fotografias principais</h2>' + imgBox('hero_image_id', 'Destaque da página inicial') + imgBox('about_image_id', 'Seção Sobre') +
        imgBox('about_image2_id', 'Detalhe circular (Sobre)') + imgBox('logo_image_id', 'Logotipo (opcional)') + '</div>' +
        '<div class="panel"><h2>Minha senha</h2>' + formHtml([
          { name: 'current', label: 'Senha atual', type: 'password', required: true },
          { name: 'password', label: 'Nova senha (mín. 10 caracteres)', type: 'password', required: true },
        ], 'Alterar senha').replace('<form class="form"', '<form class="form" data-pw') + '</div></div></div>';
      var v = shell('configuracoes', 'Configurações', html);
      var forms = v.querySelectorAll('form');
      var f = forms[0];
      if (!edit) Array.prototype.forEach.call(f.elements, function (el) { el.disabled = true; });
      f.addEventListener('submit', function (ev) {
        ev.preventDefault();
        api('PUT', '/settings', readForm(f)).then(function () { toast('Configurações salvas.'); }).catch(function (e) { f.querySelector('[data-err]').textContent = e.message; });
      });
      var pw = v.querySelector('[data-pw]');
      pw.addEventListener('submit', function (ev) {
        ev.preventDefault();
        api('POST', '/me/password', readForm(pw)).then(function () { toast('Senha alterada.'); pw.reset(); }).catch(function (e) { pw.querySelector('[data-err]').textContent = e.message; });
      });
      v.querySelectorAll('[data-simg]').forEach(function (inp) {
        inp.addEventListener('change', function () {
          if (!inp.files[0]) return;
          var fd = new FormData(); fd.append('image', inp.files[0]);
          toast('Enviando…');
          api('POST', '/settings/image/' + inp.getAttribute('data-simg'), fd).then(function () { toast('Imagem atualizada.'); viewSettings(); }).catch(fail);
        });
      });
      v.querySelectorAll('[data-rimg]').forEach(function (b) {
        b.addEventListener('click', function () {
          var fd = new FormData(); fd.append('remove', 'true');
          api('POST', '/settings/image/' + b.getAttribute('data-rimg'), fd).then(function () { toast('Imagem removida.'); viewSettings(); }).catch(fail);
        });
      });
    }).catch(fail);
  }

  // ---------- Equipe ----------
  function viewTeam() {
    if (!can('users')) { location.hash = '#/inicio'; return; }
    loading('equipe', 'Equipe');
    api('GET', '/users').then(function (rows) {
      var roleOpts = Object.keys(ROLES).map(function (k) { return [k, ROLES[k]]; });
      var html = '<div class="panel"><p class="fine" style="margin-top:0"><b>Proprietária:</b> acesso total · <b>Gerente:</b> conteúdo, preços e atendimento · <b>Atendente:</b> solicitações, agenda, clientes e WhatsApp.</p></div><div class="list">' + rows.map(function (u) {
        return '<button class="item" data-u="' + u.id + '"><span class="avatar">' + esc(u.name[0]) + '</span><span class="item__main"><b>' + esc(u.name) + '</b><small>' + esc(u.email) + ' · último acesso ' + dt(u.last_login_at) + '</small></span>' +
          '<span class="item__side">' + esc(ROLES[u.role] || u.role) + (u.active ? '' : '<span class="badge badge--off">Inativo</span>') + '</span></button>';
      }).join('') + '</div>';
      var v = shell('equipe', 'Equipe', html, '<button class="btn btn--dark btn--sm" data-new>+ Acesso</button>');
      root.querySelector('[data-new]').addEventListener('click', function () {
        modalForm('Novo acesso', [
          { name: 'name', label: 'Nome', required: true }, { name: 'email', label: 'E-mail', type: 'email', required: true },
          { name: 'password', label: 'Senha inicial (mín. 10 caracteres)', type: 'password', required: true },
          { name: 'role', label: 'Nível de acesso', type: 'select', value: 'atendente', options: roleOpts },
        ], 'Criar acesso', function (d) { return api('POST', '/users', d).then(function () { toast('Acesso criado.'); viewTeam(); }); });
      });
      v.querySelectorAll('[data-u]').forEach(function (b) {
        b.addEventListener('click', function () {
          var u = rows.filter(function (x) { return String(x.id) === b.getAttribute('data-u'); })[0];
          modalForm(u.name, [
            { name: 'name', label: 'Nome', value: u.name, required: true },
            { name: 'role', label: 'Nível de acesso', type: 'select', value: u.role, options: roleOpts },
            { name: 'password', label: 'Nova senha (deixe em branco para manter)', type: 'password' },
            { name: 'active', label: 'Acesso ativo', type: 'checkbox', value: u.active },
          ], 'Salvar', function (d) { return api('PUT', '/users/' + u.id, d).then(function () { toast('Acesso atualizado.'); viewTeam(); }); },
          u.id !== ME.id ? '<button type="button" class="btn btn--ghost btn--sm" data-del>Excluir acesso</button>' : '');
          var del = modalRoot.querySelector('[data-del]');
          if (del) del.addEventListener('click', function () {
            confirmBox('Excluir o acesso de ' + u.name + '?', 'Excluir').then(function (ok) { if (ok) api('DELETE', '/users/' + u.id).then(function () { toast('Acesso excluído.'); viewTeam(); }).catch(fail); });
          });
        });
      });
    }).catch(fail);
  }

  // ---------- Auditoria ----------
  function viewAudit() {
    if (!can('audit')) { location.hash = '#/inicio'; return; }
    loading('auditoria', 'Auditoria');
    api('GET', '/audit').then(function (rows) {
      shell('auditoria', 'Auditoria', '<div class="panel"><p class="fine" style="margin-top:0">Registro de acessos e alterações (LGPD).</p><table class="audit"><tbody>' + rows.map(function (l) {
        return '<tr><td>' + dt(l.created_at) + '</td><td>' + esc(l.user_name || '—') + '</td><td>' + esc(l.action) + (l.entity ? ' · ' + esc(l.entity) + ' ' + esc(l.entity_id) : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>');
    }).catch(fail);
  }

  // ---------- Mais (mobile) ----------
  function viewMore() {
    var items = NAV.filter(function (n) { return !n.tab && (!n.perm || can(n.perm)); });
    var v = shell('mais', 'Mais', '<div class="menu-grid">' + items.map(function (n) { return '<a href="#/' + n.r + '">' + I[n.i] + n.t + '</a>'; }).join('') +
      '<a href="/sistema" target="_blank" rel="noopener">' + I.cal + 'Sistema da clínica</a><a href="/" target="_blank" rel="noopener">' + I.home + 'Ver site</a></div><p style="margin-top:22px" class="fine">' + esc(ME.name) + ' · ' + esc(ROLES[ME.role] || ME.role) + '</p>' +
      '<button class="btn btn--ghost btn--block" data-out>Sair</button>');
    v.querySelector('[data-out]').addEventListener('click', logout);
  }

  // ---------- início ----------
  function boot() {
    return api('GET', '/me').then(function (r) {
      ME = r.user; PERMS = r.perms; ROLES = r.roles;
      return refreshBadges().catch(function () {});
    }).then(router);
  }
  fetch('/api/admin/me', { credentials: 'same-origin' }).then(function (r) {
    if (r.status === 401) return renderLogin();
    return boot();
  }).catch(function () { renderLogin(); });
})();
