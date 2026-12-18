(() => {
  'use strict';

  const STORAGE = 'arquivo_morto_state_v3'; // mantido: preserva saves antigos
  const COOLDOWN_MS = 30000;
  const BOOT_LINES = [
    '> conexão estabelecida com servidor 04-B (inativo)',
    '> verificando integridade do disco... OK',
    '> módulo SINAL MORTO // v3.02',
    '> carregando registros indexados...',
    '> AVISO: este terminal não deveria estar operacional.',
    '> sessão de analista: anônima',
    '> aguardando credencial'
  ];

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DIFFICULTY = {
    facil:   { maxAttempts: 5, cooldownMs: 0,     hardcore: false },
    normal:  { maxAttempts: 3, cooldownMs: 30000, hardcore: false },
    dificil: { maxAttempts: 2, cooldownMs: 60000, hardcore: true  }
  };

  function defaultState() {
    return {
      arquivos: [],
      desbloqueados: [], lidos: [], notas: '', audioOn: true, booted: false,
      currentFileId: null, searchTerm: '',
      filters: { status: 'todos', classificacao: 'todas', tag: '' },
      sort: 'id-asc', pistas: [], log: [], attempts: {}, cooldowns: {},
      typewriterOn: !reducedMotion, highContrast: false,
      theme: 'green', fontSize: 14, colorblind: false, readingMode: false,
      tags: {}, annotations: {}, searchHistory: [],
      ambientOn: false, speedrun: false, speedrunStart: null, speedrunBest: null,
      hardcore: false, lockedForever: [], detectedFake: [], badges: [],
      powerFailureCooldown: 0, deductAnswer: null, decodedFiles: [],
      countdownStart: null, countdownSeen: false, lastRestore: null,
      difficulty: 'normal',
      lang: 'pt',
      caseId: 'setor4',
      terminalHistory: [],
      stats: {
        startTime: null, filesRead: 0, hintsUsed: 0, wrongAttempts: 0,
        totalAttempts: 0, interrogationsDone: 0, memoriesFixed: 0,
        anomaliesFound: 0, checksumsFixed: 0, totpUnlocks: 0, questionUnlocks: 0
      },
      interrogations: {}, memoriesOrder: [], anomaliesFound: [],
      checksumsFixed: [], recoveredFiles: [], lowVision: false,
      hackerMode: false, showFolders: false, memoryFragmentsFixed: false
    };
  }

  const state = defaultState();
  let audioCtx = null, ambientNodes = null;
  let audioUnlocked = false;
  let notesTimer = null, typeTimer = null, cooldownTimer = null, toastTimer = null;
  let speedrunTimer = null, countdownTimer = null;
  let el = {};

  /* ===================== DOM ===================== */
  function initDom() {
    const $ = id => document.getElementById(id);
    el = {
      boot: $('boot-screen'), bootLines: $('boot-lines'), bootEnter: $('boot-enter'),
      progressCount: $('progress-count'), btnReset: $('btn-reset'), btnSound: $('btn-sound'),
      btnSettings: $('btn-settings'), btnLog: $('btn-log'), btnExport: $('btn-export'),
      btnImport: $('btn-import'), importFile: $('import-file'),
      btnTerminal: $('btn-terminal'), btnCompare: $('btn-compare'), btnDeduce: $('btn-deduce'),
      btnHelp: $('btn-help'), btnTimeline: $('btn-timeline'), btnMap: $('btn-map'),
      btnInterrogate: $('btn-interrogate'), btnTools: $('btn-tools'), btnTrash: $('btn-trash'),
      btnReport: $('btn-report'),
      searchInput: $('search-input'), searchHint: $('search-hint'),
      filterStatus: $('filter-status'), filterClass: $('filter-class'),
      filterTag: $('filter-tag'), sortBy: $('sort-by'),
      btnHistory: $('btn-history'), btnCards: $('btn-cards'), btnBadges: $('btn-badges'),
      btnFolders: $('btn-folders'),
      fileList: $('file-list'), caseTitle: $('case-title'), reader: $('reader'),
      notes: $('notes'), notesStatus: $('notes-status'),
      pinnedList: $('pinned-list'), pinnedCount: $('pinned-count'),
      modal: $('modal'), modalTitle: $('modal-title'), modalBody: $('modal-body'),
      modalClose: $('modal-close'),
      toast: $('toast'), srAnnouncer: $('sr-announcer'),
      speedrunTimer: $('speedrun-timer'), hardcoreBadge: $('hardcore-badge'),
      hackerBadge: $('hacker-badge'),
      dosBarRight: $('dos-bar-right'), brandName: $('brand-name'),
      countdownBanner: $('countdown-banner')
    };
  }

  /* ===================== ÁUDIO ===================== */
  function unlockAudio() {
    if (audioUnlocked) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      audioUnlocked = true;
    } catch (e) {}
  }

  function ensureAudioContext() {
    if (!audioCtx) {
      try {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      } catch (e) { return null; }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      try { audioCtx.resume(); } catch (e) {}
    }
    return audioCtx;
  }

  function beep(freq = 880, dur = 0.08, type = 'square', vol = 0.04) {
    if (!state.audioOn) return;
    if (!audioUnlocked) return;
    try {
      const ctx = ensureAudioContext();
      if (!ctx) return;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = freq; g.gain.value = vol;
      o.connect(g); g.connect(ctx.destination);
      o.start();
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      o.stop(ctx.currentTime + dur);
    } catch (e) {}
  }

  function beepBoot() {
    [697, 770, 852, 941, 1209, 1336, 1477].forEach((t, i) =>
      setTimeout(() => beep(t, 0.05, 'sine', 0.03), i * 90));
  }

  function startAmbient() {
    if (ambientNodes) return;
    if (!audioUnlocked) return;
    try {
      const ctx = ensureAudioContext();
      if (!ctx) return;
      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300;
      const g = ctx.createGain(); g.gain.value = 0.015;
      noise.connect(f); f.connect(g); g.connect(ctx.destination);
      noise.start();
      ambientNodes = { noise, gain: g };
    } catch (e) {}
  }

  function stopAmbient() {
    if (!ambientNodes) return;
    try { ambientNodes.noise.stop(); } catch (e) {}
    ambientNodes = null;
  }

  function vibrate(p) {
    if (navigator.vibrate) {
      try { navigator.vibrate(p); } catch (e) {}
    }
  }

  function speak(text) {
    if (!('speechSynthesis' in window)) return;
    if (!state.audioOn) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = state.lang === 'en' ? 'en-US' : 'pt-BR';
      u.rate = 0.9; u.pitch = 0.7;
      speechSynthesis.speak(u);
    } catch (e) {}
  }

  function stopSpeak() {
    try { speechSynthesis.cancel(); } catch (e) {}
  }

  function systemVoice(msg) {
    if (state.audioOn) speak(msg);
  }

  /* ===================== UTIL ===================== */
  const esc = t => {
    const d = document.createElement('div');
    d.textContent = String(t);
    return d.innerHTML;
  };
  const escRe = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const scramble = t => {
    const c = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#@%&$?!';
    return String(t).split('').map(ch =>
      (ch === '\n' || ch === ' ') ? ch :
      /[.,;:!?\-–—()\/'"]/.test(ch) ? ch :
      c[Math.floor(Math.random() * c.length)]).join('');
  };
  const dateKey = s => {
    const p = String(s || '').split('/').map(Number);
    return (p[2] || 0) * 10000 + (p[1] || 0) * 100 + (p[0] || 0);
  };
  const announce = m => {
    if (!el.srAnnouncer) return;
    el.srAnnouncer.textContent = '';
    setTimeout(() => { el.srAnnouncer.textContent = m; }, 30);
  };
  function showToast(m) {
    if (!el.toast) return;
    el.toast.textContent = m;
    el.toast.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('visible'), 2600);
  }
  function fmtTime(t) {
    const d = new Date(t), p = n => String(n).padStart(2, '0');
    return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }
  const rot13 = s => s.replace(/[A-Za-z]/g, c =>
    String.fromCharCode((c <= 'Z' ? 90 : 122) >= (c = c.charCodeAt(0) + 13) ? c : c - 26));
  const b64decode = s => {
    try { return atob(s); } catch (e) { return '[erro base64]'; }
  };
  function caesarShift(str, shift) {
    return String(str).replace(/[A-Za-z]/g, c => {
      const base = c <= 'Z' ? 65 : 97;
      return String.fromCharCode(((c.charCodeAt(0) - base + shift) % 26 + 26) % 26 + base);
    });
  }
  function simpleHash(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) {
      h = ((h << 5) - h) + str.charCodeAt(i);
      h |= 0;
    }
    return Math.abs(h);
  }
  function totp(seed, windowOffset = 0) {
    const w = Math.floor(Date.now() / 30000) + windowOffset;
    return String(simpleHash(seed + ':' + w) % 1000000).padStart(6, '0');
  }

  /* ===================== i18n ===================== */
  const i18n = {
    pt: {
      'app.title': 'SINAL MORTO',
      'msg.denied': 'ACESSO NEGADO', 'msg.unlocked': 'ACESSO LIBERADO',
      'msg.cooldown': 'SISTEMA EM COOLDOWN'
    },
    en: {
      'app.title': 'DEAD SIGNAL',
      'msg.denied': 'ACCESS DENIED', 'msg.unlocked': 'ACCESS GRANTED',
      'msg.cooldown': 'SYSTEM COOLDOWN'
    }
  };
  function t(key) {
    return (i18n[state.lang] && i18n[state.lang][key]) || i18n.pt[key] || key;
  }

  /* ===================== PERSISTÊNCIA ===================== */
  function sanitizeMap(o) {
    const r = {};
    if (o && typeof o === 'object') Object.keys(o).forEach(k => {
      const v = Number(o[k]); if (Number.isFinite(v)) r[k] = v;
    });
    return r;
  }
  function sanitizePistas(a) {
    if (!Array.isArray(a)) return [];
    return a.filter(p => p && typeof p === 'object' && typeof p.texto === 'string').slice(0, 100)
      .map(p => ({
        id: String(p.id || ('p' + Math.random().toString(36).slice(2))),
        fileId: String(p.fileId || ''),
        texto: p.texto.slice(0, 600),
        data: String(p.data || '')
      }));
  }
  function sanitizeLog(a) {
    if (!Array.isArray(a)) return [];
    return a.filter(e => e && typeof e.msg === 'string' && Number.isFinite(Number(e.t))).slice(-200)
      .map(e => ({ t: Number(e.t), msg: e.msg.slice(0, 300) }));
  }
  function sanitizeTags(o) {
    const r = {};
    if (o && typeof o === 'object') Object.keys(o).forEach(k => {
      if (Array.isArray(o[k])) r[k] = o[k].filter(tg => typeof tg === 'string').slice(0, 10);
    });
    return r;
  }
  function sanitizeAnnotations(o) {
    const r = {};
    if (o && typeof o === 'object') Object.keys(o).forEach(k => {
      if (Array.isArray(o[k])) r[k] = o[k].filter(a => a && typeof a === 'object' && typeof a.texto === 'string').slice(0, 50);
    });
    return r;
  }
  function cleanupCooldowns() {
    const now = Date.now();
    Object.keys(state.cooldowns).forEach(id => {
      if (!state.cooldowns[id] || state.cooldowns[id] <= now) {
        delete state.cooldowns[id]; delete state.attempts[id];
      }
    });
  }
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (!s || typeof s !== 'object') return;
      const d = defaultState();
      Object.keys(d).forEach(k => {
        if (s[k] !== undefined && k !== 'arquivos') state[k] = s[k];
      });
      if (s.stats) state.stats = Object.assign(d.stats, s.stats);
      state.filters = Object.assign({}, d.filters, s.filters || {});
      state.tags = sanitizeTags(s.tags);
      state.annotations = sanitizeAnnotations(s.annotations);
      state.pistas = sanitizePistas(s.pistas);
      state.log = sanitizeLog(s.log);
      state.attempts = sanitizeMap(s.attempts);
      state.cooldowns = sanitizeMap(s.cooldowns);
      state.searchHistory = Array.isArray(s.searchHistory) ? s.searchHistory.slice(0, 10) : [];
      state.terminalHistory = Array.isArray(s.terminalHistory) ? s.terminalHistory.slice(0, 50) : [];
      state.interrogations = (s.interrogations && typeof s.interrogations === 'object') ? s.interrogations : {};
      state.anomaliesFound = Array.isArray(s.anomaliesFound) ? s.anomaliesFound : [];
      state.checksumsFixed = Array.isArray(s.checksumsFixed) ? s.checksumsFixed : [];
      state.recoveredFiles = Array.isArray(s.recoveredFiles) ? s.recoveredFiles : [];
      state.decodedFiles = Array.isArray(s.decodedFiles) ? s.decodedFiles : [];
      state.lockedForever = Array.isArray(s.lockedForever) ? s.lockedForever : [];
      state.detectedFake = Array.isArray(s.detectedFake) ? s.detectedFake : [];
      state.badges = Array.isArray(s.badges) ? s.badges : [];
      cleanupCooldowns();
    } catch (e) {}
    if (!Array.isArray(state.arquivos)) state.arquivos = [];
  }

  const saveState = () => {
    try {
      const snapshot = Object.assign({}, state);
      delete snapshot.arquivos;
      localStorage.setItem(STORAGE, JSON.stringify(snapshot));
    } catch (e) {}
  };

  function addLog(msg) {
    state.log.push({ t: Date.now(), msg: String(msg) });
    if (state.log.length > 200) state.log.splice(0, state.log.length - 200);
    saveState();
  }

  /* ===================== ARQUIVOS ===================== */
  const cfg = () => DIFFICULTY[state.difficulty] || DIFFICULTY.normal;

  function isFileLocked(f) {
    if (state.hardcore && state.lockedForever && state.lockedForever.includes(f.id)) return true;
    return f.status_inicial === 'bloqueado' && !state.desbloqueados.includes(f.id);
  }
  function getFileStatus(f) {
    if (isFileLocked(f)) return 'bloqueado';
    return state.lidos.includes(f.id) ? 'lido' : 'aberto';
  }
  function getCurrentFile() {
    if (!Array.isArray(state.arquivos)) return null;
    return state.arquivos.find(f => f.id === state.currentFileId) || null;
  }
  function getFileById(id) {
    if (!Array.isArray(state.arquivos)) return null;
    return state.arquivos.find(f => f.id === id) || null;
  }
  function isHiddenLocked(f) {
    return f.oculto_na_lista && !state.desbloqueados.includes(f.id);
  }
  function fileRevealedByReads(f) {
    if (!f.revelar_apos_lidos) return true;
    return state.lidos.length >= f.revelar_apos_lidos;
  }
  function fileIsRevealed(f) {
    if (!fileRevealedByReads(f)) return false;
    if (f.deletado && !state.recoveredFiles.includes(f.id)) return false;
    if (f.revelar_apos_interrogatorio) {
      const int = state.interrogations[f.revelar_apos_interrogatorio];
      if (!int || !int.asked || !int.asked.length) return false;
    }
    return true;
  }

  function getVisibleFiles() {
    if (!Array.isArray(state.arquivos)) return [];
    const term = (state.searchTerm || '').trim().toLowerCase();
    let list = state.arquivos.filter(f => {
      if (!fileIsRevealed(f)) return false;
      if (isHiddenLocked(f)) {
        if (!term) return false;
        return f.id.toLowerCase().includes(term) ||
          (f.palavras_chave || []).some(k => k.toLowerCase().includes(term));
      }
      if (!term) return true;
      return f.id.toLowerCase().includes(term) ||
        f.titulo.toLowerCase().includes(term) ||
        (f.palavras_chave || []).some(k => k.toLowerCase().includes(term));
    });
    list = list.filter(f => {
      if (state.filters.classificacao !== 'todas' && f.classificacao !== state.filters.classificacao) return false;
      if (state.filters.status !== 'todos' && getFileStatus(f) !== state.filters.status) return false;
      if (state.filters.tag && !(state.tags[f.id] || []).includes(state.filters.tag)) return false;
      return true;
    });
    const s = state.sort;
    list.sort((a, b) => {
      if (s === 'id-desc') return b.id.localeCompare(a.id);
      if (s === 'data-desc') return dateKey(b.data) - dateKey(a.data);
      if (s === 'data-asc') return dateKey(a.data) - dateKey(b.data);
      return a.id.localeCompare(b.id);
    });
    return list;
  }

  function renderFileList() {
    if (!el.fileList) return;
    const visible = getVisibleFiles();
    el.fileList.innerHTML = '';
    const term = (state.searchTerm || '').trim();
    if (el.searchHint) {
      el.searchHint.textContent = term
        ? `› ${visible.length} arquivo(s) — busca: "${term}"`
        : '› busca por id, título ou palavra-chave';
    }
    if (!visible.length) {
      el.fileList.innerHTML = '<li class="empty">Nenhum arquivo encontrado.</li>';
      return;
    }

    function buildItem(f) {
      const status = getFileStatus(f).toUpperCase();
      const cls = status === 'BLOQUEADO' ? 'tag-locked'
        : status === 'LIDO' ? 'tag-read' : 'tag-open';
      const fileTags = state.tags[f.id] || [];
      const extras = fileTags.map(tg => `<span class="tag-extra">${esc(tg)}</span>`).join('');
      const fakeTag = f.falso && state.detectedFake.includes(f.id)
        ? '<span class="tag tag-fake">[FALSO]</span>' : '';
      const li = document.createElement('li');
      li.className = 'file-item' + (state.currentFileId === f.id ? ' active' : '');
      li.tabIndex = 0;
      li.setAttribute('role', 'button');
      li.innerHTML = `
        <div class="file-item-top">
          <span class="file-id">${esc(f.id)}</span>
          <span class="tag ${cls}">[${status}]${fakeTag}</span>
        </div>
        <div class="file-title">${esc(f.titulo)}${extras}</div>`;
      li.addEventListener('click', () => openFile(f.id));
      li.addEventListener('keydown', ev => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault(); openFile(f.id); return;
        }
        if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
          ev.preventDefault();
          const items = Array.from(el.fileList.querySelectorAll('.file-item'));
          const idx = items.indexOf(li);
          const next = ev.key === 'ArrowDown' ? items[idx + 1] : items[idx - 1];
          if (next) next.focus();
        }
      });
      return li;
    }

    if (state.showFolders) {
      const groups = {};
      visible.forEach(f => {
        const p = f.pasta || 'raiz';
        if (!groups[p]) groups[p] = [];
        groups[p].push(f);
      });
      Object.keys(groups).sort().forEach(pasta => {
        const details = document.createElement('details');
        details.className = 'folder-group';
        details.open = true;
        const summary = document.createElement('summary');
        summary.textContent = '/ ' + pasta;
        details.appendChild(summary);
        groups[pasta].forEach(f => details.appendChild(buildItem(f)));
        el.fileList.appendChild(details);
      });
    } else {
      visible.forEach(f => el.fileList.appendChild(buildItem(f)));
    }
  }

  function updateProgress() {
    if (!el.progressCount) return;
    if (!Array.isArray(state.arquivos)) {
      el.progressCount.textContent = '0 / 0';
      return;
    }
    const total = state.arquivos.length;
    const unlocked = state.arquivos.filter(f =>
      f.status_inicial === 'aberto' || state.desbloqueados.includes(f.id)).length;
    el.progressCount.textContent = `${unlocked} / ${total}`;
  }

  /* ===================== LEITOR ===================== */
  function openFile(id) {
    const f = getFileById(id);
    if (!f) return;
    const prev = state.currentFileId, locked = isFileLocked(f);
    state.currentFileId = id;
    if (!locked && !state.lidos.includes(id)) {
      state.lidos.push(id);
      state.stats.filesRead = state.lidos.length;
    }
    saveState();
    renderReader(f, { animate: !locked && prev !== id });
    renderFileList();
    updateProgress();
    setMobilePanel('reader');
    if (prev !== id) {
      addLog(locked ? `Arquivo ${id} consultado (bloqueado)` : `Arquivo ${id} aberto`);
    }
    beep(660, 0.05);
    if (!locked && Math.random() < 0.02 && Date.now() > state.powerFailureCooldown) {
      state.powerFailureCooldown = Date.now() + 60000;
      saveState();
      triggerPowerFailure();
    }
  }

  function triggerPowerFailure() {
    beep(180, 0.22, 'sawtooth');
    if (!el.reader) return;
    el.reader.innerHTML = `<div class="welcome"><h2>SISTEMA REINICIADO</h2><p>Falha de energia detectada. Recuperando...</p></div>`;
    setTimeout(() => {
      const f = getCurrentFile();
      if (f) renderReader(f, { animate: false });
    }, 1400);
  }

  function renderReader(f, opts = {}) {
    clearInterval(typeTimer); typeTimer = null;
    clearInterval(cooldownTimer); cooldownTimer = null;
    if (!el.reader) return;
    if (!f) { renderWelcome(); return; }
    if (isFileLocked(f)) {
      if (getCooldownLeft(f.id) > 0) renderCooldown(f);
      else if (f.pergunta_seguranca) renderSecurityQuestion(f);
      else if (f.checksum_correto) renderChecksumInput(f);
      else if (f.totp_seed) renderTotpInput(f);
      else {
        el.reader.innerHTML = renderLockScreen(f);
        attachLockEvents(f);
      }
    } else {
      renderDocument(f, opts);
    }
  }

  function renderWelcome() {
    if (!el.reader) return;
    el.reader.innerHTML = `
      <div class="welcome">
        <pre> ____   _   _   _     _     _
/ ___| | | | \\ | |   / \\   | |
\\___ \\ | | |  \\| |  / _ \\  | |___
|____/ |_| |_| \\_| /_/ \\_\\ |_____|
  S I N A L   M O R T O</pre>
        <h2>${t('app.title')}</h2>
        <p>Selecione um arquivo à esquerda para iniciar a investigação.</p>
        <p class="welcome-sub">Use a busca para localizar registros por ID, título ou palavra-chave.</p>
      </div>`;
  }

  function renderLockScreen(f) {
    const c = cfg();
    return `<div class="lock-box">
      <div class="lock-icon">🔒</div>
      <h3 class="lock-title">ACESSO RESTRITO</h3>
      <p class="lock-sub">Este documento requer autenticação.</p>
      <p class="lock-id">${esc(f.id)} — ${esc(f.titulo)}</p>
      <div class="lock-input-row">
        <input type="password" id="password-input" class="lock-input" placeholder="Senha..." autocomplete="off" aria-label="Senha" />
        <button id="btn-unlock" class="btn btn-primary" type="button">DESBLOQUEAR</button>
      </div>
      ${f.dica && !c.hardcore ? '<button id="btn-hint" class="btn btn-ghost" type="button">EXIBIR DICA</button>' : ''}
      ${c.hardcore ? '<p class="lock-sub">MODO DIFÍCIL: dicas desativadas. ' + c.maxAttempts + ' tentativas.</p>' : ''}
      <div id="hint-box" class="hint-box"></div>
      <div id="error-box" class="error-box"></div>
    </div>`;
  }

  function renderSecurityQuestion(f) {
    const q = f.pergunta_seguranca;
    const opts = q.opcoes.map((o, i) =>
      `<label class="question-option"><input type="radio" name="secq" value="${i}"> ${esc(o.texto)}</label>`).join('');
    el.reader.innerHTML = `<div class="lock-box">
      <div class="lock-icon">❓</div>
      <h3 class="lock-title">PERGUNTA DE SEGURANÇA</h3>
      <p class="lock-sub">${esc(q.pergunta)}</p>
      <p class="lock-id">${esc(f.id)} — ${esc(f.titulo)}</p>
      <div class="question-options">${opts}</div>
      <button id="btn-secq" class="btn btn-primary" type="button">RESPONDER</button>
      <div id="error-box" class="error-box"></div>
    </div>`;
    const btn = document.getElementById('btn-secq');
    if (btn) btn.addEventListener('click', () => {
      const sel = document.querySelector('input[name="secq"]:checked');
      if (!sel) { showError('Escolha uma opção.'); return; }
      const chosen = q.opcoes[Number(sel.value)];
      const optEl = sel.parentElement;
      if (chosen.correta) {
        optEl.classList.add('correct');
        state.stats.questionUnlocks++;
        unlockFile(f);
      } else {
        optEl.classList.add('wrong');
        state.stats.wrongAttempts++;
        beep(180, 0.22, 'sawtooth');
        showError('Resposta incorreta.');
        addLog(`Pergunta de segurança errada em ${f.id}`);
      }
    });
  }

  function renderChecksumInput(f) {
    el.reader.innerHTML = `<div class="lock-box">
      <div class="lock-icon">🔧</div>
      <h3 class="lock-title">ARQUIVO CORROMPIDO</h3>
      <p class="lock-sub">Cabeçalho danificado. Informe o checksum correto para reparar.</p>
      <p class="lock-id">${esc(f.id)} — ${esc(f.titulo)}</p>
      <div class="lock-input-row">
        <input type="text" id="checksum-input" class="lock-input" placeholder="checksum..." autocomplete="off" />
        <button id="btn-checksum" class="btn btn-primary" type="button">REPARAR</button>
      </div>
      ${f.dica && !cfg().hardcore ? '<button id="btn-hint" class="btn btn-ghost" type="button">EXIBIR DICA</button>' : ''}
      <div id="hint-box" class="hint-box"></div>
      <div id="error-box" class="error-box"></div>
    </div>`;
    document.getElementById('btn-checksum').addEventListener('click', () => {
      const val = document.getElementById('checksum-input').value.trim().toLowerCase();
      if (val === String(f.checksum_correto).toLowerCase()) {
        state.stats.checksumsFixed++;
        if (!state.checksumsFixed.includes(f.id)) state.checksumsFixed.push(f.id);
        unlockFile(f);
      } else {
        state.stats.wrongAttempts++;
        beep(180, 0.22, 'sawtooth');
        showError('Checksum inválido.');
      }
    });
    const hintBtn = document.getElementById('btn-hint');
    if (hintBtn) hintBtn.addEventListener('click', () => {
      document.getElementById('hint-box').textContent = 'DICA: ' + f.dica;
      document.getElementById('hint-box').classList.add('visible');
    });
  }

  function renderTotpInput(f) {
    el.reader.innerHTML = `<div class="lock-box">
      <div class="lock-icon">⏱</div>
      <h3 class="lock-title">VALIDAÇÃO TOTP</h3>
      <p class="lock-sub">Informe o código TOTP de 6 dígitos gerado pela ferramenta.</p>
      <p class="lock-id">${esc(f.id)} — ${esc(f.titulo)}</p>
      <div class="lock-input-row">
        <input type="text" id="totp-input" class="lock-input" placeholder="000000" maxlength="6" inputmode="numeric" autocomplete="off" />
        <button id="btn-totp" class="btn btn-primary" type="button">VALIDAR</button>
      </div>
      ${f.dica && !cfg().hardcore ? '<button id="btn-hint" class="btn btn-ghost" type="button">EXIBIR DICA</button>' : ''}
      <div id="hint-box" class="hint-box"></div>
      <div id="error-box" class="error-box"></div>
    </div>`;
    document.getElementById('btn-totp').addEventListener('click', () => {
      const val = document.getElementById('totp-input').value.trim();
      const ok = val === totp(f.totp_seed, 0) || val === totp(f.totp_seed, -1);
      if (ok) {
        state.stats.totpUnlocks++;
        unlockFile(f);
      } else {
        state.stats.wrongAttempts++;
        beep(180, 0.22, 'sawtooth');
        showError('Código TOTP inválido.');
      }
    });
    const hintBtn = document.getElementById('btn-hint');
    if (hintBtn) hintBtn.addEventListener('click', () => {
      document.getElementById('hint-box').textContent = 'DICA: ' + f.dica;
      document.getElementById('hint-box').classList.add('visible');
    });
  }

  function unlockFile(f) {
    if (!state.desbloqueados.includes(f.id)) state.desbloqueados.push(f.id);
    if (!state.lidos.includes(f.id)) state.lidos.push(f.id);
    saveState();
    beep(880, 0.12);
    vibrate([30, 50, 30]);
    addLog(`Arquivo ${f.id} desbloqueado`);
    announce('Arquivo desbloqueado.');
    showToast(`ACESSO LIBERADO: ${f.id}`);
    renderReader(f, { animate: false });
    renderFileList();
    updateProgress();
    if (f.id === 'AUD-003' && !state.countdownSeen) {
      state.countdownSeen = true;
      state.countdownStart = Date.now();
      saveState();
      startCountdown();
    }
  }

  function attachLockEvents(f) {
    const input = document.getElementById('password-input');
    const btn = document.getElementById('btn-unlock');
    const hintBtn = document.getElementById('btn-hint');
    const hintBox = document.getElementById('hint-box');
    if (!input || !btn) return;
    const attempt = () => tryUnlock(f.id, input.value.trim());
    btn.addEventListener('click', attempt);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') attempt(); });
    if (hintBtn && hintBox) hintBtn.addEventListener('click', () => {
      const show = !hintBox.classList.contains('visible');
      hintBox.textContent = 'DICA: ' + f.dica;
      hintBox.classList.toggle('visible', show);
      if (show) state.stats.hintsUsed++;
      beep(520, 0.05);
    });
    input.focus();
  }

  function showError(msg) {
    const err = document.getElementById('error-box');
    if (!err) return;
    err.textContent = msg;
    err.classList.add('visible');
    clearTimeout(showError._t);
    showError._t = setTimeout(() => err.classList.remove('visible'), 2500);
  }

  function getCooldownLeft(id) {
    const until = state.cooldowns[id];
    if (!until) return 0;
    const left = until - Date.now();
    if (left <= 0) {
      delete state.cooldowns[id];
      delete state.attempts[id];
      saveState();
      return 0;
    }
    return left;
  }

  function renderCooldown(f) {
    const leftMs = Math.max(0, (state.cooldowns[f.id] || 0) - Date.now());
    el.reader.innerHTML = `<div class="lock-box cooldown-box">
      <div class="lock-icon">⏳</div>
      <h3 class="lock-title">${t('msg.cooldown')}</h3>
      <p class="lock-sub">Muitas tentativas incorretas.</p>
      <p class="lock-id">${esc(f.id)} — ${esc(f.titulo)}</p>
      <p class="cooldown-timer">Aguarde <span id="cooldown-count">${Math.ceil(leftMs / 1000)}</span>s</p>
    </div>`;
    if (ambientNodes) ambientNodes.gain.gain.value = 0;
    systemVoice('Sistema em cooldown.');
    clearInterval(cooldownTimer);
    const tick = () => {
      const remain = Math.max(0, (state.cooldowns[f.id] || 0) - Date.now());
      const span = document.getElementById('cooldown-count');
      if (span) span.textContent = Math.ceil(remain / 1000);
      if (remain <= 0) {
        clearInterval(cooldownTimer); cooldownTimer = null;
        delete state.cooldowns[f.id];
        delete state.attempts[f.id];
        if (ambientNodes) ambientNodes.gain.gain.value = 0.015;
        saveState();
        addLog(`Cooldown encerrado em ${f.id}`);
        if (state.currentFileId === f.id) renderReader(f);
      }
    };
    cooldownTimer = setInterval(tick, 250);
  }

  function tryUnlock(id, senha) {
    const f = getFileById(id);
    if (!f) return;
    if (getCooldownLeft(id) > 0) { renderCooldown(f); return; }
    if (!senha) { showError('Digite a senha.'); return; }
    state.stats.totalAttempts++;
    if (senha === f.senha) { unlockFile(f); return; }
    state.stats.wrongAttempts++;
    beep(180, 0.22, 'sawtooth');
    vibrate([80]);
    systemVoice('Acesso negado.');
    const box = document.querySelector('.lock-box');
    if (box) {
      box.classList.remove('shake');
      void box.offsetWidth;
      box.classList.add('shake');
    }
    const c = cfg();
    if (c.hardcore) {
      if (!state.lockedForever.includes(id)) state.lockedForever.push(id);
      saveState();
      showError('ACESSO NEGADO — MODO DIFÍCIL: arquivo bloqueado.');
      renderFileList();
      updateProgress();
      return;
    }
    const att = (state.attempts[id] || 0) + 1;
    if (att >= c.maxAttempts) {
      state.attempts[id] = 0;
      if (c.cooldownMs > 0) state.cooldowns[id] = Date.now() + c.cooldownMs;
      saveState();
      addLog(`Cooldown ativado em ${id}`);
      renderCooldown(f);
      return;
    }
    state.attempts[id] = att;
    saveState();
    showError(`ACESSO NEGADO — senha incorreta (${att}/${c.maxAttempts}).`);
    addLog(`Acesso negado em ${id} (tentativa ${att}/${c.maxAttempts})`);
  }

  /* ===================== DOCUMENTO ===================== */
  function decodeCipher(text, f) {
    if (!f || !f.cifra) return text;
    if (f.cifra === 'rot13') return rot13(text);
    if (f.cifra === 'base64') return b64decode(text);
    return text;
  }

  function buildCrossReferences(html) {
    const ids = (state.arquivos || []).map(f => f.id).filter(id => id.length >= 4);
    let out = html;
    ids.forEach(id => {
      const file = getFileById(id);
      if (!state.desbloqueados.includes(id) && file && file.status_inicial !== 'aberto') return;
      const re = new RegExp('\\b' + escRe(esc(id)) + '\\b', 'g');
      out = out.replace(re, m => `<a class="cross-ref" data-ref="${esc(id)}">${m}</a>`);
    });
    return out;
  }

  function buildAnomalyAware(html, f) {
    if (f.linha_anomala === undefined) return html;
    const lines = html.split('\n');
    return lines.map((line, i) => {
      const found = state.anomaliesFound.includes(f.id);
      const cls = i === f.linha_anomala ? (found ? 'anomaly-line found' : 'anomaly-line') : '';
      if (!cls) return line;
      return `<span class="${cls}" data-line="${i}" data-file="${esc(f.id)}">${line}</span>`;
    }).join('\n');
  }

  function buildDocHtml(f) {
    const raw = decodeCipher(f.conteudo || '', f);
    const term = (state.searchTerm || '').trim();
    const lowerTerm = term.toLowerCase();
    const corrDefs = Array.isArray(f.trechos_corrompidos) ? f.trechos_corrompidos : [];
    let working = raw, corrupted = 0;
    const phs = [];
    corrDefs.forEach(c => {
      if (!c || typeof c.texto !== 'string' || !c.texto) return;
      const kw = String(c.palavra_chave || '').toLowerCase();
      const decoded = lowerTerm.length >= 3 && kw && (lowerTerm.includes(kw) || kw.includes(lowerTerm));
      if (decoded) return;
      let found = false;
      const re = new RegExp(escRe(c.texto), 'gi');
      working = working.replace(re, m => {
        found = true;
        const tok = '\uE000' + String.fromCharCode(0xE100 + phs.length) + '\uE001';
        phs.push({ tok, real: m, kw: c.palavra_chave || '' });
        return tok;
      });
      if (found) corrupted++;
    });
    let html = esc(working), count = 0;
    if (term.length >= 2) {
      const re = new RegExp(escRe(esc(term)), 'gi');
      html = html.replace(re, m => { count++; return '<mark class="hl">' + m + '</mark>'; });
    }
    html = buildCrossReferences(html);
    html = buildAnomalyAware(html, f);
    phs.forEach(p => {
      const span = '<span class="corrupted-chunk" title="Trecho corrompido — busque &quot;' +
        esc(p.kw) + '&quot; para estabilizar."><span class="corr-visual">' +
        esc(scramble(p.real)) + '</span></span>';
      html = html.split(p.tok).join(span);
    });
    return { html, count, corrupted };
  }

  function applyAnnotations(html, fileId) {
    const anns = state.annotations[fileId] || [];
    if (!anns.length) return html;
    anns.forEach(a => {
      if (!a.texto) return;
      const re = new RegExp(escRe(esc(a.texto)), 'g');
      html = html.replace(re, m => `<mark class="an-${a.cor || 'yellow'}">${m}</mark>`);
    });
    return html;
  }

  function startTypewriter(elc, raw, finalHtml, skipBtn) {
    clearInterval(typeTimer);
    const plain = raw || '', chunk = 4;
    let i = 0;
    if (skipBtn) skipBtn.style.display = 'inline-block';
    elc.innerHTML = '<span class="typing-cursor">▌</span>';
    typeTimer = setInterval(() => {
      i += chunk;
      if (i >= plain.length) {
        clearInterval(typeTimer); typeTimer = null;
        elc.innerHTML = finalHtml;
        if (skipBtn) skipBtn.style.display = 'none';
        return;
      }
      elc.innerHTML = esc(plain.slice(0, i)) + '<span class="typing-cursor">▌</span>';
    }, 12);
  }

  function skipTypewriter(elc, finalHtml, skipBtn) {
    clearInterval(typeTimer); typeTimer = null;
    if (elc) elc.innerHTML = finalHtml;
    if (skipBtn) skipBtn.style.display = 'none';
  }

  function renderDocument(f, opts = {}) {
    clearInterval(typeTimer); typeTimer = null;
    const { html, count, corrupted } = buildDocHtml(f);
    const annotated = applyAnnotations(html, f.id);
    const term = (state.searchTerm || '').trim();
    const badgeClass = f.classificacao === 'PÚBLICO' ? 'badge-public'
      : f.classificacao === 'RESTRITO' ? 'badge-restricted' : 'badge-confidential';
    const hlInfo = term.length >= 2
      ? `<span class="hl-info">▸ ${count} ocorrência(s) de "${esc(term)}"</span>` : '';
    const corrInfo = corrupted > 0
      ? `<span class="corr-info">⚠ ${corrupted} trecho(s) corrompido(s)</span>` : '';
    const fakeBanner = f.falso
      ? `<span class="corr-info">⚠ documento suspeito</span>` : '';
    const cipherBanner = f.cifra
      ? `<span class="corr-info">⌘ cifra: ${esc(f.cifra)}</span>` : '';
    const fragBanner = f.fragmento
      ? `<span class="corr-info">▤ fragmento ${esc(f.fragmento)}</span>` : '';
    const waveBanner = f.waveform
      ? `<span class="hl-info">♪ log de áudio</span>` : '';
    const hasMeta = !!(f.meta_modificado || f.meta_tamanho || f.meta_checksum);
    const hasVariants = !!(f.variants && Object.keys(f.variants).length > 1);
    const hasWave = !!f.waveform;
    const isMemoryFile = !!f.flashback;

    el.reader.innerHTML = `
      <article class="document ${isMemoryFile ? 'flashback' : ''}">
        <header class="doc-header">
          <h2 class="doc-title">${esc(f.titulo)}</h2>
          <div class="doc-meta">
            <span><b>ID:</b> ${esc(f.id)}</span>
            <span><b>DATA:</b> ${esc(f.data)}</span>
            <span><b>AUTOR:</b> ${esc(f.autor)}</span>
            <span class="badge ${badgeClass}">${esc(f.classificacao)}</span>
          </div>
          <div class="doc-extra">${hlInfo}${corrInfo}${fakeBanner}${cipherBanner}${fragBanner}${waveBanner}</div>
          <div class="doc-actions">
            <button id="btn-pin" class="btn btn-ghost" type="button">⌖ FIXAR PISTA</button>
            <button id="btn-annotate" class="btn btn-ghost" type="button">✎ ANOTAR</button>
            <button id="btn-tag" class="btn btn-ghost" type="button">▤ TAG</button>
            <button id="btn-listen" class="btn btn-ghost" type="button">▶ OUVIR</button>
            <button id="btn-compare-this" class="btn btn-ghost" type="button">⇄ COMPARAR</button>
            ${hasMeta ? '<button id="btn-meta" class="btn btn-ghost" type="button">🔍 METADADOS</button>' : ''}
            ${hasVariants ? '<button id="btn-variants" class="btn btn-ghost" type="button">🔀 VARIANTES</button>' : ''}
            ${hasWave ? '<button id="btn-wave" class="btn btn-ghost" type="button">♪ WAVEFORM</button>' : ''}
            ${f.cifra ? '<button id="btn-decode" class="btn btn-ghost" type="button">⌘ DECODIFICAR</button>' : ''}
            <button id="btn-skip" class="btn btn-ghost" type="button" style="display:none">PULAR</button>
          </div>
        </header>
        <div class="doc-content" id="doc-content"></div>
      </article>`;

    const contentEl = document.getElementById('doc-content');
    const pinBtn = document.getElementById('btn-pin');
    const skipBtn = document.getElementById('btn-skip');
    if (pinBtn) pinBtn.addEventListener('click', () => pinSelection(f.id));

    const alreadyDecoded = state.decodedFiles.includes(f.id);
    const finalHtml = alreadyDecoded
      ? applyAnnotations(esc(decodeCipher(f.conteudo || '', f)), f.id)
      : annotated;
    const shouldAnimate = opts.animate && state.typewriterOn && !reducedMotion && !alreadyDecoded;

    if (shouldAnimate) {
      startTypewriter(contentEl, decodeCipher(f.conteudo || '', f), finalHtml, skipBtn);
      if (skipBtn) skipBtn.addEventListener('click', () => skipTypewriter(contentEl, finalHtml, skipBtn));
    } else {
      contentEl.innerHTML = finalHtml;
      if (skipBtn) skipBtn.style.display = 'none';
    }

    const annBtn = document.getElementById('btn-annotate');
    if (annBtn) annBtn.addEventListener('click', () => annotateSelection(f.id));
    const tagBtn = document.getElementById('btn-tag');
    if (tagBtn) tagBtn.addEventListener('click', () => tagPrompt(f.id));
    const listenBtn = document.getElementById('btn-listen');
    if (listenBtn) listenBtn.addEventListener('click', () => {
      speak(f.titulo + '. ' + (f.conteudo || '').slice(0, 800));
      showToast('Lendo em voz alta...');
    });
    const cmpBtn = document.getElementById('btn-compare-this');
    if (cmpBtn) cmpBtn.addEventListener('click', () => openCompare(f.id));
    const metaBtn = document.getElementById('btn-meta');
    if (metaBtn) metaBtn.addEventListener('click', () => openMetadata(f));
    const varBtn = document.getElementById('btn-variants');
    if (varBtn) varBtn.addEventListener('click', () => openDiff(f));
    const waveBtn = document.getElementById('btn-wave');
    if (waveBtn) waveBtn.addEventListener('click', () => openWaveform(f));
    const decBtn = document.getElementById('btn-decode');
    if (decBtn) decBtn.addEventListener('click', () => {
      if (!state.decodedFiles.includes(f.id)) state.decodedFiles.push(f.id);
      saveState();
      showToast('Cifra decodificada.');
      renderDocument(f, { animate: false });
    });

    el.reader.querySelectorAll('.cross-ref').forEach(a => {
      a.addEventListener('click', e => { e.preventDefault(); openFile(a.dataset.ref); });
    });

    el.reader.querySelectorAll('.anomaly-line').forEach(sp => {
      sp.addEventListener('click', () => {
        const fileId = sp.dataset.file;
        const line = Number(sp.dataset.line);
        const file = getFileById(fileId);
        if (!file) return;
        if (line === file.linha_anomala) {
          if (!state.anomaliesFound.includes(fileId)) {
            state.anomaliesFound.push(fileId);
            state.stats.anomaliesFound = state.anomaliesFound.length;
            saveState();
            showToast('Anomalia detectada!');
            beep(880, 0.12);
            vibrate([30]);
            addLog(`Anomalia detectada em ${fileId}`);
            renderDocument(file, { animate: false });
          }
        } else {
          showToast('Essa linha não parece anômala.');
        }
      });
    });

    if (f.falso && !state.detectedFake.includes(f.id)) {
      state.detectedFake.push(f.id);
      saveState();
      renderFileList();
    }
  }

  /* ===================== METADADOS ===================== */
  function openMetadata(f) {
    const html = `<div class="kv">
      <dt>ID</dt><dd>${esc(f.id)}</dd>
      <dt>Título</dt><dd>${esc(f.titulo)}</dd>
      <dt>Autor</dt><dd>${esc(f.autor)}</dd>
      <dt>Data do documento</dt><dd>${esc(f.data)}</dd>
      <dt>Classificação</dt><dd>${esc(f.classificacao)}</dd>
      ${f.meta_modificado ? `<dt>Modificado em</dt><dd>${esc(f.meta_modificado)}</dd>` : ''}
      ${f.meta_tamanho ? `<dt>Tamanho</dt><dd>${esc(f.meta_tamanho)}</dd>` : ''}
      ${f.meta_checksum ? `<dt>Checksum</dt><dd><code>${esc(f.meta_checksum)}</code></dd>` : ''}
      ${f.meta_owner ? `<dt>Owner</dt><dd>${esc(f.meta_owner)}</dd>` : ''}
    </div>
    <p class="empty small" style="margin-top:10px;">Alguns metadados são pistas — verifique checksums, datas e owners.</p>`;
    openModal('METADADOS: ' + f.id, html);
  }

  /* ===================== DIFF ===================== */
  function diffLines(a, b) {
    const la = a.split('\n'), lb = b.split('\n');
    const max = Math.max(la.length, lb.length);
    const out = [];
    for (let i = 0; i < max; i++) {
      const x = la[i] || '', y = lb[i] || '';
      if (x === y) out.push({ type: 'same', text: x });
      else {
        if (x) out.push({ type: 'remove', text: x });
        if (y) out.push({ type: 'add', text: y });
      }
    }
    return out;
  }
  function openDiff(f) {
    const variants = f.variants || {};
    const keys = Object.keys(variants);
    if (keys.length < 2) { showToast('Sem variantes.'); return; }
    const v1 = variants[keys[0]], v2 = variants[keys[1]];
    const lines = diffLines(v1, v2);
    const leftHtml = lines.map(l => `<span class="line ${l.type}">${esc(l.text) || '&nbsp;'}</span>`).join('');
    const rightHtml = lines.map(l => `<span class="line ${l.type === 'remove' ? 'same' : l.type}">${esc(l.text) || '&nbsp;'}</span>`).join('');
    openModal('COMPARAR VARIANTES: ' + f.id, `
      <div class="split-view">
        <div class="split-pane"><h4>${esc(keys[0])}</h4><div class="diff-pane">${leftHtml}</div></div>
        <div class="split-pane"><h4>${esc(keys[1])}</h4><div class="diff-pane">${rightHtml}</div></div>
      </div>
      <p class="empty small" style="margin-top:10px;">Linhas verdes: adicionadas na segunda versão. Linhas vermelhas: removidas.</p>
    `);
  }

  /* ===================== WAVEFORM ===================== */
  function openWaveform(f) {
    const wf = f.waveform;
    if (!wf) return;
    openModal('WAVEFORM: ' + f.id, `
      <canvas id="wf-canvas" class="waveform-canvas" width="600" height="100"></canvas>
      <div class="waveform-transcript" id="wf-transcript">
        ${wf.segmentos.map((s, i) =>
          `<div class="waveform-seg" data-seg="${i}" data-ini="${s.inicio}" data-fim="${s.fim}">[${Math.floor(s.inicio / 60)}:${String(s.inicio % 60).padStart(2, '0')}] ${esc(s.texto)}</div>`
        ).join('')}
      </div>
    `, () => {
      const canvas = document.getElementById('wf-canvas');
      const ctx = canvas.getContext('2d');
      const W = canvas.width, H = canvas.height;
      const dur = wf.duracao;
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#4af626';
      for (let i = 0; i < 200; i++) {
        const x = (i / 200) * W;
        const amp = 10 + Math.sin(i * 0.3) * 20 + Math.random() * 25;
        ctx.fillRect(x, H / 2 - amp / 2, 2, amp);
      }
      ctx.fillStyle = '#6b7a72';
      ctx.font = '10px monospace';
      ctx.fillText('0:00', 4, H - 4);
      ctx.fillText(Math.floor(dur / 60) + ':' + String(dur % 60).padStart(2, '0'), W - 40, H - 4);
      canvas.addEventListener('click', e => {
        const rect = canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width;
        const time = x * dur;
        let closest = null;
        wf.segmentos.forEach((s, i) => {
          if (time >= s.inicio && time <= s.fim) closest = { ...s, i };
        });
        document.querySelectorAll('.waveform-seg').forEach(elx => elx.classList.remove('active'));
        if (closest) {
          const elx = document.querySelector(`.waveform-seg[data-seg="${closest.i}"]`);
          if (elx) elx.classList.add('active');
          beep(440, 0.15, 'sine');
          speak(closest.texto);
          showToast('Tocando: ' + closest.texto.slice(0, 40));
        } else beep(220, 0.08);
      });
      document.querySelectorAll('.waveform-seg').forEach(elx => {
        elx.addEventListener('click', () => {
          document.querySelectorAll('.waveform-seg').forEach(x => x.classList.remove('active'));
          elx.classList.add('active');
          beep(440, 0.15, 'sine');
          speak(elx.textContent);
        });
      });
    });
  }

  /* ===================== ANOTAÇÕES ===================== */
  function annotateSelection(fileId) {
    const sel = window.getSelection(), text = sel ? sel.toString().trim() : '';
    if (!text) { showToast('Selecione um trecho primeiro.'); return; }
    if (!sel.anchorNode || !el.reader.contains(sel.anchorNode)) {
      showToast('Selecione dentro do documento.'); return;
    }
    if (text.length > 400) { showToast('Trecho muito longo (máx 400).'); return; }
    const cor = prompt('Cor (yellow / red / green):', 'yellow') || 'yellow';
    if (!['yellow', 'red', 'green'].includes(cor)) { showToast('Cor inválida.'); return; }
    if (!state.annotations[fileId]) state.annotations[fileId] = [];
    state.annotations[fileId].push({ texto: text, cor });
    saveState();
    showToast('Anotação salva.');
    beep(740, 0.07);
    const f = getFileById(fileId);
    if (f) renderDocument(f, { animate: false });
    if (sel) sel.removeAllRanges();
  }

  /* ===================== TAGS ===================== */
  function tagPrompt(fileId) {
    const cur = (state.tags[fileId] || []).join(', ');
    const v = prompt('Tags separadas por vírgula (ex.: suspeito, importante):', cur);
    if (v === null) return;
    state.tags[fileId] = v.split(',').map(tg => tg.trim()).filter(Boolean).slice(0, 10);
    saveState();
    showToast('Tags atualizadas.');
    refreshTagFilter();
    renderFileList();
  }
  function refreshTagFilter() {
    if (!el.filterTag) return;
    const all = new Set();
    Object.values(state.tags).forEach(a => a.forEach(tg => all.add(tg)));
    const cur = el.filterTag.value;
    el.filterTag.innerHTML = '<option value="">TAG: TODAS</option>' +
      Array.from(all).sort().map(tg => `<option value="${esc(tg)}">${esc(tg)}</option>`).join('');
    if (all.has(cur)) el.filterTag.value = cur;
  }

  /* ===================== PISTAS ===================== */
  function renderPinned() {
    if (!el.pinnedList || !el.pinnedCount) return;
    el.pinnedCount.textContent = state.pistas.length;
    el.pinnedList.innerHTML = '';
    if (!state.pistas.length) {
      el.pinnedList.innerHTML = '<li class="empty small">Nenhuma pista fixada.</li>';
      return;
    }
    state.pistas.forEach(p => {
      const li = document.createElement('li');
      li.className = 'pinned-item';
      li.innerHTML = `
        <div class="pinned-content">
          <div class="pinned-meta">${esc(p.fileId)} • ${esc(p.data)}</div>
          <div class="pinned-text">${esc(p.texto)}</div>
        </div>
        <button type="button" class="pinned-remove" aria-label="Remover">✕</button>`;
      li.querySelector('.pinned-remove').addEventListener('click', e => {
        e.stopPropagation();
        state.pistas = state.pistas.filter(x => x.id !== p.id);
        saveState();
        renderPinned();
        showToast('Pista removida.');
      });
      li.addEventListener('click', () => {
        const f = getFileById(p.fileId);
        if (f) openFile(f.id);
      });
      el.pinnedList.appendChild(li);
    });
  }

  function pinSelection(fileId) {
    const sel = window.getSelection();
    let text = sel ? sel.toString().trim() : '';
    if (!text) { showToast('Selecione um trecho primeiro.'); return; }
    if (!sel.anchorNode || !el.reader.contains(sel.anchorNode)) {
      showToast('Selecione dentro do documento.'); return;
    }
    if (text.length > 600) text = text.slice(0, 600) + '…';
    if (state.pistas.some(p => p.fileId === fileId && p.texto === text)) {
      showToast('Já fixada.'); return;
    }
    const now = new Date(), pad = n => String(n).padStart(2, '0');
    state.pistas.unshift({
      id: 'p' + Date.now() + Math.floor(Math.random() * 1000),
      fileId, texto: text,
      data: `${pad(now.getDate())}/${pad(now.getMonth() + 1)} ${pad(now.getHours())}:${pad(now.getMinutes())}`
    });
    saveState();
    renderPinned();
    addLog(`Pista fixada de ${fileId}`);
    showToast('Pista fixada.');
    beep(740, 0.07);
    vibrate([20]);
    if (sel) sel.removeAllRanges();
  }

  /* ===================== PREFERÊNCIAS ===================== */
  function applyPreferences() {
    document.body.classList.toggle('high-contrast', !!state.highContrast);
    document.body.classList.toggle('colorblind', !!state.colorblind);
    document.body.classList.toggle('reading-mode', !!state.readingMode);
    document.body.classList.toggle('low-vision', !!state.lowVision);
    document.body.classList.remove('theme-green', 'theme-amber', 'theme-white', 'theme-blue');
    document.body.classList.add('theme-' + (state.theme || 'green'));
    document.documentElement.style.setProperty('--font-size', (state.fontSize || 14) + 'px');
    if (el.btnSound) el.btnSound.textContent = state.audioOn ? '♪ ON' : '♪ OFF';
    if (el.hardcoreBadge) {
      el.hardcoreBadge.hidden = state.difficulty !== 'dificil';
      el.hardcoreBadge.textContent = '⚔ ' + (state.difficulty || 'normal').toUpperCase();
    }
    if (el.hackerBadge) el.hackerBadge.hidden = !state.hackerMode;
    if (el.speedrunTimer) el.speedrunTimer.hidden = !state.speedrun;
    if (state.speedrun) startSpeedrunTimer(); else stopSpeedrunTimer();
    if (state.ambientOn) startAmbient(); else stopAmbient();
  }

  function startSpeedrunTimer() {
    stopSpeedrunTimer();
    if (!state.speedrunStart) state.speedrunStart = Date.now();
    const tick = () => {
      if (!el.speedrunTimer) return;
      const elapsed = Date.now() - state.speedrunStart;
      const m = Math.floor(elapsed / 60000), s = Math.floor((elapsed % 60000) / 1000);
      el.speedrunTimer.textContent = `⏱ ${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    };
    tick();
    speedrunTimer = setInterval(tick, 1000);
  }
  function stopSpeedrunTimer() {
    if (speedrunTimer) clearInterval(speedrunTimer);
    speedrunTimer = null;
  }

  function startCountdown() {
    if (!state.countdownStart || !el.countdownBanner) return;
    const end = state.countdownStart + 5 * 60 * 1000;
    clearInterval(countdownTimer);
    const tick = () => {
      const remain = end - Date.now();
      if (remain <= 0) {
        clearInterval(countdownTimer); countdownTimer = null;
        el.countdownBanner.hidden = false;
        el.countdownBanner.textContent = '⚡ SERVIDOR DESLIGANDO...';
        return;
      }
      const m = Math.floor(remain / 60000), s = Math.floor((remain % 60000) / 1000);
      el.countdownBanner.hidden = false;
      el.countdownBanner.textContent = `⚡ ${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    };
    tick();
    countdownTimer = setInterval(tick, 1000);
  }

  /* ===================== MODAIS ===================== */
  function openModal(title, html, onOpen) {
    if (!el.modal) return;
    el.modalTitle.textContent = title;
    el.modalBody.innerHTML = html;
    el.modal.hidden = false;
    if (onOpen) onOpen();
  }
  function closeModal() {
    stopSpeak();
    if (!el.modal) return;
    el.modal.hidden = true;
    el.modalBody.innerHTML = '';
  }

  /* ===================== INTERROGATÓRIOS ===================== */
  function openInterrogation() {
    const interrogatorios = window.__INTERROGATORIOS__ || [];
    if (!interrogatorios.length) { showToast('Sem interrogatórios.'); return; }
    let currentNpc = null;

    function isQuestionUnlocked(q) {
      if (!q.requer || !q.requer.length) return true;
      return q.requer.every(id =>
        state.desbloqueados.includes(id) ||
        (getFileById(id) && getFileById(id).status_inicial === 'aberto'));
    }

    function render() {
      const list = interrogatorios.map(npc => {
        const done = (state.interrogations[npc.id] && state.interrogations[npc.id].asked) || [];
        return `<div class="interrog-char ${currentNpc === npc.id ? 'active' : ''}" data-npc="${esc(npc.id)}">
          <pre>${esc(npc.ascii || '')}</pre>
          <h4>${esc(npc.nome)}</h4>
          <div class="empty small">${done.length} / ${npc.perguntas.length} perguntas feitas</div>
        </div>`;
      }).join('');
      let questionsHtml = '';
      if (currentNpc) {
        const npc = interrogatorios.find(n => n.id === currentNpc);
        if (npc) {
          questionsHtml = npc.perguntas.map(q => {
            const unlocked = isQuestionUnlocked(q);
            const asked = (state.interrogations[npc.id] && state.interrogations[npc.id].asked || []).includes(q.id);
            const answerHtml = asked ? `<div class="interrog-a">${esc(q.resposta)}</div>` : '';
            return `<div class="interrog-q ${unlocked ? 'unlocked' : 'locked'}">
              <button type="button" data-q="${esc(q.id)}" ${unlocked ? '' : 'disabled'}>
                ${unlocked ? '▶ ' : '🔒 '}${esc(q.texto)}
              </button>
              ${!unlocked && q.requer && q.requer.length
                ? `<div class="empty small">Requer: ${q.requer.map(esc).join(', ')}</div>` : ''}
              ${answerHtml}
            </div>`;
          }).join('');
        }
      } else {
        questionsHtml = '<p class="empty small">Selecione um personagem para interrogar.</p>';
      }
      openModal('INTERROGATÓRIOS', `
        <div class="grid">
          ${list}
          <div style="grid-column: 1 / -1;">
            <h4 style="color: var(--green); margin: 8px 0;">Perguntas</h4>
            ${questionsHtml}
          </div>
        </div>
      `, () => {
        document.querySelectorAll('.interrog-char').forEach(elx => {
          elx.addEventListener('click', () => { currentNpc = elx.dataset.npc; render(); });
        });
        document.querySelectorAll('.interrog-q button').forEach(btn => {
          btn.addEventListener('click', () => {
            if (!currentNpc) return;
            const npc = interrogatorios.find(n => n.id === currentNpc);
            const q = npc.perguntas.find(x => x.id === btn.dataset.q);
            if (!q) return;
            if (!state.interrogations[currentNpc]) state.interrogations[currentNpc] = { asked: [] };
            if (!state.interrogations[currentNpc].asked.includes(q.id)) {
              state.interrogations[currentNpc].asked.push(q.id);
              state.stats.interrogationsDone++;
            }
            if (q.libera) {
              const f = getFileById(q.libera);
              if (f) {
                if (!state.desbloqueados.includes(f.id)) state.desbloqueados.push(f.id);
                if (f.deletado && !state.recoveredFiles.includes(f.id)) {
                  state.recoveredFiles.push(f.id);
                  addLog(`Arquivo ${f.id} recuperado via interrogatório`);
                }
              }
            }
            saveState();
            beep(740, 0.07);
            render();
            renderFileList();
            updateProgress();
          });
        });
      });
    }
    render();
  }

  /* ===================== LIXEIRA ===================== */
  function openTrash() {
    const all = (state.arquivos || []).filter(f => f.deletado);
    if (!all.length) { openModal('LIXEIRA', '<p class="empty small">Lixeira vazia.</p>'); return; }
    const html = all.map(f => {
      const recovered = state.recoveredFiles.includes(f.id);
      const unlocked = state.desbloqueados.includes(f.id);
      return `<div class="interrog-char">
        <h4>${esc(f.id)} — ${esc(f.titulo)}</h4>
        <div class="kv">
          <dt>Status</dt><dd>${recovered ? 'RECUPERADO' : 'NA LIXEIRA'}</dd>
          <dt>Acesso</dt><dd>${unlocked ? 'LIBERADO' : 'BLOQUEADO'}</dd>
        </div>
        ${!recovered && unlocked
          ? `<button class="mod-btn mod-btn-primary" data-recover="${esc(f.id)}" type="button">RECUPERAR</button>`
          : ''}
        ${!unlocked
          ? '<div class="empty small">Interrogue os personagens para liberar este arquivo.</div>'
          : ''}
        ${recovered ? '<div class="chip ok">✔ Recuperado</div>' : ''}
      </div>`;
    }).join('');
    openModal('🗑 LIXEIRA', html, () => {
      document.querySelectorAll('[data-recover]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.recover;
          if (!state.recoveredFiles.includes(id)) {
            state.recoveredFiles.push(id);
            saveState();
            addLog(`Arquivo ${id} recuperado da lixeira`);
            showToast('Arquivo recuperado: ' + id);
            beep(880, 0.12);
            renderFileList();
            updateProgress();
            openTrash();
          }
        });
      });
    });
  }

  /* ===================== FERRAMENTAS ===================== */
  function openTools() {
    const tabs = ['cipher', 'frequency', 'totp', 'memory'];
    let activeTab = 'cipher';

    function setupCipher() {
      const input = document.getElementById('cipher-input');
      const shift = document.getElementById('cipher-shift');
      const output = document.getElementById('cipher-output');
      if (!input || !shift || !output) return;
      const update = () => { output.textContent = caesarShift(input.value, Number(shift.value)); };
      input.addEventListener('input', update);
      shift.addEventListener('change', update);
    }
    function setupFrequency() {
      const input = document.getElementById('freq-input');
      const result = document.getElementById('freq-result');
      if (!input || !result) return;
      const update = () => {
        const text = input.value.toLowerCase().replace(/[^a-z]/g, '');
        const counts = {};
        for (const c of text) counts[c] = (counts[c] || 0) + 1;
        const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
        const max = sorted[0] ? sorted[0][1] : 1;
        result.innerHTML = `<table class="freq-table"><thead><tr><th>Letra</th><th>Qtd</th><th>Barra</th></tr></thead><tbody>${
          sorted.map(([l, c]) =>
            `<tr><td>${l}</td><td>${c}</td><td><div class="freq-bar" style="width:${Math.round(c / max * 100)}%"></div></td></tr>`).join('')
        }</tbody></table>`;
      };
      input.addEventListener('input', update);
    }
    function setupTotp() {
      const seed = document.getElementById('totp-seed');
      const btn = document.getElementById('totp-gen');
      const out = document.getElementById('totp-output');
      const timer = document.getElementById('totp-timer');
      if (!seed || !btn || !out || !timer) return;
      let tm = null;
      const update = () => {
        const s = seed.value.trim();
        if (!s) { out.textContent = 'Aguardando semente...'; return; }
        out.textContent = totp(s, 0);
        const rem = 30 - Math.floor((Date.now() % 30000) / 1000);
        timer.textContent = `Próximo código em ${rem}s`;
      };
      btn.addEventListener('click', () => {
        clearInterval(tm);
        update();
        tm = setInterval(update, 1000);
      });
      seed.addEventListener('input', update);
    }
    function setupMemory() {
      const memorias = window.__MEMORIAS__ || [];
      const list = document.getElementById('memory-list');
      if (!list) return;
      if (!memorias.length) { list.innerHTML = '<p class="empty small">Sem fragmentos.</p>'; return; }
      let order = [...memorias].sort(() => Math.random() - 0.5);
      const renderList = () => {
        list.innerHTML = order.map((m, i) =>
          `<div class="memory-item" draggable="true" data-id="${esc(m.id)}" data-idx="${i}">${esc(m.texto)}</div>`).join('');
        list.querySelectorAll('.memory-item').forEach(item => {
          item.addEventListener('dragstart', e => {
            e.dataTransfer.setData('text/plain', item.dataset.id);
            item.classList.add('dragging');
          });
          item.addEventListener('dragend', () => item.classList.remove('dragging'));
          item.addEventListener('dragover', e => { e.preventDefault(); item.classList.add('drag-over'); });
          item.addEventListener('dragleave', () => item.classList.remove('drag-over'));
          item.addEventListener('drop', e => {
            e.preventDefault();
            item.classList.remove('drag-over');
            const fromId = e.dataTransfer.getData('text/plain');
            const fromIdx = order.findIndex(x => x.id === fromId);
            const toIdx = Number(item.dataset.idx);
            if (fromIdx === -1 || fromIdx === toIdx) return;
            const [moved] = order.splice(fromIdx, 1);
            order.splice(toIdx, 0, moved);
            renderList();
          });
        });
      };
      renderList();
      const valBtn = document.getElementById('memory-validate');
      if (valBtn) valBtn.addEventListener('click', () => {
        const expected = [...memorias].sort((a, b) => a.ordem - b.ordem).map(m => m.id);
        const got = order.map(m => m.id);
        const ok = expected.every((id, i) => id === got[i]);
        const res = document.getElementById('memory-result');
        if (ok) {
          res.innerHTML = '<div class="chip ok">✔ Ordem correta!</div>';
          if (!state.memoryFragmentsFixed) {
            state.memoryFragmentsFixed = true;
            state.stats.memoriesFixed++;
            saveState();
            showToast('Fragmentos ordenados!');
            beep(880, 0.12);
          }
          document.querySelectorAll('.memory-item').forEach(elx => elx.classList.add('correct'));
        } else {
          res.innerHTML = '<div class="chip danger">✘ Ordem incorreta.</div>';
          document.querySelectorAll('.memory-item').forEach(elx => elx.classList.add('wrong'));
        }
      });
    }

    function render() {
      const tabHtml = tabs.map(tb => `<button class="tab ${activeTab === tb ? 'active' : ''}" data-tab="${tb}">${
        { cipher: '⌘ CÉSAR', frequency: '📊 FREQUÊNCIA', totp: '⏱ TOTP', memory: '🧩 MEMÓRIA' }[tb]
      }</button>`).join('');
      let body = '';
      if (activeTab === 'cipher') body = `
        <div class="cipher-wheel">
          <p class="empty small">Ajuste o deslocamento para decifrar um texto ROT.</p>
          <div class="cipher-row">
            <label>Deslocamento:</label>
            <select id="cipher-shift">${Array.from({ length: 26 }, (_, i) => `<option value="${i}">${i}</option>`).join('')}</select>
          </div>
          <textarea id="cipher-input" class="mod-input" style="width:100%;min-height:60px;" placeholder="Cole o texto cifrado aqui..."></textarea>
          <div class="cipher-output" id="cipher-output">Aguardando texto...</div>
        </div>`;
      else if (activeTab === 'frequency') body = `
        <p class="empty small">Cole um texto cifrado para ver a frequência das letras.</p>
        <textarea id="freq-input" class="mod-input" style="width:100%;min-height:60px;" placeholder="Texto cifrado..."></textarea>
        <div id="freq-result" style="margin-top:10px;"></div>`;
      else if (activeTab === 'totp') body = `
        <p class="empty small">Informe a semente TOTP para gerar um código de 6 dígitos (válido por 30s).</p>
        <div class="mod-row">
          <input type="text" id="totp-seed" class="mod-input" placeholder="Semente..." autocomplete="off" />
          <button class="mod-btn mod-btn-primary" id="totp-gen" type="button">GERAR</button>
        </div>
        <div id="totp-output" class="cipher-output">Aguardando...</div>
        <div id="totp-timer" class="empty small" style="margin-top:8px;"></div>`;
      else if (activeTab === 'memory') body = `
        <p class="empty small">Arraste os fragmentos para ordenar cronologicamente. Depois clique em VALIDAR.</p>
        <div class="memory-list" id="memory-list"></div>
        <button class="mod-btn mod-btn-primary" id="memory-validate" type="button" style="margin-top:10px;">VALIDAR ORDEM</button>
        <div id="memory-result" style="margin-top:8px;"></div>`;

      openModal('⚒ FERRAMENTAS', `
        <div class="tabs">${tabHtml}</div>
        <div id="tools-body">${body}</div>
      `, () => {
        document.querySelectorAll('.tab').forEach(tb =>
          tb.addEventListener('click', () => { activeTab = tb.dataset.tab; render(); }));
        if (activeTab === 'cipher') setupCipher();
        if (activeTab === 'frequency') setupFrequency();
        if (activeTab === 'totp') setupTotp();
        if (activeTab === 'memory') setupMemory();
      });
    }
    render();
  }

  /* ===================== TIMELINE ===================== */
  function openTimeline() {
    const reais = window.__EVENTOS__ || [];
    const oficiais = window.__EVENTOS_OFICIAIS__ || [];
    let tab = 'real';
    function render() {
      const ev = tab === 'real' ? reais : oficiais;
      const html = ev.length
        ? ev.map(e =>
            `<div class="tl-item"><span class="tl-time">${esc(e.hora)}</span><span class="tl-msg"><b>${esc(e.titulo)}</b> — ${esc(e.desc)}</span></div>`).join('')
        : '<p class="empty small">Sem eventos.</p>';
      openModal('LINHA DO TEMPO', `
        <div class="tabs">
          <button class="tab ${tab === 'real' ? 'active' : ''}" data-tl="real">REAL (vazada)</button>
          <button class="tab ${tab === 'oficial' ? 'active' : ''}" data-tl="oficial">OFICIAL</button>
        </div>
        <div>${html}</div>
      `, () => {
        document.querySelectorAll('[data-tl]').forEach(btn =>
          btn.addEventListener('click', () => { tab = btn.dataset.tl; render(); }));
      });
    }
    render();
  }

  /* ===================== RELATÓRIO ===================== */
  function openReport() {
    const s = state.stats;
    const elapsed = s.startTime ? Date.now() - s.startTime : 0;
    const lines = [];
    lines.push('# Relatório de Investigação — SINAL MORTO');
    lines.push('');
    lines.push('**Caso:** ' + (window.__TITULO_CASO__ || 'Incidente Setor 4'));
    lines.push('**Tempo total:** ' + Math.floor(elapsed / 60000) + 'min ' + Math.floor((elapsed % 60000) / 1000) + 's');
    lines.push('**Arquivos lidos:** ' + s.filesRead + ' / ' + (state.arquivos || []).length);
    lines.push('');
    lines.push('## Pistas fixadas (' + state.pistas.length + ')');
    if (state.pistas.length) {
      state.pistas.forEach(p => lines.push('- `' + p.fileId + '` — ' + p.texto.replace(/\n/g, ' ')));
    } else lines.push('_Nenhuma pista fixada._');
    lines.push('');
    lines.push('## Notas pessoais');
    lines.push(state.notas || '_Sem notas._');
    lines.push('');
    lines.push('## Dedução final');
    lines.push('Resposta: ' + (state.deductAnswer || '_Não respondida._'));
    lines.push('');
    lines.push('## Estatísticas');
    lines.push('- Interrogatórios: ' + s.interrogationsDone);
    lines.push('- Anomalias: ' + s.anomaliesFound);
    lines.push('- Checksums: ' + s.checksumsFixed);
    lines.push('- Precisão: ' + (s.totalAttempts > 0
      ? Math.round(((s.totalAttempts - s.wrongAttempts) / s.totalAttempts) * 100)
      : 100) + '%');
    const md = lines.join('\n');
    openModal('📄 RELATÓRIO', `
      <pre style="white-space:pre-wrap;font-size:11px;max-height:50vh;overflow-y:auto;border:1px solid var(--border);padding:10px;background:#000;color:var(--green);">${esc(md)}</pre>
      <div class="mod-row" style="margin-top:10px;">
        <button class="mod-btn mod-btn-primary" id="report-download" type="button">BAIXAR .MD</button>
        <button class="mod-btn" id="report-copy" type="button">COPIAR</button>
      </div>
    `, () => {
      const dl = document.getElementById('report-download');
      if (dl) dl.addEventListener('click', () => {
        const blob = new Blob([md], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = 'relatorio-sinal-morto.md';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast('Relatório baixado.');
      });
      const cp = document.getElementById('report-copy');
      if (cp) cp.addEventListener('click', () => {
        if (navigator.clipboard) navigator.clipboard.writeText(md).then(() => showToast('Copiado.'));
        else showToast('Copiar não suportado.');
      });
    });
  }

  /* ===================== SETTINGS ===================== */
  function openSettings() {
    openModal('CONFIGURAÇÕES', `
      <h4 style="color:var(--green);margin-bottom:6px;">Tema</h4>
      <div class="mod-row">
        <label><input type="radio" name="theme" value="green" ${state.theme === 'green' ? 'checked' : ''}> Verde</label>
        <label><input type="radio" name="theme" value="amber" ${state.theme === 'amber' ? 'checked' : ''}> Âmbar</label>
        <label><input type="radio" name="theme" value="white" ${state.theme === 'white' ? 'checked' : ''}> Branco</label>
        <label><input type="radio" name="theme" value="blue" ${state.theme === 'blue' ? 'checked' : ''}> Azul</label>
      </div>
      <h4 style="color:var(--green);margin:10px 0 6px;">Acessibilidade</h4>
      <div class="mod-row">
        <label><input type="checkbox" id="opt-contrast" ${state.highContrast ? 'checked' : ''}> Alto contraste</label>
        <label><input type="checkbox" id="opt-cb" ${state.colorblind ? 'checked' : ''}> Daltônico</label>
        <label><input type="checkbox" id="opt-reading" ${state.readingMode ? 'checked' : ''}> Modo leitura</label>
        <label><input type="checkbox" id="opt-low" ${state.lowVision ? 'checked' : ''}> Baixa visão</label>
      </div>
      <h4 style="color:var(--green);margin:10px 0 6px;">Dificuldade</h4>
      <div class="mod-row">
        <label><input type="radio" name="diff" value="facil" ${state.difficulty === 'facil' ? 'checked' : ''}> Fácil</label>
        <label><input type="radio" name="diff" value="normal" ${state.difficulty === 'normal' ? 'checked' : ''}> Normal</label>
        <label><input type="radio" name="diff" value="dificil" ${state.difficulty === 'dificil' ? 'checked' : ''}> Difícil</label>
      </div>
      <h4 style="color:var(--green);margin:10px 0 6px;">Idioma</h4>
      <div class="mod-row">
        <label><input type="radio" name="lang" value="pt" ${state.lang === 'pt' ? 'checked' : ''}> Português</label>
        <label><input type="radio" name="lang" value="en" ${state.lang === 'en' ? 'checked' : ''}> English</label>
      </div>
      <h4 style="color:var(--green);margin:10px 0 6px;">Extras</h4>
      <div class="mod-row">
        <label><input type="checkbox" id="opt-ambient" ${state.ambientOn ? 'checked' : ''}> Som ambiente</label>
        <label><input type="checkbox" id="opt-typewriter" ${state.typewriterOn ? 'checked' : ''}> Máquina de escrever</label>
        <label><input type="checkbox" id="opt-speedrun" ${state.speedrun ? 'checked' : ''}> Speedrun</label>
        <label><input type="checkbox" id="opt-hacker" ${state.hackerMode ? 'checked' : ''}> Modo hacker</label>
      </div>
      <div class="mod-row">
        <label>Tamanho da fonte:</label>
        <button class="mod-btn" id="fs-minus" type="button">A-</button>
        <span id="fs-val">${state.fontSize}px</span>
        <button class="mod-btn" id="fs-plus" type="button">A+</button>
      </div>
      <div class="mod-row">
        <button class="mod-btn mod-btn-primary" id="opt-apply" type="button">APLICAR</button>
        <button class="mod-btn" id="opt-case" type="button">TROCAR CASO</button>
      </div>
    `, () => {
      document.querySelectorAll('input[name="theme"]').forEach(r => r.addEventListener('change', () => {
        state.theme = document.querySelector('input[name="theme"]:checked').value;
        saveState(); applyPreferences();
      }));
      const oc = document.getElementById('opt-contrast');
      if (oc) oc.addEventListener('change', e => { state.highContrast = e.target.checked; saveState(); applyPreferences(); });
      const ocb = document.getElementById('opt-cb');
      if (ocb) ocb.addEventListener('change', e => { state.colorblind = e.target.checked; saveState(); applyPreferences(); });
      const ord = document.getElementById('opt-reading');
      if (ord) ord.addEventListener('change', e => { state.readingMode = e.target.checked; saveState(); applyPreferences(); });
      const ol = document.getElementById('opt-low');
      if (ol) ol.addEventListener('change', e => { state.lowVision = e.target.checked; saveState(); applyPreferences(); });
      document.querySelectorAll('input[name="diff"]').forEach(r => r.addEventListener('change', () => {
        state.difficulty = document.querySelector('input[name="diff"]:checked').value;
        state.hardcore = state.difficulty === 'dificil';
        saveState(); applyPreferences();
        showToast('Dificuldade: ' + state.difficulty);
      }));
      document.querySelectorAll('input[name="lang"]').forEach(r => r.addEventListener('change', () => {
        state.lang = document.querySelector('input[name="lang"]:checked').value;
        saveState(); showToast('Idioma: ' + state.lang);
        if (el.brandName) el.brandName.textContent = t('app.title') + ' // v3.02';
      }));
      const oa = document.getElementById('opt-ambient');
      if (oa) oa.addEventListener('change', e => { state.ambientOn = e.target.checked; saveState(); applyPreferences(); });
      const ot = document.getElementById('opt-typewriter');
      if (ot) ot.addEventListener('change', e => { state.typewriterOn = e.target.checked; saveState(); });
      const os = document.getElementById('opt-speedrun');
      if (os) os.addEventListener('change', e => {
        state.speedrun = e.target.checked;
        if (e.target.checked) state.speedrunStart = Date.now();
        saveState(); applyPreferences();
      });
      const oh = document.getElementById('opt-hacker');
      if (oh) oh.addEventListener('change', e => { state.hackerMode = e.target.checked; saveState(); applyPreferences(); });
      const fsm = document.getElementById('fs-minus');
      if (fsm) fsm.addEventListener('click', () => {
        state.fontSize = Math.max(11, state.fontSize - 1);
        document.getElementById('fs-val').textContent = state.fontSize + 'px';
        saveState(); applyPreferences();
      });
      const fsp = document.getElementById('fs-plus');
      if (fsp) fsp.addEventListener('click', () => {
        state.fontSize = Math.min(20, state.fontSize + 1);
        document.getElementById('fs-val').textContent = state.fontSize + 'px';
        saveState(); applyPreferences();
      });
      const app = document.getElementById('opt-apply');
      if (app) app.addEventListener('click', () => { closeModal(); showToast('Aplicado.'); });
      const oc2 = document.getElementById('opt-case');
      if (oc2) oc2.addEventListener('click', openCaseSelector);
    });
  }

  /* ===================== CASE SELECTOR ===================== */
  async function openCaseSelector() {
    const data = await fetchJsonSafe('./data/casos/index.json');
    if (!data) {
      showToast('Nenhum caso disponível (data/casos/index.json ausente).');
      return;
    }
    const list = Array.isArray(data.casos) ? data.casos : [];
    if (!list.length) {
      showToast('Nenhum caso listado.');
      return;
    }
    const html = list.map(c => `<div class="interrog-char" data-case="${esc(c.id)}" data-avail="${c.disponivel}">
      <h4>${esc(c.titulo)}</h4>
      <div class="empty small">${c.disponivel ? 'Disponível' : 'Em breve'}</div>
    </div>`).join('');
    openModal('SELECIONAR CASO', html, () => {
      document.querySelectorAll('[data-case]').forEach(elx => {
        elx.addEventListener('click', () => {
          if (elx.dataset.avail !== 'true') { showToast('Caso indisponível.'); return; }
          const id = elx.dataset.case;
          if (id === state.caseId) { showToast('Caso já carregado.'); closeModal(); return; }
          state.caseId = id;
          saveState();
          showToast('Carregando caso: ' + id);
          setTimeout(() => location.reload(), 500);
        });
      });
    });
  }

  /* ===================== HELP ===================== */
  function openHelp() {
    openModal('AJUDA / ATALHOS', `
      <div class="kv">
        <dt>H ou ?</dt><dd>Abrir ajuda</dd>
        <dt>/ ou Ctrl+K</dt><dd>Focar busca</dd>
        <dt>N</dt><dd>Focar notas</dd>
        <dt>L</dt><dd>Abrir log</dd>
        <dt>T</dt><dd>Abrir terminal</dd>
        <dt>C</dt><dd>Comparar arquivos</dd>
        <dt>D</dt><dd>Dedução final</dd>
        <dt>M ou Ctrl+M</dt><dd>Mapa mental</dd>
        <dt>Ctrl+S</dt><dd>Exportar progresso</dd>
        <dt>Esc</dt><dd>Fechar modais</dd>
        <dt>j / k</dt><dd>Próximo / anterior (hacker mode)</dd>
        <dt>g / G</dt><dd>Primeiro / último (hacker mode)</dd>
        <dt>:</dt><dd>Terminal (hacker mode)</dd>
      </div>
      <p class="empty small" style="margin-top:10px;">
        As letras simples não disparam enquanto você está digitando em campos de texto.
      </p>
    `);
  }

  /* ===================== HISTORY / CARDS / BADGES / MAP ===================== */
  function openHistory() {
    const items = state.searchHistory.length
      ? state.searchHistory.map((s, i) => `<li class="hist-item" data-i="${i}">${esc(s)}</li>`).join('')
      : '<li class="empty small">Sem histórico.</li>';
    openModal('HISTÓRICO DE BUSCAS', `<ul style="list-style:none;">${items}</ul>`, () => {
      document.querySelectorAll('.hist-item').forEach(li => li.addEventListener('click', () => {
        if (el.searchInput) el.searchInput.value = li.textContent;
        state.searchTerm = li.textContent;
        saveState(); renderFileList(); closeModal();
      }));
    });
  }
  function openCards() {
    const list = window.__PERSONAGENS__ || [];
    if (!list.length) { openModal('FICHAS', '<p class="empty small">Nenhuma ficha.</p>'); return; }
    const cards = list.map(c => `<div class="card"><h4>${esc(c.nome)}</h4><pre>${esc(c.ascii || '')}</pre>
      <div class="kv"><dt>Cargo</dt><dd>${esc(c.cargo || '—')}</dd>
      <dt>Crachá</dt><dd>${esc(c.cracha || '—')}</dd>
      <dt>Status</dt><dd>${esc(c.status || '—')}</dd></div></div>`).join('');
    openModal('FICHAS DE PERSONAGENS', `<div class="grid">${cards}</div>`);
  }
  function openBadges() {
    const badges = window.__CRACHAS__ || [];
    if (!badges.length) { openModal('CRACHÁS', '<p class="empty small">Nenhum crachá.</p>'); return; }
    const html = badges.map(b => {
      const unlocked = state.badges.includes(b.id) || state.desbloqueados.includes(b.id);
      return `<div class="card"><h4>${unlocked ? '◈ ' + esc(b.id) : '◈ ???'}</h4>
        <div class="kv"><dt>Nome</dt><dd>${unlocked ? esc(b.nome) : '—'}</dd>
        <dt>Cargo</dt><dd>${unlocked ? esc(b.cargo) : '—'}</dd>
        <dt>Status</dt><dd>${unlocked ? esc(b.status) : '—'}</dd></div></div>`;
    }).join('');
    openModal('CRACHÁS', `<div class="grid">${html}</div>`);
  }
  function openMap() {
    const conexoes = window.__CONEXOES__ || [];
    const ids = (state.arquivos || []).map(f => f.id);
    const w = 640, h = 360, cx = w / 2, cy = h / 2, r = 120;
    const pos = {};
    ids.forEach((id, i) => {
      const ang = (i / Math.max(1, ids.length)) * Math.PI * 2 - Math.PI / 2;
      pos[id] = { x: cx + Math.cos(ang) * r, y: cy + Math.sin(ang) * r };
    });
    const edges = conexoes.map(c => {
      const a = pos[c.de], b = pos[c.para];
      if (!a || !b) return '';
      const ativo = state.desbloqueados.includes(c.de) && state.desbloqueados.includes(c.para);
      return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${ativo ? '#4af626' : '#242d33'}" stroke-width="1.5" stroke-dasharray="${ativo ? '' : '4 4'}"/>`;
    }).join('');
    const nodes = ids.map(id => {
      const p = pos[id];
      const unlocked = state.desbloqueados.includes(id) || (getFileById(id)?.status_inicial === 'aberto');
      return `<g><circle cx="${p.x}" cy="${p.y}" r="14" fill="${unlocked ? '#111518' : '#0d1114'}" stroke="${unlocked ? '#4af626' : '#ff3b3b'}" stroke-width="1.5"/>
        <text x="${p.x}" y="${p.y + 4}" text-anchor="middle" font-size="8" fill="${unlocked ? '#c8d6c2' : '#ff3b3b'}">${esc(id.slice(0, 6))}</text></g>`;
    }).join('');
    openModal('MAPA MENTAL', `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;background:#0a0c0d;border:1px solid #242d33;">${edges}${nodes}</svg>`);
  }

  /* ===================== COMPARE ===================== */
  function openCompare(fileId) {
    const other = getVisibleFiles().filter(f => f.id !== fileId).slice(0, 10);
    const opts = other.map(f => `<option value="${esc(f.id)}">${esc(f.id)} — ${esc(f.titulo)}</option>`).join('');
    openModal('COMPARAR', `
      <div class="mod-row">
        <span class="chip ok">${esc(fileId)}</span>
        <select id="cmp-select" class="mod-input">${opts}</select>
        <button class="mod-btn mod-btn-primary" id="cmp-go" type="button">COMPARAR</button>
      </div>
      <div id="cmp-result"></div>
    `, () => {
      const go = document.getElementById('cmp-go');
      if (go) go.addEventListener('click', () => {
        const otherId = document.getElementById('cmp-select').value;
        const a = getFileById(fileId), b = getFileById(otherId);
        if (!a || !b) return;
        document.getElementById('cmp-result').innerHTML = `
          <div class="split-view">
            <div class="split-pane"><h4>${esc(a.id)} — ${esc(a.titulo)}</h4><pre>${esc(a.conteudo)}</pre></div>
            <div class="split-pane"><h4>${esc(b.id)} — ${esc(b.titulo)}</h4><pre>${esc(b.conteudo)}</pre></div>
          </div>`;
      });
    });
  }

  /* ===================== TERMINAL ===================== */
  function openTerminal() {
    openModal('TERMINAL', `
      <div class="terminal-out" id="term-out"></div>
      <input type="text" id="term-in" class="terminal-in" placeholder="> help" autocomplete="off" />
    `, () => {
      const out = document.getElementById('term-out');
      const inp = document.getElementById('term-in');
      if (!out || !inp) return;
      const write = tg => { out.textContent += tg + '\n'; out.scrollTop = out.scrollHeight; };
      write('> terminal v3.02 — help | ls | cat <id> | grep <termo> | unlock <id> <senha> | clear | theme <nome> | history');
      inp.focus();
      let histIdx = state.terminalHistory.length;
      inp.addEventListener('keydown', e => {
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (histIdx > 0) { histIdx--; inp.value = state.terminalHistory[histIdx] || ''; }
          return;
        }
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (histIdx < state.terminalHistory.length - 1) {
            histIdx++;
            inp.value = state.terminalHistory[histIdx] || '';
          } else {
            histIdx = state.terminalHistory.length;
            inp.value = '';
          }
          return;
        }
        if (e.key !== 'Enter') return;
        const cmd = inp.value.trim(); inp.value = '';
        if (!cmd) return;
        state.terminalHistory.push(cmd);
        if (state.terminalHistory.length > 50) state.terminalHistory.shift();
        histIdx = state.terminalHistory.length;
        saveState();
        write('$ ' + cmd);
        executeTerminal(cmd, write);
      });
    });
  }

  function executeTerminal(cmd, write) {
    const parts = cmd.split(/\s+/), op = parts[0].toLowerCase();
    if (op === 'help') {
      write('comandos: ls | cat <id> | grep <termo> | unlock <id> <senha> | clear | theme <nome> | history');
      return;
    }
    if (op === 'clear') { write(''); return; }
    if (op === 'history') {
      state.terminalHistory.forEach((c, i) => write(`  ${i + 1} ${c}`));
      return;
    }
    if (op === 'ls') {
      getVisibleFiles().forEach(f =>
        write(`  ${f.id.padEnd(15)} ${getFileStatus(f).toUpperCase().padEnd(10)} ${f.titulo}`));
      return;
    }
    if (op === 'cat') {
      const f = getFileById(parts[1]);
      if (!f) { write('não encontrado: ' + parts[1]); return; }
      if (isFileLocked(f)) { write('bloqueado: ' + f.id); return; }
      write(f.conteudo.slice(0, 2000));
      return;
    }
    if (op === 'grep') {
      const term = parts.slice(1).join(' ').toLowerCase();
      if (!term) { write('uso: grep <termo>'); return; }
      let found = 0;
      (state.arquivos || []).forEach(f => {
        if (isFileLocked(f) || !fileIsRevealed(f)) return;
        if ((f.conteudo || '').toLowerCase().includes(term)) {
          write(`  ${f.id} — ${f.titulo}`); found++;
        }
      });
      write(`(${found} arquivo(s))`);
      return;
    }
    if (op === 'unlock') {
      const id = parts[1], senha = parts.slice(2).join(' ');
      if (!id || !senha) { write('uso: unlock <id> <senha>'); return; }
      tryUnlock(id, senha);
      write('tentativa enviada: ' + id);
      return;
    }
    if (op === 'theme') {
      const tg = parts[1];
      if (['green', 'amber', 'white', 'blue'].includes(tg)) {
        state.theme = tg;
        saveState(); applyPreferences();
        write('tema: ' + tg);
      } else write('temas: green, amber, white, blue');
      return;
    }
    write('desconhecido: ' + op);
  }

  /* ===================== DEDUÇÃO ===================== */
  function openDeduction() {
    const opts = [
      { v: 'marta', t: 'Marta Vilela — funcionária do Arquivo' },
      { v: 'diretoria', t: 'Diretoria — ordem do Protocolo Cinza' },
      { v: 'auditoria', t: 'Auditoria Interna — cúmplice' },
      { v: 'externo', t: 'Ameaça externa desconhecida' }
    ];
    openModal('DEDUÇÃO FINAL', `
      <p class="empty small">Quem é o responsável pelo incidente do Setor 4?</p>
      <div class="mod-row" id="deduce-opts">${opts.map(o =>
        `<label><input type="radio" name="ded" value="${o.v}"> ${esc(o.t)}</label><br>`).join('')}</div>
      <button class="mod-btn mod-btn-primary" id="ded-go" type="button">CONFIRMAR</button>
      <div id="ded-result" style="margin-top:10px;"></div>
    `, () => {
      const go = document.getElementById('ded-go');
      if (go) go.addEventListener('click', () => {
        const v = (document.querySelector('input[name="ded"]:checked') || {}).value;
        if (!v) { showToast('Escolha uma opção.'); return; }
        state.deductAnswer = v;
        saveState();
        document.getElementById('ded-result').innerHTML = v === 'diretoria'
          ? '<div class="chip ok">✔ Correto.</div>'
          : '<div class="chip danger">✘ Incorreto.</div>';
      });
    });
  }

  /* ===================== BOOT ===================== */
  function playBoot() {
    if (!el.boot) return;
    if (state.booted) { el.boot.style.display = 'none'; return; }
    if (!el.bootLines) return;
    el.bootLines.innerHTML = '';
    if (el.bootEnter) el.bootEnter.hidden = true;
    let i = 0;
    const step = () => {
      if (i >= BOOT_LINES.length) {
        if (el.bootEnter) el.bootEnter.hidden = false;
        return;
      }
      const p = document.createElement('p');
      p.className = 'boot-line' + (BOOT_LINES[i].includes('AVISO') ? ' boot-warn' : '');
      p.textContent = BOOT_LINES[i];
      el.bootLines.appendChild(p);
      i++;
      setTimeout(step, 220);
    };
    step();
  }

  /* ===================== EXPORT/IMPORT ===================== */
  function exportProgress() {
    const now = new Date(), stamp = now.toISOString().slice(0, 10).replace(/-/g, '');
    const snapshot = Object.assign({}, state);
    delete snapshot.arquivos;
    const payload = { app: 'sinal-morto', version: 302, exportedAt: now.toISOString(), state: snapshot };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `sinal-morto-v302-${stamp}.json`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    addLog('Progresso exportado');
    showToast('Exportado.');
  }
  function handleImportFile(file) {
    if (!file) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const p = JSON.parse(String(r.result));
        const src = p.state && typeof p.state === 'object' ? p.state : p;
        if (!src || typeof src !== 'object') throw new Error('Formato inválido.');
        const keepArquivos = state.arquivos;
        Object.assign(state, defaultState(), src);
        state.arquivos = keepArquivos;
        state.booted = true;
        saveState();
        syncControls();
        const f = getCurrentFile();
        if (f) renderReader(f, { animate: false });
        if (el.boot) el.boot.style.display = 'none';
        showToast('Progresso importado.');
      } catch (e) { showToast('Erro: ' + e.message); }
    };
    r.onerror = () => showToast('Erro ao ler arquivo.');
    r.readAsText(file);
  }

  /* ===================== RESET ===================== */
  function resetState() {
    if (!confirm('Resetar toda a investigação?')) return;
    clearInterval(typeTimer); typeTimer = null;
    clearInterval(cooldownTimer); cooldownTimer = null;
    clearTimeout(notesTimer); clearTimeout(toastTimer);
    stopSpeedrunTimer(); stopAmbient(); clearInterval(countdownTimer);
    stopSpeak();
    const keepArquivos = state.arquivos;
    Object.assign(state, defaultState());
    state.arquivos = keepArquivos;
    try { localStorage.removeItem(STORAGE); } catch (e) {}
    saveState();
    if (el.notes) el.notes.value = '';
    if (el.searchInput) el.searchInput.value = '';
    if (el.reader) el.reader.innerHTML = '';
    if (el.filterStatus) el.filterStatus.value = 'todos';
    if (el.filterClass) el.filterClass.value = 'todas';
    if (el.sortBy) el.sortBy.value = 'id-asc';
    applyPreferences();
    renderPinned();
    renderFileList();
    updateProgress();
    renderWelcome();
    setMobilePanel('sidebar');
    if (el.boot) el.boot.style.display = 'flex';
    playBoot();
    beep(200, 0.25, 'sawtooth');
  }

  /* ===================== SYNC ===================== */
  function syncControls() {
    if (el.searchInput) el.searchInput.value = state.searchTerm || '';
    if (el.notes) el.notes.value = state.notas || '';
    if (el.filterStatus) el.filterStatus.value = state.filters.status;
    if (el.filterClass) el.filterClass.value = state.filters.classificacao;
    if (el.sortBy) el.sortBy.value = state.sort;
    refreshTagFilter();
    applyPreferences();
    renderPinned();
    renderFileList();
    updateProgress();
    if (el.notesStatus) el.notesStatus.textContent = 'salvo automaticamente';
  }
  function setMobilePanel(name) {
    document.querySelectorAll('.workspace .panel').forEach(p =>
      p.classList.toggle('mobile-visible', p.classList.contains(name)));
    document.querySelectorAll('.mobile-tab').forEach(b =>
      b.classList.toggle('active', b.dataset.panel === name));
  }

  function validateCase(data) {
    const errors = [];
    if (!data || typeof data !== 'object') return ['arquivo raiz inválido'];
    if (!Array.isArray(data.arquivos)) return ['campo "arquivos" ausente'];
    const ids = new Set();
    data.arquivos.forEach((f, i) => {
      if (!f.id) errors.push(`arquivo[${i}] sem id`);
      else if (ids.has(f.id)) errors.push(`id duplicado: ${f.id}`);
      else ids.add(f.id);
      if (!f.titulo) errors.push(`${f.id}: sem titulo`);
    });
    return errors;
  }

  /* ===================== EVENTOS ===================== */
  function bindEvents() {
    const on = (node, evt, fn) => { if (node) node.addEventListener(evt, fn); };
    const click = (node, fn) => on(node, 'click', fn);

    click(el.btnReset, resetState);
    click(el.btnSound, () => {
      unlockAudio();
      state.audioOn = !state.audioOn;
      saveState(); applyPreferences();
      if (state.audioOn) beep(880, 0.08);
    });
    click(el.btnSettings, openSettings);
    click(el.btnHelp, openHelp);
    click(el.btnLog, () => {
      const items = state.log.length
        ? [...state.log].reverse().map(e =>
            `<li class="tl-item"><span class="tl-time">${fmtTime(e.t)}</span><span class="tl-msg">${esc(e.msg)}</span></li>`).join('')
        : '<li class="empty small">Vazio.</li>';
      openModal('LOG', `<ul style="list-style:none;">${items}</ul>`);
    });
    click(el.btnTimeline, openTimeline);
    click(el.btnMap, openMap);
    click(el.btnInterrogate, openInterrogation);
    click(el.btnTools, openTools);
    click(el.btnTrash, openTrash);
    click(el.btnReport, openReport);
    click(el.btnExport, exportProgress);
    click(el.btnImport, () => el.importFile && el.importFile.click());
    on(el.importFile, 'change', e => {
      const f = e.target.files && e.target.files[0];
      handleImportFile(f);
      e.target.value = '';
    });
    click(el.btnTerminal, openTerminal);
    click(el.btnCompare, () => {
      const cur = state.currentFileId;
      if (cur) openCompare(cur);
      else showToast('Abra um arquivo primeiro.');
    });
    click(el.btnDeduce, openDeduction);
    click(el.btnHistory, openHistory);
    click(el.btnCards, openCards);
    click(el.btnBadges, openBadges);
    click(el.btnFolders, () => {
      state.showFolders = !state.showFolders;
      saveState(); renderFileList();
      showToast('Pastas: ' + (state.showFolders ? 'ON' : 'OFF'));
    });

    on(el.searchInput, 'input', e => {
      state.searchTerm = e.target.value;
      saveState(); renderFileList();
      const f = getCurrentFile();
      if (f && !isFileLocked(f)) renderDocument(f, { animate: false });
    });
    on(el.searchInput, 'keydown', e => {
      if (e.key === 'Enter') {
        const v = e.target.value.trim();
        if (v && !state.searchHistory.includes(v)) {
          state.searchHistory.unshift(v);
          state.searchHistory = state.searchHistory.slice(0, 10);
          saveState();
        }
      }
    });

    const applyFilters = () => {
      if (el.filterStatus) state.filters.status = el.filterStatus.value;
      if (el.filterClass) state.filters.classificacao = el.filterClass.value;
      if (el.filterTag) state.filters.tag = el.filterTag.value;
      if (el.sortBy) state.sort = el.sortBy.value;
      saveState(); renderFileList();
    };
    on(el.filterStatus, 'change', applyFilters);
    on(el.filterClass, 'change', applyFilters);
    on(el.filterTag, 'change', applyFilters);
    on(el.sortBy, 'change', applyFilters);

    on(el.notes, 'input', () => {
      state.notas = el.notes.value;
      saveState();
      if (el.notesStatus) el.notesStatus.textContent = 'salvando...';
      clearTimeout(notesTimer);
      notesTimer = setTimeout(() => {
        if (el.notesStatus) el.notesStatus.textContent = 'salvo automaticamente';
      }, 600);
    });

    document.querySelectorAll('.mobile-tab').forEach(b =>
      b.addEventListener('click', () => setMobilePanel(b.dataset.panel)));

    on(el.modalClose, 'click', closeModal);
    on(el.modal, 'click', e => { if (e.target === el.modal) closeModal(); });

    click(el.bootEnter, () => {
      unlockAudio();
      beepBoot();
      state.booted = true;
      if (!state.stats.startTime) state.stats.startTime = Date.now();
      saveState();
      if (el.boot) el.boot.style.display = 'none';
      const f = getCurrentFile();
      if (f) renderReader(f, { animate: false });
      else renderWelcome();
      addLog('Sessão iniciada');
    });

    document.addEventListener('keydown', e => {
      const tag = document.activeElement && document.activeElement.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' ||
                     (document.activeElement && document.activeElement.isContentEditable);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault(); el.searchInput && el.searchInput.focus(); return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault(); exportProgress(); return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'm') {
        e.preventDefault(); openMap(); return;
      }
      if (e.key === 'Escape' && el.modal && !el.modal.hidden) { closeModal(); return; }
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'h' || e.key === '?') { e.preventDefault(); openHelp(); }
      else if (e.key === '/') { e.preventDefault(); el.searchInput && el.searchInput.focus(); }
      else if (key === 'n') { e.preventDefault(); el.notes && el.notes.focus(); }
      else if (key === 'l') { e.preventDefault(); el.btnLog && el.btnLog.click(); }
      else if (key === 't') { e.preventDefault(); openTerminal(); }
      else if (key === 'c') { e.preventDefault(); el.btnCompare && el.btnCompare.click(); }
      else if (key === 'd') { e.preventDefault(); openDeduction(); }
      else if (key === 'm') { e.preventDefault(); openMap(); }
      if (state.hackerMode) {
        if (key === 'j' || key === 'k') {
          e.preventDefault();
          const items = getVisibleFiles();
          if (!items.length) return;
          const curIdx = items.findIndex(f => f.id === state.currentFileId);
          const nextIdx = key === 'j'
            ? Math.min(items.length - 1, curIdx + 1)
            : Math.max(0, curIdx - 1);
          openFile(items[nextIdx].id);
        } else if (key === 'g') {
          e.preventDefault();
          const items = getVisibleFiles();
          if (items.length) openFile(items[0].id);
        } else if (e.key === 'G') {
          e.preventDefault();
          const items = getVisibleFiles();
          if (items.length) openFile(items[items.length - 1].id);
        } else if (e.key === ':') {
          e.preventDefault();
          openTerminal();
        }
      }
    });
  }

  /* ===================== CASE HELPERS ===================== */
  async function fetchJsonSafe(url) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) return null;
      return await res.json();
    } catch (e) { return null; }
  }

  function buildDemoCase() {
    return {
      titulo: 'SINAL MORTO — Caso de Exemplo',
      arquivos: [
        {
          id: 'EX-001',
          titulo: 'Registro de Inicialização',
          autor: 'Sistema',
          data: '01/01/2024',
          classificacao: 'PÚBLICO',
          status_inicial: 'aberto',
          conteudo: 'Bem-vindo ao SINAL MORTO.\n\nEste é um caso de EXEMPLO carregado porque nenhum arquivo de caso foi encontrado em ./data/casos/.\n\nPara usar o caso real, coloque o JSON em ./data/casos/setor4/caso.json ou importe um progresso salvo (botão IMPORTAR).\n\nDica: use a busca (tecla /) e a ajuda (H).',
          palavras_chave: ['exemplo', 'sistema', 'inicio']
        },
        {
          id: 'EX-002',
          titulo: 'Arquivo Restrito',
          autor: 'Desconhecido',
          data: '02/01/2024',
          classificacao: 'RESTRITO',
          status_inicial: 'bloqueado',
          senha: 'senha',
          dica: 'É a palavra "senha".',
          conteudo: 'Você desbloqueou o arquivo restrito de exemplo.\n\nA senha era "senha".\n\nAgora tente abrir EX-003 e responder a pergunta de segurança.',
          palavras_chave: ['restrito', 'senha']
        },
        {
          id: 'EX-003',
          titulo: 'Arquivo com Pergunta de Segurança',
          autor: 'Desconhecido',
          data: '03/01/2024',
          classificacao: 'CONFIDENCIAL',
          status_inicial: 'bloqueado',
          pergunta_seguranca: {
            pergunta: 'Qual é a cor do tema padrão?',
            opcoes: [
              { texto: 'Verde', correta: true },
              { texto: 'Azul', correta: false },
              { texto: 'Vermelho', correta: false }
            ]
          },
          conteudo: 'Resposta correta: Verde.\n\nParabéns, você completou o caso de exemplo!',
          palavras_chave: ['pergunta', 'seguranca']
        }
      ],
      personagens: [
        { nome: 'Analista Anônimo', cargo: 'Investigador', cracha: 'EX-0001', status: 'Ativo', ascii: '  (o_o)  ' }
      ],
      interrogatorios: [
        {
          id: 'npc1',
          nome: 'Analista Anônimo',
          ascii: '  (o_o)  ',
          perguntas: [
            { id: 'q1', texto: 'O que é este lugar?', resposta: 'Um terminal de investigação.', requer: [] },
            { id: 'q2', texto: 'Onde está o caso real?', resposta: 'Em ./data/casos/setor4/caso.json — ou no seu backup.', requer: ['EX-001'] }
          ]
        }
      ],
      eventos: [
        { hora: '00:00', titulo: 'Início', desc: 'Sessão de exemplo iniciada.' }
      ],
      eventos_oficiais: [
        { hora: '00:00', titulo: 'Início', desc: 'Evento oficial de exemplo.' }
      ],
      conexoes: [
        { de: 'EX-001', para: 'EX-002' },
        { de: 'EX-002', para: 'EX-003' }
      ],
      crachas: [
        { id: 'EX-0001', nome: 'Analista Anônimo', cargo: 'Investigador', status: 'Ativo' }
      ],
      memorias: [
        { id: 'm1', ordem: 1, texto: 'Primeiro fragmento.' },
        { id: 'm2', ordem: 2, texto: 'Segundo fragmento.' }
      ]
    };
  }

  function aplicarCaso(data) {
    if (!data || !Array.isArray(data.arquivos)) return false;
    state.arquivos = data.arquivos;
    if (data.titulo) {
      window.__TITULO_CASO__ = data.titulo;
      if (el.caseTitle) el.caseTitle.textContent = data.titulo;
    }
    if (Array.isArray(data.personagens))       window.__PERSONAGENS__ = data.personagens;
    if (Array.isArray(data.interrogatorios))   window.__INTERROGATORIOS__ = data.interrogatorios;
    if (Array.isArray(data.eventos))           window.__EVENTOS__ = data.eventos;
    if (Array.isArray(data.eventos_oficiais))  window.__EVENTOS_OFICIAIS__ = data.eventos_oficiais;
    if (Array.isArray(data.eventosOficiais))   window.__EVENTOS_OFICIAIS__ = data.eventosOficiais;
    if (Array.isArray(data.conexoes))          window.__CONEXOES__ = data.conexoes;
    if (Array.isArray(data.crachas))           window.__CRACHAS__ = data.crachas;
    if (Array.isArray(data.memorias))          window.__MEMORIAS__ = data.memorias;
    return true;
  }

  /* ===== loadCase CORRIGIDO: resolve "arquivo" relativo a ./data/casos/ ===== */
  async function loadCase() {
    // 1) dados inline em globais
    const inline = window.__CASO__ || window.__DADOS_CASO__ || window.__CASE__;
    if (inline && Array.isArray(inline.arquivos)) {
      const errors = validateCase(inline);
      if (!errors.length) {
        aplicarCaso(inline);
        console.info('[SINAL MORTO] caso inline carregado');
        return true;
      }
    }

    // 2) index.json → resolve "arquivo" relativo a ./data/casos/
    const candidates = [];
    const idx = await fetchJsonSafe('./data/casos/index.json');
    if (idx && Array.isArray(idx.casos)) {
      const entry = idx.casos.find(c => c.id === state.caseId);
      if (entry) {
        ['arquivo', 'path', 'url', 'href', 'file'].forEach(k => {
          if (entry[k]) {
            const v = String(entry[k]);
            if (/^https?:\/\//.test(v) || v.startsWith('/')) {
              candidates.push(v);
            } else {
              candidates.push('./data/casos/' + v.replace(/^\.\//, ''));
            }
          }
        });
      }
    }

    // 3) fallbacks padrão
    candidates.push(
      './data/casos/' + state.caseId + '/caso.json',
      './data/casos/' + state.caseId + '.json',
      './data/casos/casos.json',
      './data/caso.json',
      './caso.json'
    );

    // 4) tenta cada candidato
    const tried = [];
    for (const c of candidates) {
      if (!c || tried.includes(c)) continue;
      tried.push(c);
      const data = await fetchJsonSafe(c);
      if (data && Array.isArray(data.arquivos)) {
        const errors = validateCase(data);
        if (errors.length) {
          console.warn('[SINAL MORTO] caso inválido em', c, errors);
          continue;
        }
        aplicarCaso(data);
        console.info('[SINAL MORTO] caso carregado de:', c);
        return true;
      }
    }

    // 5) fallback: caso de exemplo
    console.warn('[SINAL MORTO] nenhum arquivo de caso encontrado. Caminhos tentados:', tried);
    aplicarCaso(buildDemoCase());
    return false;
  }

  /* ===================== INIT ===================== */
  async function init() {
    initDom();
    loadState();
    await loadCase();
    syncControls();
    bindEvents();
    applyPreferences();

    if (state.booted) {
      if (el.boot) el.boot.style.display = 'none';
      const f = getCurrentFile();
      if (f) renderReader(f, { animate: false });
      else renderWelcome();
    } else {
      playBoot();
    }

    if (state.countdownStart && state.countdownSeen) startCountdown();
    if (state.speedrun) startSpeedrunTimer();
  }

  document.addEventListener('DOMContentLoaded', init);
})();