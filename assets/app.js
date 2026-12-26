/* 破壁者 · DVWA 攻防闯关录 —— 应用逻辑 */
(function () {
  'use strict';

  const DATA = window.GAME_DATA;
  const STAGES = DATA.stages;
  const STAGE_MAP = Object.fromEntries(STAGES.map(s => [s.id, s]));
  const REGION_MAP = Object.fromEntries(DATA.regions.map(r => [r.id, r]));
  const STORAGE_KEY = DATA.meta.storageKey;
  const STEP_KEYS = ['recon', 'exploit', 'defense'];
  const STEP_META = {
    recon: { label: '情报研判', en: 'RECON', short: '情报', xp: DATA.meta.stepXp.recon },
    exploit: { label: '实战破防', en: 'EXPLOIT', short: '破防', xp: DATA.meta.stepXp.exploit },
    defense: { label: '加固防线', en: 'DEFENSE', short: '加固', xp: DATA.meta.stepXp.defense }
  };
  const RANK_GLYPHS = ['见', '行', '译', '卫', '师'];
  const COACH = window.GAME_COACH || {};
  const ROOM_SESSION_KEY = 'dvwa_breaker_room_v1';
  const ROOM_POLL_MS = 1200;
  const ROOM_MAX_PLAYERS = 6;

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }
  const escapeAttr = escapeHtml;

  function icon(name, cls) {
    return `<svg class="icon${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  }

  /* ---------- MD5（用于 JS 关卡的真实 token 计算） ---------- */
  function md5(input) {
    const bytes = new TextEncoder().encode(input);
    const len = bytes.length;
    const padded = new Uint8Array((((len + 8) >> 6) + 1) << 6);
    padded.set(bytes);
    padded[len] = 0x80;
    const view = new DataView(padded.buffer);
    const bitLen = len * 8;
    view.setUint32(padded.length - 8, bitLen >>> 0, true);
    view.setUint32(padded.length - 4, Math.floor(bitLen / 0x100000000), true);
    const shifts = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
      5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
      4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
      6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
    const K = new Uint32Array(64);
    for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296);
    let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
    for (let offset = 0; offset < padded.length; offset += 64) {
      const M = new Uint32Array(16);
      for (let i = 0; i < 16; i++) M[i] = view.getUint32(offset + i * 4, true);
      let A = a0, B = b0, C = c0, D = d0;
      for (let i = 0; i < 64; i++) {
        let F, g;
        if (i < 16) { F = (B & C) | (~B & D); g = i; }
        else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
        else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
        else { F = C ^ (B | ~D); g = (7 * i) % 16; }
        F = (F + A + K[i] + M[g]) >>> 0;
        A = D; D = C; C = B;
        const s = shifts[i];
        B = (B + ((F << s) | (F >>> (32 - s)))) >>> 0;
      }
      a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
    }
    const out = new Uint8Array(16);
    const outView = new DataView(out.buffer);
    outView.setUint32(0, a0, true); outView.setUint32(4, b0, true); outView.setUint32(8, c0, true); outView.setUint32(12, d0, true);
    return Array.from(out).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  function rot13(str) {
    return str.replace(/[a-zA-Z]/g, c => String.fromCharCode((c <= 'Z' ? 90 : 122) >= (c = c.charCodeAt(0) + 13) ? c : c - 26));
  }

  /* ---------- 状态 ---------- */
  function isDoneObj(p) { return !!(p && p.recon && p.exploit && p.defense); }
  function calcGrade(p) {
    const n = STEP_KEYS.filter(k => p && p.hints && p.hints[k]).length;
    return n === 0 ? 'S' : n === 1 ? 'A' : 'B';
  }
  function blankState() { return { xp: 0, progress: {}, lastStage: null, started: false }; }
  function recalcXp(st) {
    let xp = 0;
    for (const id in st.progress) {
      const p = st.progress[id];
      if (!p) continue;
      for (const k of STEP_KEYS) if (p[k]) xp += STEP_META[k].xp;
    }
    return xp;
  }
  function loadState() {
    const base = blankState();
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (!raw || typeof raw !== 'object') return base;
      base.started = !!raw.started;
      base.lastStage = STAGE_MAP[raw.lastStage] ? raw.lastStage : null;
      if (raw.progress && typeof raw.progress === 'object') {
        for (const s of STAGES) {
          const p = raw.progress[s.id];
          if (!p) continue;
          const item = {
            recon: !!p.recon, exploit: !!p.exploit, defense: !!p.defense,
            hints: { recon: !!(p.hints && p.hints.recon), exploit: !!(p.hints && p.hints.exploit), defense: !!(p.hints && p.hints.defense) },
            grade: p.grade || null
          };
          if (isDoneObj(item)) item.grade = item.grade || calcGrade(item);
          base.progress[s.id] = item;
        }
      }
      base.xp = recalcXp(base);
    } catch (err) {
      return base;
    }
    return base;
  }
  function saveState() {
    if (roomSession) { saveRoomSession(); return; }
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (err) { /* ignore */ }
  }
  function loadRoomSession() {
    try {
      const raw = JSON.parse(localStorage.getItem(ROOM_SESSION_KEY) || 'null');
      if (!raw || typeof raw !== 'object') return null;
      if (!raw.code || !raw.playerId || !raw.token) return null;
      return {
        code: String(raw.code).toUpperCase(),
        playerId: String(raw.playerId),
        token: String(raw.token),
        name: String(raw.name || ''),
        lastEventId: Number(raw.lastEventId) || 0
      };
    } catch (err) { return null; }
  }
  function saveRoomSession() {
    if (!roomSession) return;
    try { localStorage.setItem(ROOM_SESSION_KEY, JSON.stringify(roomSession)); } catch (err) { /* ignore */ }
  }
  let state = loadState();
  let roomSession = loadRoomSession();
  let roomState = null;
  let roomOnline = false;
  let roomApiAvailable = null;
  let roomLanOrigins = [];
  let roomTimer = null;
  let roomSignature = '';
  let teamModalReq = 0;
  let ui = { view: 'map', stageId: null, step: null, codexFilter: 'all', modal: null };
  let coachState = { open: false, tab: 'steps', level: 0, lastWrong: null };

  function getProgress(id) {
    if (!state.progress[id]) {
      state.progress[id] = { recon: false, exploit: false, defense: false, hints: { recon: false, exploit: false, defense: false }, grade: null };
    }
    return state.progress[id];
  }
  function isStageDone(id) { return isDoneObj(state.progress[id]); }
  function stageDoneCount() { return STAGES.filter(s => isStageDone(s.id)).length; }
  function allDone() { return STAGES.every(s => isStageDone(s.id)); }
  function firstIncomplete() { return STAGES.find(s => !isStageDone(s.id)) || null; }
  function nextStageAfter(id) {
    const idx = STAGES.findIndex(s => s.id === id);
    return idx >= 0 && idx + 1 < STAGES.length ? STAGES[idx + 1] : null;
  }
  function rankIndex(xp) {
    let idx = 0;
    DATA.ranks.forEach((r, i) => { if (xp >= r.min) idx = i; });
    return idx;
  }

  const viewMap = $('#view-map');
  const viewStage = $('#view-stage');
  const viewCodex = $('#view-codex');
  const viewPath = $('#view-path');
  const modalRoot = $('#modalRoot');
  const toastEl = $('#toast');
  let toastTimer = null;
  function showToast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-show'), 2400);
  }
  function copyText(text, okMsg) {
    const done = () => showToast(okMsg || '已复制到剪贴板');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else fallbackCopy(text, done);
  }
  function fallbackCopy(text, done) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch (err) { showToast('复制失败，请手动选择文本'); }
    document.body.removeChild(ta);
  }

  function updateTopbar() {
    state.xp = recalcXp(state);
    const xpEl = $('#xpValue'); if (xpEl) xpEl.textContent = state.xp;
    const cEl = $('#navCodexCount'); if (cEl) cEl.textContent = `${stageDoneCount()}/${STAGES.length}`;
    updateRoomButton();
  }
  function updateNav() {
    $$('.nav-link').forEach(btn => {
      const target = btn.dataset.nav;
      const active = (target === 'map' && ui.view === 'map') || (target === 'codex' && ui.view === 'codex') || (target === 'path' && ui.view === 'path');
      btn.classList.toggle('is-active', active);
    });
  }
  function setView(name) {
    ui.view = name;
    viewMap.hidden = name !== 'map';
    viewStage.hidden = name !== 'stage';
    viewCodex.hidden = name !== 'codex';
    if (viewPath) viewPath.hidden = name !== 'path';
    updateNav();
  }

  /* ---------- 序章 ---------- */
  function dismissIntro() {
    state.started = true; saveState();
    const intro = $('#intro');
    if (intro) { intro.classList.add('is-hidden'); intro.setAttribute('aria-hidden', 'true'); }
  }
  function initIntro() {
    const intro = $('#intro');
    if (!intro) return;
    if (state.started) { intro.classList.add('is-hidden'); intro.setAttribute('aria-hidden', 'true'); }
    $('#introStart').addEventListener('click', () => {
      dismissIntro();
      const next = firstIncomplete();
      if (next) openStage(next.id); else openStage(STAGES[STAGES.length - 1].id);
    });
    $('#introMap').addEventListener('click', () => { dismissIntro(); showMap(); });
  }

  /* ---------- 虚拟向导语音欢迎 ---------- */
  const GUIDE_GREET_TEXT = '欢迎，伟大的探险者，请开始你的征程。';
  const GUIDE_GREET_KEY = 'dvwa_guide_greeted_v1';
  let guideSpeechSeq = 0;
  let guideSpeakTimer = null;
  let guideGreetingStarted = false;
  let guideLastSpeakAt = 0;

  function markGuideGreeted() {
    guideGreetingStarted = true;
    try { sessionStorage.setItem(GUIDE_GREET_KEY, '1'); } catch (err) {}
  }

  function setGuideSpeaking(on) {
    document.body.classList.toggle('guide-speaking', !!on);
    $$('.guide-voice-btn').forEach(btn => btn.classList.toggle('is-speaking', !!on));
  }
  function pickGuideVoice() {
    const synth = window.speechSynthesis;
    if (!synth || typeof synth.getVoices !== 'function') return null;
    const zh = (synth.getVoices() || []).filter(v => /^zh([-_]|$)/i.test(v.lang || ''));
    if (!zh.length) return null;
    const score = v => {
      let n = 0;
      const name = String(v.name || '').toLowerCase();
      if (/^zh[-_]cn/i.test(v.lang || '')) n += 5;
      if (/xiaoxiao|xiaoyi|huihui|yaoyao|tingting|meijia|female|女/i.test(name)) n += 2;
      if (v.localService) n += 1;
      return n;
    };
    return zh.slice().sort((a, b) => score(b) - score(a))[0] || null;
  }
  function speakGuideWelcome(notify = true) {
    const synth = window.speechSynthesis;
    const Utter = window.SpeechSynthesisUtterance;
    if (!synth || !Utter) {
      if (notify) showToast('当前浏览器不支持虚拟人物语音，请使用 Chrome 或 Edge 打开');
      return;
    }
    const now = Date.now();
    if (now - guideLastSpeakAt < 350) return;
    guideLastSpeakAt = now;
    try {
      synth.cancel();
      const seq = ++guideSpeechSeq;
      const utter = new Utter(GUIDE_GREET_TEXT);
      utter.lang = 'zh-CN';
      utter.rate = 0.92;
      utter.pitch = 1.08;
      utter.volume = 1;
      const voice = pickGuideVoice();
      if (voice) utter.voice = voice;
      const finish = () => {
        if (seq !== guideSpeechSeq) return;
        clearTimeout(guideSpeakTimer);
        setGuideSpeaking(false);
      };
      utter.onstart = () => { if (seq === guideSpeechSeq) markGuideGreeted(); };
      utter.onend = finish;
      utter.onerror = finish;
      synth.speak(utter);
      setGuideSpeaking(true);
      clearTimeout(guideSpeakTimer);
      guideSpeakTimer = setTimeout(finish, 9000);
      // 若浏览器拦截了自动播报（尚未真正开始说话），恢复界面并在玩家首次交互时再播报
      setTimeout(() => {
        if (seq !== guideSpeechSeq) return;
        if (synth.speaking || synth.pending) { markGuideGreeted(); return; }
        clearTimeout(guideSpeakTimer);
        setGuideSpeaking(false);
      }, 450);
    } catch (err) {
      setGuideSpeaking(false);
      if (notify) showToast('语音播报启动失败，请点击向导重试');
    }
  }
  function initVoiceGuide() {
    if (window.speechSynthesis && typeof window.speechSynthesis.getVoices === 'function') {
      window.speechSynthesis.getVoices();
      if (typeof window.speechSynthesis.addEventListener === 'function') {
        window.speechSynthesis.addEventListener('voiceschanged', () => {});
      }
    }
    document.addEventListener('click', (event) => {
      const btn = event.target && event.target.closest ? event.target.closest('[data-guide-speak]') : null;
      if (!btn) return;
      speakGuideWelcome(true);
    });
    let greeted = false;
    try { greeted = sessionStorage.getItem(GUIDE_GREET_KEY) === '1'; } catch (err) {}
    if (greeted) return;
    const tryGreet = () => {
      if (guideGreetingStarted) return;
      const intro = $('#intro');
      const introVisible = intro && !intro.classList.contains('is-hidden');
      if (introVisible) { speakGuideWelcome(false); return; }
      if (ui.view === 'map' && !ui.modal) speakGuideWelcome(false);
    };
    setTimeout(tryGreet, 700);
    // 浏览器通常禁止无交互自动播报：把玩家第一次点击或按键作为播报时机
    const onFirstGesture = (event) => {
      if (guideGreetingStarted) return;
      if (event && event.target && event.target.closest && event.target.closest('[data-guide-speak]')) return;
      if (ui.modal) return;
      tryGreet();
    };
    document.addEventListener('pointerdown', onFirstGesture, true);
    document.addEventListener('keydown', onFirstGesture, true);
  }

  /* ---------- 侦探剧情辅助 ---------- */
  const STORY = window.GAME_STORY || {};
  function caseInfo(id) { return (STORY.cases && STORY.cases[id]) || { codename: '未命名卷宗', hook: '', steps: {}, close: '' }; }
  function chapterInfo(id) { return (STORY.chapters && STORY.chapters[id]) || {}; }
  function stepStory(key) { return (STORY.steps && STORY.steps[key]) || { role: '', hook: '' }; }
  function labInfo(id) {
    const all = window.GAME_DVWA_LAB || {};
    const base = STAGE_MAP[id] || {};
    const fallback = { module: base.cn || 'DVWA 模块', path: base.source || '', level: 'Low → Impossible', task: '', checks: [], observe: (all.setup && all.setup.defaultReset) || '' };
    return Object.assign(fallback, (all.cases && all.cases[id]) || {});
  }

  /* ---------- 地图页 ---------- */
  function pipsHTML(id) {
    const p = state.progress[id];
    return STEP_KEYS.map(k => `<span class="pip${p && p[k] ? ' is-done' : ''}"><i class="pip-dot"></i>${STEP_META[k].short}</span>`).join('');
  }
  function renderDetectiveBoard(next, doneCount) {
    const board = STORY.board || {};
    const nextCase = next ? caseInfo(next.id) : null;
    const ch = next ? chapterInfo(next.region) : null;
    return `<section class="detective-board" aria-label="侦探手记">
      <div class="detective-board-copy">
        <span class="detective-badge">${icon('code')}${escapeHtml(STORY.mode || 'DETECTIVE MODE · 侦探模式')}</span>
        <h2>${escapeHtml(board.title || '侦探手记 · 雾港档案')}</h2>
        <p>${next
          ? `下一份待查卷宗是 <strong>CASE ${escapeHtml(next.no)}「${escapeHtml(nextCase.codename)}」</strong>：${escapeHtml(nextCase.hook)}`
          : escapeHtml(board.allDone || '')}</p>
      </div>
      <div class="detective-board-meta">
        <div><small>当前卷宗</small><strong>${next ? `CASE ${escapeHtml(next.no)} · ${escapeHtml(next.cn)}` : '十九卷已结'}</strong></div>
        <div><small>故事章节</small><strong>${next ? escapeHtml((ch && ch.title) || '未命名章节') : '终章 · 卷宗归一'}</strong></div>
        <div><small>结案进度</small><strong>${doneCount} / ${STAGES.length}</strong></div>
      </div>
    </section>`;
  }
  function renderMap() {
    state.xp = recalcXp(state);
    const doneCount = stageDoneCount();
    const pct = Math.round((doneCount / STAGES.length) * 100);
    const rIdx = rankIndex(state.xp);
    const rank = DATA.ranks[rIdx];
    const next = firstIncomplete();
    const last = state.lastStage ? STAGE_MAP[state.lastStage] : null;
    const continueStage = (last && !isStageDone(last.id) && state.started) ? last : next;
    const circ = 2 * Math.PI * 26;
    const ringOffset = circ * (1 - pct / 100);

    const nextCase = next ? caseInfo(next.id) : null;
    const passNext = next
      ? `<button class="next-row" type="button" data-open-stage="${next.id}">
           <span><small>NEXT CASE · 下一份卷宗</small><strong>${escapeHtml(next.no)} · ${escapeHtml(next.cn)}「${escapeHtml(nextCase.codename)}」</strong></span>${icon('arrow')}
         </button>`
      : `<button class="next-row" type="button" data-modal-action="ending">
           <span><small>ALL CLOSED · 十九卷归一</small><strong>领取「安全架构师」结案凭证</strong></span>${icon('arrow')}
         </button>`;

    const regionsHTML = DATA.regions.map(region => {
      const stages = STAGES.filter(s => s.region === region.id);
      const doneInRegion = stages.filter(s => isStageDone(s.id)).length;
      const regionPct = Math.round((doneInRegion / stages.length) * 100);
      const cards = stages.map((s, i) => {
        const done = isStageDone(s.id);
        const p = state.progress[s.id];
        const isNext = next && next.id === s.id;
        const grade = done ? (p.grade || calcGrade(p)) : '';
        const cs = caseInfo(s.id);
        return `<button class="stage-card${done ? ' is-done' : ''}${isNext ? ' is-next' : ''}" type="button" data-open-stage="${s.id}" style="--accent:${region.accent};--accent-rgb:${region.accentRgb};--i:${i}" aria-label="翻开卷宗 ${s.no} ${escapeAttr(s.cn)}：${escapeAttr(cs.codename)}">
          <div class="stage-card-top">
            <span class="stage-no">CASE ${s.no}</span>
            <span class="stage-cwe">${escapeHtml(s.cwe)}</span>
          </div>
          <div class="stage-glyph">${escapeHtml(s.glyph)}</div>
          <h3>${escapeHtml(s.cn)}</h3>
          <p class="stage-en">${escapeHtml(s.en)}</p>
          <p class="stage-case-name">卷宗 · ${escapeHtml(cs.codename)}</p>
          <p class="stage-tagline">${escapeHtml(s.tagline)}</p>
          <div class="stage-pips">${pipsHTML(s.id)}</div>
          <div class="stage-foot">
            <span>四层线索 · ${done ? '评级 ' + grade : '3 幕侦查'}</span>
            <span class="stage-enter">${done ? '回顾' : '翻卷'} ${icon('arrow')}</span>
          </div>
          ${done ? `<span class="stage-stamp">已结案</span>` : isNext ? `<span class="stage-next-flag"><i></i>待查卷宗</span>` : ''}
        </button>`;
      }).join('');
      const ch = chapterInfo(region.id);
      return `<section class="region" style="--accent:${region.accent};--accent-rgb:${region.accentRgb}">
        <aside class="region-rail">
          <span class="region-no">DOSSIER ${region.no}</span>
          <div class="region-glyph">${escapeHtml(region.glyph)}</div>
          <p class="region-en">${escapeHtml(region.en)}</p>
          <h2 class="region-name">${escapeHtml(region.name)}</h2>
          ${ch.title ? `<p class="region-chapter-title">${escapeHtml(ch.title)}</p>` : ''}
          <p class="region-motto">${escapeHtml(region.motto)}</p>
          <p class="region-desc">${escapeHtml(region.desc)}</p>
          ${ch.hook ? `<p class="region-case-note">${icon('book')}<span>${escapeHtml(ch.hook)}</span></p>` : ''}
          <div class="region-progress" aria-label="区域进度">
            <div class="region-progress-top"><span>结案进度</span><strong>${doneInRegion} / ${stages.length}</strong></div>
            <div class="bar"><span style="width:${regionPct}%"></span></div>
          </div>
        </aside>
        <div class="region-stages">${cards}</div>
      </section>`;
    }).join('');

    viewMap.innerHTML = `
      <div id="roomBanner">${roomBannerHTML()}</div>
      <section class="map-hero">
        <div class="hero-copy">
          <p class="eyebrow"><span class="eyebrow-line"></span>${escapeHtml(STORY.hero && STORY.hero.eyebrow || 'DETECTIVE MODE · 侦探模式')}</p>
          <div class="hero-guide">
            <button class="guide-voice-btn guide-voice-btn-sm" type="button" data-guide-speak aria-label="播放虚拟向导欢迎语音" title="点击向导，听她说欢迎语">
              <span class="guide-portrait">
                <svg class="guide-avatar-svg" viewBox="0 0 120 120" aria-hidden="true"><use href="#i-guide"/></svg>
                <span class="guide-mic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18V6L7.5 9.5H4z"/><path d="M15.5 9a4.2 4.2 0 010 6M18 6.5a8 8 0 010 11"/></svg></span>
              </span>
              <span class="guide-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
            </button>
            <span class="sr-only">欢迎，伟大的探险者，请开始你的征程。</span>
          </div>
          <h1>${STORY.hero && STORY.hero.title || '十九份卷宗，<br>等一位<span class="accent-word">侦探</span>落笔。'}</h1>
          <p class="hero-lead">${escapeHtml(STORY.hero && STORY.hero.lead || '')}</p>
          ${STORY.hero && STORY.hero.note ? `<p class="hero-story-note">${icon('book')}${escapeHtml(STORY.hero.note)}</p>` : ''}
          <div class="hero-actions">
            ${continueStage ? `<button class="btn btn-primary" type="button" data-open-stage="${continueStage.id}">${state.started ? '继续查案' : '翻开第一案'} · ${escapeHtml(continueStage.cn)} ${icon('arrow')}</button>` : `<button class="btn btn-primary" type="button" data-modal-action="ending">领取结案凭证 ${icon('arrow')}</button>`}
            <button class="btn btn-ghost" type="button" data-nav="codex">${icon('book')}翻阅证物图鉴</button>
            <button class="btn btn-ghost" type="button" data-nav="path">${icon('play')}学习路径与视频</button>
          </div>
        </div>
        <aside class="hero-pass" aria-label="侦探档案">
          <div class="pass-head">
            <div class="rank-seal" aria-hidden="true"><span>${RANK_GLYPHS[rIdx]}</span></div>
            <div class="rank-info">
              <span class="rank-en">${escapeHtml(rank.en)}</span>
              <h3 class="rank-name">${escapeHtml(rank.name)}</h3>
              <p class="rank-desc">${escapeHtml(rank.desc)}</p>
            </div>
            <div class="pass-ring" aria-label="总进度 ${pct}%">
              <svg viewBox="0 0 62 62"><circle class="ring-bg" cx="31" cy="31" r="26"/><circle class="ring-fg" cx="31" cy="31" r="26" stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${ringOffset.toFixed(2)}"/></svg>
              <span>${pct}%</span>
            </div>
          </div>
          <div class="pass-stats">
            <div class="pass-stat"><span>已结卷宗</span><strong>${doneCount}<small>/ ${STAGES.length}</small></strong></div>
            <div class="pass-stat"><span>证物符文</span><strong>${doneCount}<small>/ ${STAGES.length}</small></strong></div>
            <div class="pass-stat"><span>累计符文</span><strong>${state.xp}<small>/ 1900</small></strong></div>
          </div>
          ${passNext}
        </aside>
      </section>
      ${renderDetectiveBoard(next, doneCount)}
      <div class="regions">${regionsHTML}</div>`;
  }

  function showMap() {
    ui.view = 'map'; ui.stageId = null; ui.step = null;
    renderMap(); setView('map'); updateTopbar();
    window.scrollTo(0, 0);
  }

  /* ---------- 关卡页 ---------- */
  function defaultStepFor(id) {
    const p = getProgress(id);
    if (!p.recon) return 'recon';
    if (!p.exploit) return 'exploit';
    if (!p.defense) return 'defense';
    return 'recon';
  }
  function stepUnlocked(id, step) {
    const p = getProgress(id);
    if (step === 'recon') return true;
    if (step === 'exploit') return !!p.recon;
    return !!p.exploit;
  }
  function resolveStep(id, requested) {
    if (requested && STEP_KEYS.includes(requested) && stepUnlocked(id, requested)) return requested;
    return defaultStepFor(id);
  }
  function openStage(id, step) {
    const s = STAGE_MAP[id];
    if (!s) return showMap();
    ui.stageId = id;
    ui.step = resolveStep(id, step);
    state.lastStage = id;
    saveState();
    renderStage();
    setView('stage');
    window.scrollTo(0, 0);
  }

  function guideHTML(s) {
    const levels = [['low', 'LOW', '初见'], ['medium', 'MED', '进阶'], ['high', 'HIGH', '高手'], ['impossible', 'IMP', '无解']];
    return levels.map(([key, badge], i) => {
      const g = s.guide[key];
      return `<div class="guide-item${i === 0 ? ' is-open' : ''}" data-level="${key}">
        <button class="guide-head" type="button" data-guide-toggle aria-expanded="${i === 0}">
          <span class="guide-badge">${badge}</span>
          <span class="guide-title">${escapeHtml(g.title)}</span>
          ${icon('chevron', 'guide-chevron')}
        </button>
        <div class="guide-body">
          <p class="guide-idea">${escapeHtml(g.idea)}</p>
          ${g.payload ? `<div class="payload-box">${escapeHtml(g.payload)}<button class="copy-btn" type="button" data-copy="${escapeAttr(g.payload)}" aria-label="复制 payload 提示" title="复制">${icon('copy')}</button></div>` : ''}
          ${g.code ? `<pre class="code-block"><code>${escapeHtml(g.code)}</code></pre>` : ''}
          <p class="guide-note">${escapeHtml(g.note)}</p>
        </div>
      </div>`;
    }).join('');
  }

  function runePanelInner(s, unlocked) {
    const glyph = unlocked ? escapeHtml(s.rune.glyph) : icon('lock');
    return `<div class="side-title"><h3>${icon('shield')}防御符文</h3><small>${unlocked ? 'COLLECTED' : 'LOCKED'}</small></div>
      <div class="rune-head">
        <div class="rune-glyph${unlocked ? '' : ' is-locked'}">${glyph}</div>
        <div>
          <h4 class="rune-name">${unlocked ? escapeHtml(s.rune.name) : '尚未点亮的符文'}</h4>
          <span class="rune-en">${unlocked ? escapeHtml(s.rune.en) : 'COMPLETE ALL 3 TRIALS'}</span>
        </div>
      </div>
      ${unlocked
        ? `<p class="rune-principle">${escapeHtml(s.rune.principle)}</p><pre class="rune-code">${escapeHtml(s.rune.code)}</pre>`
        : `<p class="rune-locked-note">完成本关的三步试炼后点亮。通关时，这枚符文会自动收录进「防御图鉴」。</p>`}`;
  }
  function updateRunePanel(s) {
    const panel = $('#runePanel');
    if (!panel) return;
    const done = isStageDone(s.id);
    panel.classList.toggle('is-unlocked', done);
    panel.classList.toggle('is-locked', !done);
    panel.innerHTML = runePanelInner(s, done);
  }
  function updateStepperUI(s) {
    const p = getProgress(s.id);
    $$('.stepper-btn', viewStage).forEach(btn => {
      const k = btn.dataset.step;
      const done = !!p[k];
      btn.disabled = !stepUnlocked(s.id, k);
      btn.classList.toggle('is-done', done);
      const stateEl = btn.querySelector('.step-state');
      if (stateEl) stateEl.innerHTML = done ? `${icon('check')}已完成` : '';
    });
  }

  function renderStage() {
    const s = STAGE_MAP[ui.stageId];
    if (!s) return showMap();
    const r = REGION_MAP[s.region];
    const p = getProgress(s.id);
    const step = ui.step;
    const idx = STAGES.findIndex(x => x.id === s.id);
    const prev = STAGES[idx - 1] || null;
    const next = STAGES[idx + 1] || null;
    const done = isDoneObj(p);
    viewStage.style.setProperty('--accent', r.accent);
    viewStage.style.setProperty('--accent-rgb', r.accentRgb);

    const stepperHTML = STEP_KEYS.map((k, i) => {
      const meta = STEP_META[k];
      const unlocked = stepUnlocked(s.id, k);
      const doneStep = !!p[k];
      return `<button class="stepper-btn${k === step ? ' is-active' : ''}${doneStep ? ' is-done' : ''}" type="button" data-step="${k}" ${unlocked ? '' : 'disabled'} aria-current="${k === step ? 'step' : 'false'}">
        <span class="step-idx"><span>0${i + 1} · ${meta.en}</span><span class="step-state">${doneStep ? icon('check') + '已完成' : ''}</span></span>
        <span class="step-name">${meta.label}</span>
        <span class="step-xp">+${meta.xp} 符文</span>
      </button>`;
    }).join('');

    const cs = caseInfo(s.id);
    viewStage.innerHTML = `<div class="stage-shell">
      <div class="stage-topline">
        <button class="back-link" type="button" data-nav="map">${icon('arrow')}返回案件地图</button>
        <span class="crumbs">${escapeHtml(r.name)} / <strong>CASE ${s.no} · ${escapeHtml(s.cn)}</strong></span>
      </div>

      <header class="stage-head">
        <div class="stage-head-main">
          <div class="stage-glyph stage-glyph-lg">${escapeHtml(s.glyph)}</div>
          <div>
            <p class="eyebrow">CASE ${s.no} · ${escapeHtml(r.name)} · ${escapeHtml(s.en)}</p>
            <h1>${escapeHtml(s.cn)}<span>${escapeHtml(s.en)}</span></h1>
            <p class="stage-story">${escapeHtml(s.story)}</p>
          </div>
        </div>
        <div class="stage-head-meta">
          <span class="meta-chip"><strong>${escapeHtml(s.cwe)}</strong></span>
          <span class="meta-chip"><strong>${escapeHtml(s.owasp)}</strong></span>
          <span class="meta-chip is-objective"><strong>目标</strong> ${escapeHtml(s.objective)}</span>
        </div>
      </header>

      <section class="case-brief" aria-label="侦探卷宗">
        <div class="case-brief-head">
          <span class="case-brief-tag">${icon('book')}DETECTIVE FILE · CASE ${s.no}</span>
          <span class="case-brief-state${done ? ' is-closed' : ''}"><i></i>${done ? '已结案' : '侦查中'}</span>
        </div>
        <h2 class="case-brief-title">卷宗「${escapeHtml(cs.codename)}」</h2>
        <p class="case-brief-hook">${escapeHtml(cs.hook)}</p>
      </section>

      ${caseLearnDockHTML(s)}

      <div class="stage-grid">
        <section class="trial-panel" aria-label="三步侦查">
          <div class="stepper" role="tablist" aria-label="三步侦查">${stepperHTML}</div>
          <div id="stepContent" class="step-content"></div>
        </section>

        <aside class="stage-aside">
          <section class="dossier">
            <div class="side-title"><h3>${icon('map')}案件卷宗</h3><small>DOSSIER CASE ${s.no}</small></div>
            <div class="dossier-list">
              <div class="dossier-row"><span>痕迹来源</span><strong><code>${escapeHtml(s.source)}</code></strong></div>
              <div class="dossier-row"><span>侦查目标</span><strong>${escapeHtml(s.objective)}</strong></div>
              <div class="dossier-row"><span>四层线索</span><strong>Low → Medium → High → Impossible，右侧可逐层展开</strong></div>
              <div class="dossier-row"><span>结案评级</span><strong id="dossierGrade">${done ? `已通关 · 评级 ${escapeHtml(p.grade || calcGrade(p))}` : '完成三步后结算：无求助 S · 1 步求助 A · 2 步及以上 B'}</strong></div>
              <div class="dossier-row" id="dossierTeamRow" ${roomSession ? '' : 'hidden'}><span>联机小队</span><strong id="dossierTeam">${roomSession && roomState ? escapeHtml(roomDossierText()) : ''}</strong></div>
            </div>
          </section>

          <section class="real-lab-panel" aria-label="真实靶场对照">
            <div class="side-title"><h3>${icon('code')}真实靶场对照</h3><small>REAL DVWA LAB</small></div>
            <p class="real-lab-lead">想亲手在真实 DVWA 里复现本卷？在本地隔离环境启动靶场后，对照右侧四层攻略练习。</p>
            <div class="real-lab-meta">
              <div><small>DVWA 模块</small><strong>${escapeHtml(labInfo(s.id).module)}</strong></div>
              <div><small>建议层级</small><strong>${escapeHtml(labInfo(s.id).level)}</strong></div>
            </div>
            <code class="real-lab-path">${escapeHtml(labInfo(s.id).path)}</code>
            <button class="btn btn-ghost btn-small btn-block" type="button" data-modal-action="real-lab" data-stage-id="${s.id}">${icon('book')}查看对照练习与安全须知</button>
            <p class="real-lab-safe">${icon('shield')}仅限本机或获授权靶场；本页不会连接真实目标。</p>
          </section>

          <section class="guide-panel">
            <div class="side-title"><h3>${icon('book')}四层攻略</h3><small>DVWA SOURCE WALKTHROUGH</small></div>
            <div class="guide-list">${guideHTML(s)}</div>
          </section>

          <section id="runePanel" class="rune-panel ${done ? 'is-unlocked' : 'is-locked'}">
            ${runePanelInner(s, done)}
          </section>
        </aside>
      </div>

      <nav class="stage-nav" aria-label="卷宗切换">
        ${prev ? `<button class="stage-nav-btn" type="button" data-open-stage="${prev.id}"><small>← 上一份卷宗 · CASE ${prev.no}</small><strong>${escapeHtml(prev.cn)}</strong></button>` : '<span></span>'}
        ${next ? `<button class="stage-nav-btn is-next" type="button" data-open-stage="${next.id}"><small>下一份卷宗 · CASE ${next.no} →</small><strong>${escapeHtml(next.cn)}</strong></button>` : ''}
      </nav>
    </div>`;

    renderStepInto(s, step);
  }

  function traceBlock(s) {
    return `<div class="trace-block">
      <div class="trace-label">${icon('code')}现场痕迹 · ${escapeHtml(s.source)}</div>
      <pre class="code-block"><code>${escapeHtml(s.guide.low.code)}</code></pre>
    </div>`;
  }

  function renderQuizHTML(s, stepKey, solved) {
    const q = s[stepKey];
    const optionsHTML = q.options.map((opt, i) => {
      const cls = solved ? (i === q.answer ? ' is-correct' : ' is-dim') : '';
      return `<button class="option-card${cls}" type="button" data-option="${i}" ${solved ? 'disabled' : ''}>
        <span class="option-key">${'ABCD'[i]}</span>
        <span class="option-body">${escapeHtml(opt)}</span>
      </button>`;
    }).join('');
    return `<div class="options" id="quizOptions" role="group" aria-label="选项">${optionsHTML}</div>
      <div class="quiz-actions" id="quizActions" ${solved ? 'hidden' : ''}>
        <button class="btn btn-primary" type="button" id="quizSubmit">提交判断 ${icon('arrow')}</button>
        <span class="mini-note" style="margin:0">选出最准确的一项</span>
      </div>
      <div id="quizFeedback">${solved ? feedbackHTML(true, q.explain, stepKey === 'defense' ? '判断正确 · 防线成立' : '判断正确 · 情报确认') : ''}</div>`;
  }

  function feedbackHTML(ok, text, title, kind) {
    const cls = ok ? '' : (kind === 'warn' ? ' is-warn' : ' is-err');
    return `<div class="feedback${cls}"><strong>${escapeHtml(title)}</strong>${escapeHtml(text)}</div>`;
  }

  function renderStepInto(s, stepKey) {
    const p = getProgress(s.id);
    const meta = STEP_META[stepKey];
    const solved = !!p[stepKey];
    const hintUsed = !!(p.hints && p.hints[stepKey]);
    const coach = getCoach(s, stepKey);
    const stepNum = STEP_KEYS.indexOf(stepKey) + 1;
    coachState = { open: false, tab: 'steps', level: 0, lastWrong: null };
    const headings = {
      recon: '勘查现场 · 先看懂它为什么坏',
      exploit: '还原手法 · 亲手完成一次破防',
      defense: '设伏结案 · 为这处裂隙补上防线'
    };
    const cs = caseInfo(s.id);
    const ss = stepStory(stepKey);
    const caseNote = (cs.steps && cs.steps[stepKey]) || ss.hook || '';
    let bodyHTML = '';
    if (stepKey === 'recon' || stepKey === 'defense') bodyHTML = renderQuizHTML(s, stepKey, solved);
    else bodyHTML = renderExploitHTML(s, solved);
    const introLine = solved
      ? '本步已完成：可打开「新手求助」回顾提示思路与常见错误，不会影响已结算评级。'
      : '卡住了？点右上角「新手求助」申请 提示步骤 · 分析问题 · 错误原因。求助不影响通关与符文；无求助评 S，1 步求助评 A，2 步及以上评 B。';

    const content = $('#stepContent');
    content.innerHTML = `
      <div class="step-head">
        <div>
          <p class="step-kicker">STEP 0${stepNum} / ${meta.en} · ${meta.label} · +${meta.xp} 符文</p>
          <h2>${headings[stepKey]}</h2>
        </div>
        <button class="hint-btn coach-toggle-btn${hintUsed ? ' is-used' : ''}" type="button" data-coach-toggle aria-expanded="false" aria-controls="coachPanel">
          ${icon('hint')}<span>新手求助</span><i class="coach-dot" ${hintUsed ? '' : 'hidden'} aria-hidden="true"></i>
        </button>
      </div>
      <div class="step-case-note">
        <span class="case-note-label">${icon('book')}侦探手记 · ${escapeHtml(ss.role || meta.label)}</span>
        <p>${escapeHtml(caseNote)}</p>
      </div>
      <p class="step-brief">${escapeHtml(stepKey === 'exploit' ? s.exploit.brief : s[stepKey].q)}</p>
      <p class="coach-intro">${introLine}</p>
      <section class="coach-panel" id="coachPanel" aria-label="新手求助" hidden>
        <div class="coach-panel-head">
          <div class="coach-panel-title"><span class="coach-tag">NOVICE ASSIST</span><strong>这一步，我陪你拆开看</strong></div>
          <button class="coach-close" type="button" data-coach-toggle aria-label="收起新手求助">${icon('close')}</button>
        </div>
        <div class="coach-tabs" role="tablist" aria-label="求助类型">
          <button class="coach-tab is-active" type="button" role="tab" aria-selected="true" data-coach-tab="steps">${icon('hint')}提示步骤</button>
          <button class="coach-tab" type="button" role="tab" aria-selected="false" data-coach-tab="analysis">${icon('code')}分析问题</button>
          <button class="coach-tab" type="button" role="tab" aria-selected="false" data-coach-tab="errors">${icon('shield')}错误原因</button>
        </div>
        <div class="coach-pane" data-coach-pane="steps" role="tabpanel">
          <p class="coach-tip">先自己想一想；需要时再逐步申请。三步分别是「找方向 → 动手做 → 核对要点」，每展开一步都会记为本步已求助。</p>
          <div class="coach-steps" id="coachSteps" aria-live="polite"></div>
          <button class="btn btn-primary btn-small coach-next" type="button" data-coach-next></button>
          <button class="coach-learn-entry" type="button" data-modal-action="case-learning" data-stage-id="${s.id}">${icon('book')}还是不会？打开本卷学习路径与视频 ${icon('arrow')}</button>
          <div class="coach-learn" id="coachLearn" hidden></div>
        </div>
        <div class="coach-pane" data-coach-pane="analysis" role="tabpanel" hidden>${coachAnalysisHTML(coach)}</div>
        <div class="coach-pane" data-coach-pane="errors" role="tabpanel" hidden>${coachErrorsHTML(s, stepKey)}</div>
        <p class="coach-foot coach-rule">查看「分析问题」或「错误原因」也会记为本步已求助；已完成步骤的回顾不计入求助。</p>
      </section>
      ${stepKey === 'recon' ? traceBlock(s) : ''}
      <div id="stepBody">${bodyHTML}</div>`;

    renderCoachSteps(coach);
    if (stepKey === 'recon' || stepKey === 'defense') bindQuiz(s, stepKey, solved);
    else bindExploit(s, solved);
    if (solved) appendDoneBar(s, stepKey);
  }

  function bindQuiz(s, stepKey, solved) {
    if (solved) return;
    const q = s[stepKey];
    const options = $$('#quizOptions .option-card');
    let picked = -1;
    options.forEach(btn => {
      btn.addEventListener('click', () => {
        picked = Number(btn.dataset.option);
        options.forEach(b => { b.classList.remove('is-selected', 'is-wrong'); });
        btn.classList.add('is-selected');
        const fb = $('#quizFeedback');
        if (fb && fb.querySelector('.feedback.is-err')) fb.innerHTML = '';
      });
    });
    const submit = $('#quizSubmit');
    if (!submit) return;
    submit.addEventListener('click', () => {
      if (picked < 0) {
        $('#quizFeedback').innerHTML = feedbackHTML(false, '先选择一个你认为最准确的选项，再提交判断。', '还没有选择', 'warn');
        return;
      }
      const fb = $('#quizFeedback');
      if (picked === q.answer) {
        options.forEach((b, i) => {
          b.disabled = true;
          b.classList.remove('is-selected', 'is-wrong');
          if (i === q.answer) b.classList.add('is-correct'); else b.classList.add('is-dim');
        });
        const actions = $('#quizActions'); if (actions) actions.hidden = true;
        fb.innerHTML = feedbackHTML(true, q.explain, stepKey === 'defense' ? '判断正确 · 防线成立' : '判断正确 · 情报确认');
        finishStep(s, stepKey);
      } else {
        const btn = options[picked];
        btn.classList.remove('is-wrong');
        void btn.offsetWidth;
        btn.classList.add('is-wrong');
        coachState.lastWrong = picked;
        const coach = getCoach(s, stepKey);
        const specific = coach.wrong && coach.wrong[picked];
        const tail = stepKey === 'defense'
          ? '这项措施没有触及根因，或者仍能被绕过。'
          : '这个判断还不够准确，回到「现场痕迹」看看输入最终被当成了什么。';
        fb.innerHTML = feedbackHTML(false, `${specific ? specific + ' ' : ''}${tail}`, specific ? '错误原因 · 再想想' : '再想想') +
          `<div class="feedback-actions">
            <button class="btn btn-ghost btn-small" type="button" data-coach-open="analysis">看分析问题</button>
            <button class="btn btn-ghost btn-small" type="button" data-coach-open="errors">看全部常见错误</button>
          </div>`;
        const errPane = $('[data-coach-pane="errors"]');
        if (errPane) errPane.innerHTML = coachErrorsHTML(s, stepKey);
      }
    });
  }

  /* ---------- 完成一步 / 通关 ---------- */
  function finishStep(s, stepKey) {
    const p = getProgress(s.id);
    const wasStageDone = isDoneObj(p);
    const isNew = !p[stepKey];
    if (isNew) {
      p[stepKey] = true;
      state.xp = recalcXp(state);
      saveState();
      updateTopbar();
      if (roomSession) roomComplete(s, stepKey, !!(p.hints && p.hints[stepKey]));
    }
    if (isDoneObj(p) && !p.grade) p.grade = calcGrade(p);
    const nowStageDone = isDoneObj(p);
    if (nowStageDone) saveState();
    updateStepperUI(s);
    appendDoneBar(s, stepKey);
    if (isNew) showToast(`+${STEP_META[stepKey].xp} 符文 · ${STEP_META[stepKey].label}完成`);
    if (!wasStageDone && nowStageDone) {
      updateRunePanel(s);
      setTimeout(() => {
        if (ui.view === 'stage' && ui.stageId === s.id) showStageClearModal(s);
      }, 700);
    }
  }

  function appendDoneBar(s, stepKey) {
    const content = $('#stepContent');
    if (!content) return;
    const old = $('.done-bar', content);
    if (old) old.remove();
    const p = getProgress(s.id);
    if (!p[stepKey]) return;
    const meta = STEP_META[stepKey];
    let note = `${icon('check')}本步已完成 · +${meta.xp} 符文`;
    let actions = '';
    if (stepKey === 'recon') {
      actions = `<button class="btn btn-primary btn-small" type="button" data-step="exploit">进入实战破防 ${icon('arrow')}</button>`;
    } else if (stepKey === 'exploit') {
      actions = `<button class="btn btn-primary btn-small" type="button" data-step="defense">前往加固防线 ${icon('arrow')}</button>`;
    } else {
      const next = nextStageAfter(s.id);
      actions = `<button class="btn btn-ghost btn-small" type="button" data-nav="map">返回地图</button>`;
      if (allDone()) {
        actions += `<button class="btn btn-primary btn-small" type="button" data-modal-action="ending">领取结业凭证 ${icon('arrow')}</button>`;
      } else if (next) {
        actions += `<button class="btn btn-primary btn-small" type="button" data-open-stage="${next.id}">下一关 · ${escapeHtml(next.cn)} ${icon('arrow')}</button>`;
      }
    }
    const bar = document.createElement('div');
    bar.className = 'done-bar';
    bar.innerHTML = `<span class="done-note">${note}</span><div class="done-actions">${actions}</div>`;
    content.appendChild(bar);
  }

  /* ---------- 新手求助（提示步骤 / 分析问题 / 错误原因） ---------- */
  function currentStepKey() {
    return STEP_KEYS.includes(ui.step) ? ui.step : 'recon';
  }
  function getCoach(s, stepKey) {
    const c = COACH[s.id] && COACH[s.id][stepKey];
    if (c) return c;
    const hint = stepKey === 'exploit' ? s.exploit.hint : s[stepKey].hint;
    return {
      steps: [hint || '先仔细读题干与源码，再尝试作答。'],
      analysis: ['回到题干与现场痕迹，逐一核对输入路径与关键条件。'],
      errors: ['对照题干与源码检查是否漏掉条件；需要时重新阅读本关目标。'],
      wrong: {}
    };
  }
  function coachAnalysisHTML(coach) {
    return `<p class="coach-tip">不要直接猜答案：按下面的顺序自己推一遍，把「观察点 → 判断依据 → 结论」说出来。</p>
      <ol class="coach-list">${coach.analysis.map(t => `<li>${escapeHtml(t)}</li>`).join('')}</ol>`;
  }
  function coachErrorsHTML(s, stepKey) {
    const coach = getCoach(s, stepKey);
    if (stepKey === 'exploit') {
      return `<p class="coach-tip">如果刚才提交失败，对照下面几条常见原因排查；改完再试一次。</p>
        <ul class="coach-error-list">${(coach.errors || []).map(t => `<li>${escapeHtml(t)}</li>`).join('')}</ul>
        <p class="coach-foot">仍然卡住？切到「分析问题」按线索重新读一遍题干与源码。</p>`;
    }
    const q = s[stepKey];
    const rows = q.options.map((opt, i) => {
      if (i === q.answer) return '';
      const picked = coachState.lastWrong === i;
      const reason = (coach.wrong && coach.wrong[i]) || '这项没有抓住根因，或把相关概念混淆了。';
      return `<div class="coach-wrong-item${picked ? ' is-picked' : ''}">
        <div class="coach-wrong-head"><span class="coach-opt-key">${'ABCD'[i]}</span><strong>选项 ${'ABCD'[i]}${picked ? ' · 你刚才选了这项' : ''}</strong></div>
        <p class="coach-wrong-opt">${escapeHtml(opt)}</p>
        <p class="coach-wrong-reason">${escapeHtml(reason)}</p>
      </div>`;
    }).join('');
    return `<p class="coach-tip">下面列出每个错误选项的常见原因；刚才选错时，反馈区会立即显示对应解释。</p>
      <div class="coach-wrong-list">${rows}</div>
      <p class="coach-foot">改正后重新提交即可；如果还不确定，先看「分析问题」再回到题干核对。</p>`;
  }
  function coachLearnHTML(s, solved) {
    const list = (window.GAME_LEARN && Array.isArray(window.GAME_LEARN[s.id])) ? window.GAME_LEARN[s.id] : [];
    if (!list.length) return '';
    const typeMeta = {
      lab: { label: '互动实验', icon: 'code' },
      doc: { label: '文档', icon: 'book' },
      video: { label: '视频', icon: 'play' }
    };
    const items = list.map(item => {
      const meta = typeMeta[item.type] || typeMeta.doc;
      return `<a class="coach-learn-item is-${escapeAttr(item.type || 'doc')}" href="${escapeAttr(item.url)}" target="_blank" rel="noopener noreferrer">
        <span class="coach-learn-badge">${icon(meta.icon)}${meta.label}</span>
        <span class="coach-learn-main"><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.source || '')}${item.note ? ' · ' + escapeHtml(item.note) : ''}</small></span>
        <span class="coach-learn-go" aria-hidden="true">↗</span>
      </a>`;
    }).join('');
    const title = solved ? '想再往深一层？看看这些可靠资料' : '看完 3 步提示还是有点模糊？去这些可靠网站补一补';
    return `<div class="coach-learn-head">${icon('book')}<div><strong>${title}</strong><small>外部链接会在新标签页打开；学完可以回到本步再试一次。</small></div></div>
      <div class="coach-learn-list">${items}</div>
      <p class="coach-learn-foot">优先选择官方文档与公开互动实验；视频仅作辅助理解，请勿在未授权目标上练习。<button class="coach-path-link" type="button" data-modal-action="case-learning" data-stage-id="${s.id}">打开本卷学习路径与视频 →</button></p>`;
  }
  function renderCoachSteps(coach) {
    const wrap = $('#coachSteps');
    if (!wrap) return;
    const labels = ['找方向', '动手做', '核对要点'];
    const total = coach.steps.length;
    const level = Math.max(0, Math.min(coachState.level || 0, total));
    wrap.innerHTML = coach.steps.map((text, i) => {
      if (i < level) {
        return `<div class="coach-step is-revealed">
          <div class="coach-step-head"><span class="coach-step-no">0${i + 1}</span><span class="coach-step-label">${labels[i] || '提示'}</span></div>
          <p>${escapeHtml(text)}</p>
        </div>`;
      }
      return `<div class="coach-step is-locked">
        <span class="coach-step-no">0${i + 1}</span><span class="coach-step-label">${labels[i] || '提示'}</span><em>待申请</em>
      </div>`;
    }).join('');
    const btn = $('[data-coach-next]');
    if (btn) {
      if (level >= total) {
        btn.disabled = true;
        btn.innerHTML = `${icon('check')}${total} 步提示已全部展开`;
      } else {
        btn.disabled = false;
        const label = level === 0 ? '申请第 1 步提示 · 先找方向' : level === 1 ? '再申请一步 · 动手做' : '最后一步 · 核对要点';
        btn.innerHTML = `${icon('hint')}${label} ${icon('arrow')}`;
      }
    }
    const learn = $('#coachLearn');
    const s = STAGE_MAP[ui.stageId];
    if (!learn || !s) return;
    const solved = !!getProgress(s.id)[currentStepKey()];
    const unlocked = level >= total || solved;
    learn.hidden = !unlocked;
    if (unlocked) learn.innerHTML = coachLearnHTML(s, solved);
  }
  function syncCoachUsedUI() {
    const s = STAGE_MAP[ui.stageId];
    if (!s) return;
    const p = getProgress(s.id);
    const used = !!(p.hints && p.hints[currentStepKey()]);
    const dot = $('.coach-toggle-btn .coach-dot');
    if (dot) dot.hidden = !used;
    const btn = $('.coach-toggle-btn');
    if (btn) btn.classList.toggle('is-used', used);
  }
  function markCoachUsed(s, stepKey) {
    const p = getProgress(s.id);
    if (p[stepKey] || p.hints[stepKey]) { syncCoachUsedUI(); return; }
    p.hints[stepKey] = true;
    saveState();
    if (roomSession) roomHint(s, stepKey);
    syncCoachUsedUI();
    showToast('已申请求助 · 本关评级最高为 A，通关与符文不受影响');
  }
  function selectCoachTab(tab, markUse = true) {
    if (!['steps', 'analysis', 'errors'].includes(tab)) tab = 'steps';
    coachState.tab = tab;
    const panel = $('#coachPanel');
    if (!panel) return;
    $$('.coach-tab', panel).forEach(btn => {
      const active = btn.dataset.coachTab === tab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    $$('.coach-pane', panel).forEach(pane => { pane.hidden = pane.dataset.coachPane !== tab; });
    if (markUse && tab !== 'steps') {
      const s = STAGE_MAP[ui.stageId];
      if (s) markCoachUsed(s, currentStepKey());
    }
  }
  function toggleCoach(force) {
    const panel = $('#coachPanel');
    if (!panel) return;
    const isOpen = typeof force === 'boolean' ? force : panel.hidden;
    coachState.open = isOpen;
    panel.hidden = !isOpen;
    const toggleBtn = $('.coach-toggle-btn');
    if (toggleBtn) toggleBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    if (isOpen) selectCoachTab(coachState.tab || 'steps', false);
  }
  function openCoach(tab) {
    const panel = $('#coachPanel');
    if (!panel) return;
    toggleCoach(true);
    selectCoachTab(tab || coachState.tab || 'steps', tab === 'analysis' || tab === 'errors');
    if (panel.scrollIntoView) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  function revealCoachStep() {
    const s = STAGE_MAP[ui.stageId];
    if (!s) return;
    const stepKey = currentStepKey();
    const coach = getCoach(s, stepKey);
    if (coachState.level >= coach.steps.length) return;
    const hadAllHints = coachState.level >= coach.steps.length;
    coachState.level += 1;
    markCoachUsed(s, stepKey);
    renderCoachSteps(coach);
    if (!hadAllHints && coachState.level >= coach.steps.length && !getProgress(s.id)[stepKey]) {
      const learn = $('#coachLearn');
      if (learn && !learn.hidden && learn.scrollIntoView) {
        setTimeout(() => learn.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 90);
      }
    }
  }

  /* ---------- 弹窗 ---------- */
  function closeModal() { modalRoot.innerHTML = ''; ui.modal = null; }
  function openRealLabModal(stageId) {
    const s = STAGE_MAP[stageId] || STAGE_MAP[ui.stageId];
    if (!s) return;
    const all = window.GAME_DVWA_LAB || {};
    const setup = all.setup || {};
    const lab = labInfo(s.id);
    const site = setup.localUrl || 'http://127.0.0.1:8081';
    ui.modal = 'real-lab';
    const checksHTML = (lab.checks || []).map((c, i) => `<li><span>${i + 1}</span><p>${escapeHtml(c)}</p></li>`).join('');
    const safetyHTML = (setup.safety || []).map(item => `<li>${escapeHtml(item)}</li>`).join('');
    const setupHTML = (setup.steps || []).map((item, i) => `<li><span>${i + 1}</span><p>${escapeHtml(item)}</p></li>`).join('');
    const cmd = setup.dockerCmd || 'docker run --rm -it -p 127.0.0.1:8081:80 vulnerables/web-dvwa';
    const repo = setup.repo || 'https://github.com/digininja/DVWA';
    modalRoot.innerHTML = `<div class="modal-backdrop" data-modal-backdrop>
      <div class="modal-card real-lab-modal" role="dialog" aria-modal="true" aria-labelledby="labTitle" tabindex="-1">
        <button class="modal-close" type="button" data-modal-action="close" aria-label="关闭">${icon('close')}</button>
        <div class="modal-kicker">REAL LAB CHECKLIST · 真实靶场对照</div>
        <h2 id="labTitle">${escapeHtml(s.cn)} · 本地 DVWA 对照练习</h2>
        <p class="modal-desc">本卷对应 DVWA 模块「${escapeHtml(lab.module)}」，源码目录为 <code>${escapeHtml(lab.path)}</code>。请先在本地隔离靶场亲手复现，再回到游戏对照右侧四层攻略。</p>
        <div class="lab-safety-banner">
          ${icon('shield')}
          <div><strong>安全边界（请先读）</strong><ul>${safetyHTML}</ul></div>
        </div>
        <div class="lab-target-row">
          <div><small>DVWA 模块</small><strong>${escapeHtml(lab.module)}</strong></div>
          <div><small>建议难度</small><strong>${escapeHtml(lab.level)}</strong></div>
          <div><small>本地访问地址</small><strong>${escapeHtml(site)}</strong></div>
        </div>
        <section class="lab-section">
          <h3>① 先在本机搭一个隔离靶场（只需一次）</h3>
          <ol class="lab-step-list">${setupHTML}</ol>
          <div class="lab-cmd"><code>${escapeHtml(cmd)}</code><button class="copy-btn" type="button" data-copy="${escapeAttr(cmd)}" data-copy-toast="本地部署命令已复制" aria-label="复制部署命令" title="复制部署命令">${icon('copy')}</button></div>
          <p class="lab-fineprint">${escapeHtml(setup.login || '默认演示账号：admin / password')}。请使用 8081 等本机端口，不要占用游戏使用的 8080，也不要暴露到公网或局域网。若 Docker 镜像拉取失败，可按官方仓库 README 用 Docker Compose 或 PHP + MySQL 本地部署。</p>
        </section>
        <section class="lab-section">
          <h3>② 本卷对照练习</h3>
          <p class="lab-task">${escapeHtml(lab.task)}</p>
          <ol class="lab-step-list">${checksHTML}</ol>
          <p class="lab-observe"><strong>观察要点</strong>${escapeHtml(lab.observe)}</p>
        </section>
        <section class="lab-section">
          <h3>③ 收尾与保护现场</h3>
          <p class="lab-reset">${escapeHtml(lab.reset || setup.defaultReset || '')}</p>
          <p class="lab-fineprint">如果当前 DVWA 版本没有该模块，请以右侧四层攻略和官方仓库为准。游戏本身不会连接、扫描或执行任何真实目标。</p>
        </section>
        <div class="modal-actions">
          <a class="btn btn-ghost btn-small" href="${escapeAttr(repo)}" target="_blank" rel="noopener noreferrer">${icon('code')}DVWA 官方仓库</a>
          <button class="btn btn-primary btn-small" type="button" data-modal-action="close">回到案件卷宗 ${icon('arrow')}</button>
        </div>
      </div>
    </div>`;
    const labDialog = modalRoot.querySelector('.real-lab-modal');
    if (labDialog) setTimeout(() => { labDialog.focus({ preventScroll: true }); labDialog.scrollTop = 0; }, 60);
  }

  function showStageClearModal(s) {
    ui.modal = 'clear';
    const p = getProgress(s.id);
    const next = nextStageAfter(s.id);
    const doneAll = allDone();
    const grade = p.grade || calcGrade(p);
    const cs = caseInfo(s.id);
    const teamNote = roomSession && roomState
      ? `<p class="modal-team-note">${icon('users')}已同步给小队「${escapeHtml(roomState.teamName)}」 · 当前在线 ${roomState.onlineCount}/${roomState.players.length} 人</p>`
      : '';
    modalRoot.innerHTML = `<div class="modal-backdrop" data-modal-backdrop>
      <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="clearTitle">
        <button class="modal-close" type="button" data-modal-action="close" aria-label="关闭">${icon('close')}</button>
        <div class="modal-kicker">CASE CLOSED · 案件告破</div>
        <div class="modal-rune">
          <div class="rune-glyph">${escapeHtml(s.rune.glyph)}</div>
          <div><h4>${escapeHtml(s.rune.name)}</h4><p>${escapeHtml(s.rune.en)} · 证物符文已收录</p></div>
        </div>
        <h2 id="clearTitle">${escapeHtml(s.cn)} · 已结案</h2>
        <p class="modal-desc">${escapeHtml(s.rune.principle)}</p>
        <p class="modal-case-close">${icon('book')}<span><strong>侦探手记</strong>${escapeHtml(cs.close)}</span></p>
        <div class="modal-stats">
          <span class="modal-stat">评级<strong>${grade}</strong></span>
          <span class="modal-stat">证物符文<strong>+100</strong></span>
          <span class="modal-stat">累计<strong>${state.xp} / 1900</strong></span>
          <span class="modal-stat">已结案<strong>${stageDoneCount()} / ${STAGES.length}</strong></span>
        </div>
        ${teamNote}
        <div class="modal-actions">
          <button class="btn btn-ghost btn-small" type="button" data-modal-action="close">留在本卷</button>
          <button class="btn btn-ghost btn-small" type="button" data-modal-action="codex">查看证物图鉴</button>
          ${doneAll
            ? `<button class="btn btn-primary btn-small" type="button" data-modal-action="ending">领取结案凭证 ${icon('arrow')}</button>`
            : next ? `<button class="btn btn-primary btn-small" type="button" data-modal-action="next-stage" data-stage-id="${next.id}">下一份卷宗 · ${escapeHtml(next.cn)} ${icon('arrow')}</button>` : ''}
        </div>
      </div>
    </div>`;
    const focusBtn = modalRoot.querySelector('.btn-primary') || modalRoot.querySelector('.modal-close');
    if (focusBtn) setTimeout(() => focusBtn.focus(), 60);
  }

  function showEndingModal() {
    ui.modal = 'ending';
    const doneCount = stageDoneCount();
    const teamCert = roomSession && roomState
      ? `<p class="cert-team">联机小队「${escapeHtml(roomState.teamName)}」 · ${roomState.players.map(p => escapeHtml(p.name)).join('、')} · 房间 ${escapeHtml(roomState.code)}</p>`
      : '';
    const sCount = STAGES.filter(s => isDoneObj(state.progress[s.id]) && state.progress[s.id].grade === 'S').length;
    const d = new Date();
    const dateStr = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
    modalRoot.innerHTML = `<div class="modal-backdrop" data-modal-backdrop>
      <div class="modal-card ending-card" role="dialog" aria-modal="true" aria-labelledby="endingTitle">
        <div class="sparks" aria-hidden="true"><i class="spark"></i><i class="spark"></i><i class="spark"></i><i class="spark"></i><i class="spark"></i><i class="spark"></i></div>
        <button class="modal-close" type="button" data-modal-action="close" aria-label="关闭">${icon('close')}</button>
        <div class="cert-frame">
          <div class="cert-seal" aria-hidden="true"><span>师</span></div>
          <p class="cert-eyebrow">${escapeHtml(STORY.ending && STORY.ending.kicker || 'CASE CLOSED · 十九卷归一')} · 破壁者结案凭证</p>
          <h2 class="cert-title" id="endingTitle">安全架构师</h2>
          <p class="cert-text">${escapeHtml(STORY.ending && STORY.ending.text || '侦探，你已查完雾港数字档案馆的 19 份卷宗。从注入疑云到密室终章，你既能看懂一处裂隙如何被利用，也亲手为每一处裂隙写下了防线。')}</p>
          <p class="cert-quote cert-quote-story">${escapeHtml(STORY.ending && STORY.ending.quote || '')}</p>
          ${teamCert}
          <div class="cert-stats">
            <div class="cert-stat"><strong>${doneCount} / ${STAGES.length}</strong><span>已结卷宗</span></div>
            <div class="cert-stat"><strong>${state.xp} / 1900</strong><span>累计符文</span></div>
            <div class="cert-stat"><strong>${sCount}</strong><span>无求助 S 级结案</span></div>
          </div>
          <div class="cert-actions">
            <button class="btn btn-primary btn-small" type="button" data-modal-action="codex">${icon('book')}翻开证物图鉴</button>
            <button class="btn btn-ghost btn-small" type="button" data-modal-action="map">返回案件地图</button>
          </div>
          <span class="cert-stamp">${dateStr}</span>
        </div>
      </div>
    </div>`;
    const focusBtn = modalRoot.querySelector('.btn-primary');
    if (focusBtn) setTimeout(() => focusBtn.focus(), 60);
  }

  function openResetConfirm() {
    if (roomSession) { openTeamModal(); return; }
    ui.modal = 'reset';
    modalRoot.innerHTML = `<div class="modal-backdrop" data-modal-backdrop>
      <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="resetTitle" style="max-width:460px">
        <button class="modal-close" type="button" data-modal-action="close" aria-label="关闭">${icon('close')}</button>
        <div class="modal-kicker">RESET PROGRESS · 重置进度</div>
        <h2 id="resetTitle">要让雾港的卷宗重新归零吗？</h2>
        <p class="modal-desc">全部 19 份卷宗的侦查记录、评级与证物符文将被清空，且无法恢复。你的破案知识还在，但进度会从零开始。</p>
        <div class="modal-actions">
          <button class="btn btn-ghost btn-small" type="button" data-modal-action="close">保留进度</button>
          <button class="btn btn-danger btn-small" type="button" data-modal-action="reset-confirm">确认重置</button>
        </div>
      </div>
    </div>`;
    const btn = modalRoot.querySelector('.btn-danger');
    if (btn) setTimeout(() => btn.focus(), 60);
  }
  function doReset() {
    if (roomSession) { closeModal(); return; }
    state = { xp: 0, progress: {}, lastStage: null, started: true };
    saveState();
    closeModal();
    updateTopbar();
    showMap();
    showToast('进度已重置，雾港的卷宗重新归零。');
  }

  /* ---------- 防御图鉴 ---------- */
  function runeCardHTML(s, i) {
    const r = REGION_MAP[s.region];
    const done = isStageDone(s.id);
    const style = `--accent:${r.accent};--accent-rgb:${r.accentRgb};--i:${i}`;
    if (done) {
      const p = state.progress[s.id];
      const grade = p.grade || calcGrade(p);
      return `<button class="rune-card" type="button" data-open-stage="${s.id}" style="${style}" aria-label="来自 ${escapeAttr(s.cn)} 的符文：${escapeAttr(s.rune.name)}">
        <div class="rune-card-top">
          <div class="rune-card-glyph">${escapeHtml(s.rune.glyph)}</div>
          <div class="rune-card-src">RUNE ${s.no}<strong>来自「${escapeHtml(s.cn)}」</strong></div>
        </div>
        <h3>${escapeHtml(s.rune.name)}</h3>
        <span class="rune-card-en">${escapeHtml(s.rune.en)}</span>
        <p class="rune-card-principle">${escapeHtml(s.rune.principle)}</p>
        <pre class="rune-code">${escapeHtml(s.rune.code)}</pre>
        <div class="rune-card-foot"><span>${icon('check')}已点亮</span><span>评级 ${grade} · 回看关卡</span></div>
      </button>`;
    }
    return `<button class="rune-card is-locked" type="button" data-open-stage="${s.id}" style="${style}" aria-label="未点亮符文，前往 ${escapeAttr(s.cn)}">
      <div class="rune-card-top">
        <div class="rune-card-glyph">${icon('lock')}</div>
        <div class="rune-card-src">RUNE ${s.no}<strong>来自「${escapeHtml(s.cn)}」</strong></div>
      </div>
      <h3>尚未点亮的符文</h3>
      <span class="rune-card-en">LOCKED · COMPLETE THE STAGE</span>
      <p class="rune-card-principle">通关「${escapeHtml(s.cn)}」的三步试炼，即可收下这枚符文。${escapeHtml(s.tagline)}。</p>
      <div class="rune-card-foot"><span>${icon('arrow')}前往关卡点亮</span><span>${escapeHtml(s.cwe)}</span></div>
    </button>`;
  }

  function renderCodex() {
    const doneCount = stageDoneCount();
    const pct = Math.round((doneCount / STAGES.length) * 100);
    const filter = ui.codexFilter || 'all';
    const list = STAGES.filter(s => filter === 'all' || s.region === filter);
    const filterBtns = [`<button class="filter-btn${filter === 'all' ? ' is-active' : ''}" type="button" data-filter="all">全部 · ${STAGES.length}</button>`]
      .concat(DATA.regions.map(r => {
        const cnt = STAGES.filter(s => s.region === r.id).length;
        return `<button class="filter-btn${filter === r.id ? ' is-active' : ''}" type="button" data-filter="${r.id}">${escapeHtml(r.name)} · ${cnt}</button>`;
      })).join('');
    viewCodex.innerHTML = `<div class="codex-shell">
      <header class="codex-head">
        <div>
          <p class="eyebrow"><span class="eyebrow-line"></span>EVIDENCE RUNES · 证物符文总览</p>
          <h1>证物<span class="accent-word">图鉴</span></h1>
          <p class="codex-lead">每一份卷宗结案后，留下的不是分数，而是一枚可以带走的证物符文。它们对应 19 个真实可用的安全实践——当你在代码里再次遇见相似的裂隙，希望这些名字会先一步浮现在脑海里。</p>
        </div>
        <aside class="codex-summary">
          <div class="codex-summary-top"><span>符文收集进度</span><strong>${doneCount} / ${STAGES.length}</strong></div>
          <div class="bar"><span style="width:${pct}%"></span></div>
          <p>点击已点亮的证物可以回到对应卷宗，重温源码拆解与四层线索；点击未点亮的证物可直接前往查案。</p>
        </aside>
      </header>
      <div class="filter-row">${filterBtns}<span class="filter-count">显示 ${list.length} / ${STAGES.length} 枚</span></div>
      <div class="rune-grid">${list.map((s, i) => runeCardHTML(s, i)).join('') || '<div class="codex-empty">这个区域还没有符文。</div>'}</div>
    </div>`;
  }

  function showCodex() {
    ui.view = 'codex'; ui.stageId = null; ui.step = null; ui.codexFilter = 'all';
    renderCodex(); setView('codex'); updateTopbar();
    window.scrollTo(0, 0);
  }

  /* ---------- 学习路径 ---------- */
  function pathItemsHTML(items) {
    const typeMeta = {
      lab: { label: '互动实验', icon: 'code' },
      doc: { label: '文档', icon: 'book' },
      video: { label: '视频', icon: 'play' }
    };
    return (items || []).map(item => {
      const meta = typeMeta[item.type] || typeMeta.doc;
      return `<a class="coach-learn-item is-${escapeAttr(item.type || 'doc')}" href="${escapeAttr(item.url)}" target="_blank" rel="noopener noreferrer">
        <span class="coach-learn-badge">${icon(meta.icon)}${meta.label}</span>
        <span class="coach-learn-main"><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.source || '')}${item.note ? ' · ' + escapeHtml(item.note) : ''}</small></span>
        <span class="coach-learn-go" aria-hidden="true">↗</span>
      </a>`;
    }).join('');
  }
  function caseLearningInfo(s) {
    const LP = window.GAME_LEARNING_PATH || { steps: [], videos: [] };
    const steps = LP.steps || [];
    const routeByRegion = { injection: 1, illusion: 2, identity: 3, access: 4, vault: 5 };
    let routeIdx = routeByRegion[s.region] != null ? routeByRegion[s.region] : 0;
    let videoIdx = null;
    if (s.id === 'cryptography') { routeIdx = 5; videoIdx = 3; }
    else if (s.id === 'open_redirect' || s.id === 'api') { routeIdx = 4; videoIdx = null; }
    else if (s.region === 'injection') videoIdx = 0;
    else if (s.region === 'illusion') videoIdx = 1;
    else if (s.region === 'identity') videoIdx = 2;
    const step = steps[routeIdx] || steps[0] || { phase: '本卷', title: '学习路径', desc: '', goal: '', items: [] };
    const stageItems = (window.GAME_LEARN && Array.isArray(window.GAME_LEARN[s.id])) ? window.GAME_LEARN[s.id].slice() : [];
    const routeVideos = [];
    if (videoIdx != null && (LP.videos || [])[videoIdx]) routeVideos.push(LP.videos[videoIdx]);
    const stageVideos = stageItems.filter(x => x.type === 'video');
    const videos = [];
    [...routeVideos, ...stageVideos].forEach(v => { if (!videos.some(x => x.url === v.url)) videos.push(v); });
    const dockItems = stageItems.slice();
    routeVideos.forEach(v => { if (!dockItems.some(x => x.url === v.url)) dockItems.push(v); });
    return { routeIdx, step, stageItems, videos, dockItems: dockItems.slice(0, 4) };
  }
  function caseLearnDockHTML(s) {
    const pack = caseLearningInfo(s);
    const step = pack.step;
    const videoCount = pack.videos.length;
    return `<section class="case-learn-dock" id="caseLearnDock" aria-label="不会就学">
      <div class="case-learn-head">
        <div class="case-learn-copy">
          <span class="case-learn-tag">${icon('book')}不会就学 · LEARN THEN PRACTICE</span>
          <h2>本卷学习路径：${escapeHtml(step.phase)} · ${escapeHtml(step.title)}</h2>
          <p>${escapeHtml(step.desc)}</p>
          <div class="case-learn-chips">
            <span>${icon('shield')}学习目标：${escapeHtml(step.goal)}</span>
            <span>${icon('book')}已配 ${pack.dockItems.length} 条本关资料${videoCount ? ` · ${videoCount} 个视频` : ''}</span>
          </div>
        </div>
        <div class="case-learn-actions">
          <button class="btn btn-primary btn-small" type="button" data-learning-continue>${icon('play')}学完继续本步 ${icon('arrow')}</button>
          <button class="btn btn-ghost btn-small" type="button" data-modal-action="case-learning" data-stage-id="${s.id}">${icon('book')}本卷学习路径与视频</button>
        </div>
      </div>
      <div class="coach-learn-list case-learn-res">${pathItemsHTML(pack.dockItems)}</div>
    </section>`;
  }
  function openCaseLearningModal(stageId) {
    const s = STAGE_MAP[stageId] || STAGE_MAP[ui.stageId];
    if (!s) return;
    const pack = caseLearningInfo(s);
    const cs = caseInfo(s.id);
    const stepKey = currentStepKey();
    const stepNum = Math.max(1, STEP_KEYS.indexOf(stepKey) + 1);
    const stepLabel = (STEP_META[stepKey] && STEP_META[stepKey].label) || '当前步骤';
    ui.modal = 'case-learning';
    const routeStepItems = (pack.step.items || []).filter(x => x.type !== 'video');
    const routeItems = pathItemsHTML(routeStepItems);
    const routeUrls = new Set(routeStepItems.map(x => x.url));
    const extraStageItems = (pack.stageItems || []).filter(x => x.type !== 'video' && !routeUrls.has(x.url));
    const stageItems = pathItemsHTML(extraStageItems);
    const videoItems = pathItemsHTML(pack.videos || []);
    const videoBlock = videoItems || `<p class="lab-fineprint">本卷暂无单独匹配的视频，建议先看官方文档与互动实验；也可以到案件地图的「学习路径与视频」页查看全部视频。</p>`;
    const marks = ['①', '②', '③'];
    let secIdx = 0;
    modalRoot.innerHTML = `<div class="modal-backdrop" data-modal-backdrop>
      <div class="modal-card case-learn-modal" role="dialog" aria-modal="true" aria-labelledby="caseLearnTitle" tabindex="-1">
        <button class="modal-close" type="button" data-modal-action="close" aria-label="关闭">${icon('close')}</button>
        <div class="modal-kicker">LEARN THEN PRACTICE · 不会就学</div>
        <h2 id="caseLearnTitle">${escapeHtml(cs.codename || s.cn)} · 本卷学习路径与视频</h2>
        <p class="modal-desc">「${escapeHtml(s.cn)}」属于「${escapeHtml(pack.step.phase)}」。按下面顺序补课，学会后直接回第 ${stepNum} 步（${escapeHtml(stepLabel)}）继续练。</p>
        <div class="case-learn-flow">
          <div><span>STEP 01</span><strong>先看懂</strong><small>看本卷视频或读文档，抓住核心原理。</small></div>
          <div><span>STEP 02</span><strong>再验证</strong><small>用互动实验与本关资料对照，别只背答案。</small></div>
          <div><span>STEP 03</span><strong>回案继续</strong><small>关闭弹窗，回到第 ${stepNum} 步继续查案。</small></div>
        </div>
        <section class="lab-section">
          <h3>${marks[secIdx++]} 本卷学习路径：${escapeHtml(pack.step.phase)} · ${escapeHtml(pack.step.title)}</h3>
          <p class="lab-task">${escapeHtml(pack.step.desc)}</p>
          <div class="coach-learn-list">${routeItems}</div>
        </section>
        ${extraStageItems.length ? `<section class="lab-section">
          <h3>${marks[secIdx++]} 本关精选资料（更贴近当前案件）</h3>
          <div class="coach-learn-list">${stageItems}</div>
        </section>` : ''}
        <section class="lab-section">
          <h3>${marks[secIdx++]} 本卷对应视频</h3>
          ${videoBlock}
        </section>
        <div class="modal-actions">
          <button class="btn btn-ghost btn-small" type="button" data-modal-action="close">先留在本卷</button>
          <button class="btn btn-primary btn-small" type="button" data-learning-continue>${icon('play')}学完了，回第 ${stepNum} 步继续练 ${icon('arrow')}</button>
        </div>
      </div>
    </div>`;
    const dialog = modalRoot.querySelector('.case-learn-modal');
    if (dialog) setTimeout(() => { dialog.focus({ preventScroll: true }); dialog.scrollTop = 0; }, 60);
  }
  function resumeStepFromLearning() {
    closeModal();
    if (coachState.open) toggleCoach(false);
    const s = STAGE_MAP[ui.stageId];
    const target = $('#stepBody') || $('#stepContent');
    if (s && target && target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => {
      const focusEl = target && target.querySelector('input:not([disabled]), select:not([disabled]), .option-card');
      if (focusEl && focusEl.focus) { try { focusEl.focus({ preventScroll: true }); } catch (e) { focusEl.focus(); } }
      showToast('学完就练 · 回到当前步骤继续查案');
    }, 260);
  }
  function renderPath() {
    const LP = window.GAME_LEARNING_PATH || { steps: [], videos: [], practice: [] };
    const next = firstIncomplete();
    const doneCount = stageDoneCount();
    const stepsHTML = (LP.steps || []).map((step, idx) => {
      const cases = (step.cases || []).length
        ? `<p class="path-cases"><span>对应卷宗</span>${step.cases.map(c => `<em>${escapeHtml(c)}</em>`).join('')}</p>`
        : '';
      return `<article class="path-step" style="--accent:${step.accent || '#e6b566'}">
        <div class="path-step-head">
          <div class="path-step-no"><small>STEP</small><strong>${escapeHtml(step.no)}</strong></div>
          <div class="path-step-title">
            <span class="path-phase">${escapeHtml(step.phase)}</span>
            <h2>${escapeHtml(step.title)}</h2>
            <p>${escapeHtml(step.desc)}</p>
          </div>
          <span class="path-goal">${icon('shield')}${escapeHtml(step.goal)}</span>
        </div>
        ${cases}
        <div class="coach-learn-list path-res-list">${pathItemsHTML(step.items)}</div>
      </article>`;
    }).join('');
    const videosHTML = (LP.videos || []).map(v => `<article class="path-video-card">
      <div class="path-video-top"><span class="coach-learn-badge">${icon('play')}视频</span><span class="path-video-source">${escapeHtml(v.source || '')}</span></div>
      <h3>${escapeHtml(v.title)}</h3>
      <p>${escapeHtml(v.note || '')}</p>
      <a class="btn btn-ghost btn-small" href="${escapeAttr(v.url)}" target="_blank" rel="noopener noreferrer">${icon('play')}去观看 ${icon('arrow')}</a>
    </article>`).join('');
    viewPath.innerHTML = `<div class="path-shell">
      <div class="path-topline">
        <button class="back-link" type="button" data-nav="map">${icon('arrow')}返回案件地图</button>
        <span class="crumbs">学习路径 / <strong>LEARNING PATH</strong></span>
      </div>
      <header class="path-hero">
        <div>
          <p class="eyebrow"><span class="eyebrow-line"></span>${escapeHtml(LP.kicker || 'LEARNING PATH · 从零基础到独立查案')}</p>
          <h1>${escapeHtml(LP.title || '学习路径')}<span class="accent-word"> · 由浅入深</span></h1>
          <p class="path-lead">${escapeHtml(LP.lead || '')}</p>
        </div>
        <div class="path-progress-box">
          <small>当前侦查进度</small>
          <strong>${doneCount} <span>/ ${STAGES.length} 份卷宗</span></strong>
          <div class="bar"><span style="width:${Math.round(doneCount / STAGES.length * 100)}%"></span></div>
          ${next
            ? `<button class="btn btn-primary btn-small" type="button" data-open-stage="${next.id}">${state.started ? '继续查案' : '翻开第一案'} · ${escapeHtml(next.cn)} ${icon('arrow')}</button>`
            : `<button class="btn btn-primary btn-small" type="button" data-modal-action="ending">领取结案凭证 ${icon('arrow')}</button>`}
        </div>
      </header>
      <div class="path-steps">${stepsHTML}</div>
      <section class="path-section" aria-label="视频精选">
        <div class="path-section-head">
          <span class="detective-badge">${icon('play')}WATCH LIST · 视频精选</span>
          <h2>先看视频建立直觉，再回卷宗动手</h2>
          <p>视频只作辅助理解；若 YouTube 访问受限，可优先看 B 站 CSRF 视频与官方图文资料。</p>
        </div>
        <div class="path-video-grid">${videosHTML}</div>
      </section>
      <section class="path-section" aria-label="长期练习">
        <div class="path-section-head">
          <span class="detective-badge">${icon('code')}LONG-TERM PRACTICE · 长期练习</span>
          <h2>离开游戏后，去哪里继续练</h2>
          <p>优先使用官方免费靶场与指南；所有真实靶场请放在本地隔离环境中练习。</p>
        </div>
        <div class="coach-learn-list path-practice-list">${pathItemsHTML(LP.practice)}</div>
      </section>
    </div>`;
  }
  function showPath() {
    ui.view = 'path'; ui.stageId = null; ui.step = null;
    renderPath(); setView('path'); updateTopbar();
    window.scrollTo(0, 0);
  }

  /* ---------- 局域网多人组队 ---------- */
  async function roomFetch(path, opts = {}, timeout = 5000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    const init = { method: opts.method || 'GET', cache: 'no-store', signal: controller.signal };
    if (opts.body !== undefined) {
      init.body = opts.body;
      init.headers = { 'Content-Type': 'application/json' };
    }
    try {
      const res = await fetch(path, init);
      let data = null;
      try { data = await res.json(); } catch (err) { /* 非 JSON 响应 */ }
      if (!res.ok) {
        const error = new Error((data && data.error) || `请求失败（${res.status}）`);
        error.status = res.status;
        throw error;
      }
      return data;
    } catch (err) {
      if (err && err.name === 'AbortError') {
        const e = new Error('连接房间服务超时'); e.status = 0; throw e;
      }
      if (err && err.status === undefined) {
        const e = new Error('无法连接房间服务，请确认已运行 python server.py'); e.status = 0; throw e;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async function checkRoomApi(force) {
    if (!force && roomApiAvailable !== null) return roomApiAvailable;
    if (location.protocol === 'file:') { roomApiAvailable = false; return false; }
    try {
      const data = await roomFetch('/api/health', {}, 2500);
      roomApiAvailable = !!(data && data.ok && data.service === 'dvwa-room');
      roomLanOrigins = (data && Array.isArray(data.lanOrigins)) ? data.lanOrigins.slice(0, 6) : [];
    } catch (err) {
      roomApiAvailable = false;
    }
    return roomApiAvailable;
  }

  function maxEventId(events) {
    return (events || []).reduce((m, e) => Math.max(m, Number(e && e.id) || 0), 0);
  }
  function roomSignatureOf(room) {
    return JSON.stringify({
      v: room.version,
      o: room.onlineCount,
      p: (room.players || []).map(p => [p.id, p.online, p.steps, p.xp, p.isHost]),
      xp: room.xp,
      d: room.doneStages
    });
  }
  function roomEventText(ev) {
    if (!ev) return '';
    if (ev.type === 'join') return `${ev.playerName} 加入了小队`;
    if (ev.type === 'leave') return `${ev.playerName} 离开了小队`;
    const stage = STAGE_MAP[ev.stageId];
    const cn = stage ? stage.cn : (ev.stageName || ev.stageId || '关卡');
    if (ev.type === 'stage') return `${ev.playerName} 通关了「${cn}」！评级 ${ev.grade || ''}`;
    const meta = STEP_META[ev.stepKey];
    return `${ev.playerName} 完成了「${cn} · ${meta ? meta.label : ev.stepKey}」 +${ev.xp || 0} 符文`;
  }
  function roomDossierText() {
    if (!roomSession || !roomState) return '';
    return `${roomState.teamName} · 房间 ${roomState.code} · 在线 ${roomState.onlineCount}/${roomState.players.length}`;
  }
  function roomInviteURL(code) {
    const path = (location.pathname && location.pathname !== '/') ? location.pathname : '/index.html';
    const isLocal = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(location.hostname);
    let origin = location.origin;
    // 队长用 127.0.0.1 打开时，自动把邀请链接换成局域网地址，队友才打得开
    if (isLocal && roomLanOrigins.length) origin = roomLanOrigins[0];
    return `${origin}${path}?room=${encodeURIComponent(code)}`;
  }
  function updateRoomButton() {
    const btn = $('#roomBtn'), txt = $('#roomBtnText'), codeEl = $('#roomBtnCode'), dot = $('#roomDot');
    if (!btn || !txt) return;
    if (roomSession && roomState) {
      btn.classList.add('is-in-room');
      txt.textContent = '房间';
      if (codeEl) { codeEl.textContent = roomSession.code; codeEl.hidden = false; }
      if (dot) { dot.hidden = false; dot.classList.toggle('is-off', !roomOnline); }
      btn.title = `${roomState.teamName} · 在线 ${roomState.onlineCount}/${roomState.players.length} 人 · 点击查看小队`;
      btn.setAttribute('aria-label', `联机小队 ${roomState.teamName}，房间 ${roomSession.code}`);
    } else {
      btn.classList.remove('is-in-room');
      txt.textContent = '组队联机';
      if (codeEl) { codeEl.hidden = true; codeEl.textContent = ''; }
      if (dot) dot.hidden = true;
      btn.title = '局域网多人组队';
      btn.setAttribute('aria-label', '组队联机');
    }
  }
  function roomBannerHTML() {
    if (!roomSession || !roomState) return '';
    const r = roomState;
    const members = (r.players || []).map(p => `<span class="team-mini-member${p.online ? ' is-online' : ''}">${escapeHtml(p.name)}${p.id === roomSession.playerId ? '（你）' : ''}${p.isHost ? ' · 队长' : ''}</span>`).join('');
    return `<div class="wrap team-banner-wrap"><div class="team-banner">
      <div class="team-banner-left">
        <span class="team-banner-tag">CO-OP ROOM</span>
        <strong>${escapeHtml(r.teamName)}</strong>
        <span class="team-code-pill" title="房间码">${escapeHtml(r.code)}</span>
        <span class="team-presence"><i class="dot${roomOnline ? '' : ' is-off'}"></i>${roomOnline ? `在线 ${r.onlineCount}/${r.players.length}` : '同步中断，重连中…'}</span>
        <span class="team-banner-progress">队伍 <b>${r.doneStages}/${STAGES.length}</b> 关 · <b>${r.xp}</b> 符文</span>
      </div>
      <div class="team-mini-row">${members}</div>
      <div class="team-banner-actions">
        <button class="btn btn-ghost btn-small" type="button" data-room-action="copy-invite">${icon('copy')}邀请队友</button>
        <button class="btn btn-ghost btn-small" type="button" data-room-action="open">${icon('users')}小队面板</button>
      </div>
    </div></div>`;
  }
  function updateDossierGrade(s) {
    const el = $('#dossierGrade');
    if (el) {
      const p = getProgress(s.id);
      const done = isDoneObj(p);
      el.textContent = done ? `已通关 · 评级 ${p.grade || calcGrade(p)}` : '完成三步后结算：无求助 S · 1 步求助 A · 2 步及以上 B';
    }
    const dRow = $('#dossierTeamRow'), dTeam = $('#dossierTeam');
    if (dRow) dRow.hidden = !(roomSession && roomState);
    if (dTeam) dTeam.textContent = roomDossierText();
  }
  function updateRoomUI() {
    updateRoomButton();
    const banner = $('#roomBanner');
    if (banner) banner.innerHTML = roomBannerHTML();
    const dRow = $('#dossierTeamRow'), dTeam = $('#dossierTeam');
    if (dRow) dRow.hidden = !(roomSession && roomState);
    if (dTeam) dTeam.textContent = roomDossierText();
    if (ui.modal === 'team' && roomSession && roomState) renderTeamPanelModal();
  }
  function applyRoomState(room) {
    const progress = {};
    for (const s of STAGES) {
      const rp = room.progress && room.progress[s.id];
      if (!rp) continue;
      const item = {
        recon: !!rp.recon, exploit: !!rp.exploit, defense: !!rp.defense,
        hints: { recon: !!(rp.hints && rp.hints.recon), exploit: !!(rp.hints && rp.hints.exploit), defense: !!(rp.hints && rp.hints.defense) },
        grade: rp.grade || null
      };
      const any = item.recon || item.exploit || item.defense || item.hints.recon || item.hints.exploit || item.hints.defense;
      if (!any) continue;
      if (isDoneObj(item)) item.grade = item.grade || calcGrade(item);
      progress[s.id] = item;
    }
    state.progress = progress;
    state.xp = recalcXp(state);
    state.started = true;
  }
  function handleRoomEvents(room) {
    if (!roomSession) return;
    const events = room.events || [];
    const lastSeen = roomSession.lastEventId || 0;
    const fresh = events.filter(e => (Number(e.id) || 0) > lastSeen && e.playerId !== roomSession.playerId);
    roomSession.lastEventId = Math.max(lastSeen, maxEventId(events));
    saveRoomSession();
    if (fresh.length) showToast(roomEventText(fresh[fresh.length - 1]));
  }
  function ingestRoom(room, opts = {}) {
    if (!roomSession || !room || !room.progress) return;
    const view = ui.view, stageId = ui.stageId, activeStep = ui.step;
    const before = (view === 'stage' && stageId) ? JSON.parse(JSON.stringify(state.progress[stageId] || {})) : null;
    const prevStageDone = before ? isDoneObj(before) : false;
    roomState = room;
    applyRoomState(room);
    const sig = roomSignatureOf(room);
    const changed = sig !== roomSignature;
    roomSignature = sig;
    if (changed) {
      if (view === 'map') { renderMap(); updateTopbar(); }
      else if (view === 'codex') { renderCodex(); updateTopbar(); }
      else if (view === 'stage' && stageId && STAGE_MAP[stageId]) {
        const s = STAGE_MAP[stageId];
        const p = getProgress(stageId);
        const doneBefore = !!(before && before[activeStep]);
        const doneNow = !!(p && p[activeStep]);
        const hintBefore = !!(before && before.hints && before.hints[activeStep]);
        const hintNow = !!(p.hints && p.hints[activeStep]);
        updateStepperUI(s);
        updateRunePanel(s);
        updateDossierGrade(s);
        if (STEP_KEYS.includes(activeStep)) {
          if (doneBefore !== doneNow || (isStageDone(stageId) !== prevStageDone && doneNow)) {
            renderStepInto(s, activeStep);
          } else if (hintBefore !== hintNow) {
            syncCoachUsedUI();
          }
        }
        updateTopbar();
      } else {
        updateTopbar();
      }
      updateRoomUI();
      handleRoomEvents(room);
    } else if (opts.forceUI) {
      updateRoomUI();
    }
  }
  function handleRoomReqError(err) {
    if (!roomSession) return;
    if (err && (err.status === 404 || err.status === 403)) {
      const msg = err.status === 404 ? '房间已关闭，已回到单人模式' : '队伍身份已失效，已回到单人模式';
      exitRoomLocal();
      showToast(msg);
      return;
    }
    roomOnline = false;
    updateRoomUI();
    showToast((err && err.message) ? err.message : '联机同步失败，稍后自动重试');
  }
  function roomComplete(s, stepKey, usedHint) {
    if (!roomSession) return;
    const sess = roomSession;
    roomFetch(`/api/rooms/${encodeURIComponent(sess.code)}/complete`, {
      method: 'POST',
      body: JSON.stringify({
        playerId: sess.playerId, token: sess.token,
        stageId: s.id, stepKey: stepKey, usedHint: !!usedHint
      })
    }).then(data => {
      if (!roomSession || roomSession.code !== sess.code) return;
      if (data && data.room) ingestRoom(data.room);
    }).catch(err => {
      if (!roomSession || roomSession.code !== sess.code) return;
      handleRoomReqError(err);
    });
  }
  function roomHint(s, stepKey) {
    if (!roomSession) return;
    const sess = roomSession;
    roomFetch(`/api/rooms/${encodeURIComponent(sess.code)}/hint`, {
      method: 'POST',
      body: JSON.stringify({ playerId: sess.playerId, token: sess.token, stageId: s.id, stepKey: stepKey })
    }).then(data => {
      if (!roomSession || roomSession.code !== sess.code) return;
      if (data && data.room) ingestRoom(data.room);
    }).catch(err => {
      if (!roomSession || roomSession.code !== sess.code) return;
      handleRoomReqError(err);
    });
  }
  function stopRoomPolling() {
    if (roomTimer) { clearTimeout(roomTimer); roomTimer = null; }
  }
  function startRoomPolling() {
    stopRoomPolling();
    const tick = async () => {
      if (!roomSession) return;
      const sess = roomSession;
      let nextDelay = ROOM_POLL_MS;
      try {
        const data = await roomFetch(`/api/rooms/${encodeURIComponent(sess.code)}?playerId=${encodeURIComponent(sess.playerId)}&token=${encodeURIComponent(sess.token)}`, {}, 4500);
        if (!roomSession || roomSession.code !== sess.code) return;
        const wasOnline = roomOnline;
        roomOnline = true;
        if (data && data.room) ingestRoom(data.room, { forceUI: !wasOnline });
        else if (!wasOnline) updateRoomUI();
      } catch (err) {
        if (!roomSession || roomSession.code !== sess.code) return;
        if (err && err.status === 404) { exitRoomLocal(); showToast('房间已关闭，已回到单人模式'); return; }
        if (err && err.status === 403) { exitRoomLocal(); showToast('队伍身份已失效，已回到单人模式'); return; }
        const wasOnline = roomOnline;
        roomOnline = false;
        if (wasOnline) updateRoomUI(); else updateRoomButton();
        nextDelay = 2500;
      }
      if (roomSession && roomSession.code === sess.code) {
        roomTimer = setTimeout(tick, nextDelay);
      }
    };
    tick();
  }
  function dropRoomSession() {
    stopRoomPolling();
    roomSession = null;
    roomState = null;
    roomOnline = false;
    roomSignature = '';
    try { localStorage.removeItem(ROOM_SESSION_KEY); } catch (err) { /* ignore */ }
    const resetBtn = $('#resetBtn'); if (resetBtn) resetBtn.hidden = false;
    if (ui.modal === 'team') closeModal();
  }
  function exitRoomLocal() {
    dropRoomSession();
    state = loadState();
    renderMap();
    setView('map');
    updateTopbar();
    updateRoomUI();
    window.scrollTo(0, 0);
  }
  async function leaveRoom() {
    if (!roomSession) return;
    const sess = roomSession;
    try {
      await roomFetch(`/api/rooms/${encodeURIComponent(sess.code)}/leave`, {
        method: 'POST',
        body: JSON.stringify({ playerId: sess.playerId, token: sess.token })
      }, 4000);
    } catch (err) { /* 离线也允许本地离开 */ }
    exitRoomLocal();
    showToast('已离开小队，回到单人模式');
  }
  function enterRoom(data, created) {
    if (!data || !data.room || !data.you) { showFormError('服务器返回异常，请稍后重试。'); return; }
    stopRoomPolling();
    const room = data.room;
    roomSession = {
      code: room.code, playerId: data.you.id, token: data.you.token,
      name: data.you.name || '', lastEventId: maxEventId(room.events)
    };
    saveRoomSession();
    roomState = room;
    roomOnline = true;
    roomSignature = '';
    applyRoomState(room);
    const intro = $('#intro');
    if (intro && !intro.classList.contains('is-hidden')) dismissIntro();
    const resetBtn = $('#resetBtn'); if (resetBtn) resetBtn.hidden = true;
    ui.view = 'map'; ui.stageId = null; ui.step = null; ui.modal = null;
    modalRoot.innerHTML = '';
    renderMap(); setView('map'); updateTopbar(); window.scrollTo(0, 0);
    updateRoomUI();
    startRoomPolling();
    renderTeamPanelModal();
    showToast(created ? `房间 ${room.code} 已创建 · 把邀请链接发给队友吧` : `已加入「${room.teamName}」 · 团队进度已同步`);
  }

  function teamModalShell(inner) {
    return `<div class="modal-backdrop" data-modal-backdrop>
      <div class="modal-card team-modal" role="dialog" aria-modal="true" aria-labelledby="teamTitle">
        <button class="modal-close" type="button" data-modal-action="close" aria-label="关闭">${icon('close')}</button>
        ${inner}
      </div>
    </div>`;
  }
  function showFormError(msg) {
    const el = $('#roomFormError');
    if (!el) return;
    el.hidden = !msg;
    el.textContent = msg || '';
  }
  function setRoomFormBusy(formSel, busy) {
    const form = $(formSel);
    if (!form) return;
    const btn = form.querySelector('button[type="submit"]');
    if (!btn) return;
    if (busy) {
      if (!btn.dataset.idleHtml) btn.dataset.idleHtml = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '正在连接房间…';
    } else {
      btn.disabled = false;
      if (btn.dataset.idleHtml) btn.innerHTML = btn.dataset.idleHtml;
    }
  }
  function switchTeamAuthTab(tab) {
    if (tab !== 'join') tab = 'create';
    $$('.team-auth-tab').forEach(btn => {
      const active = btn.dataset.tab === tab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    const cf = $('#roomCreateForm'), jf = $('#roomJoinForm');
    if (cf) cf.hidden = tab !== 'create';
    if (jf) jf.hidden = tab !== 'join';
    showFormError('');
    const focusEl = tab === 'join'
      ? (($('#roomJoinCode') && $('#roomJoinCode').value.length === 6) ? $('#roomJoinName') : $('#roomJoinCode'))
      : $('#roomCreateName');
    if (focusEl) focusEl.focus();
  }
  async function submitCreateRoom() {
    const nameEl = $('#roomCreateName'), teamEl = $('#roomCreateTeam');
    const playerName = (nameEl && nameEl.value || '').trim();
    const teamName = (teamEl && teamEl.value || '').trim();
    if (!playerName) { showFormError('请先填写你的昵称，队友才认得出你。'); if (nameEl) nameEl.focus(); return; }
    showFormError('');
    setRoomFormBusy('#roomCreateForm', true);
    try {
      const data = await roomFetch('/api/rooms', { method: 'POST', body: JSON.stringify({ playerName, teamName }) }, 6000);
      enterRoom(data, true);
    } catch (err) {
      setRoomFormBusy('#roomCreateForm', false);
      showFormError((err && err.message) || '创建房间失败，请检查房间服务是否运行。');
    }
  }
  async function submitJoinRoom() {
    const codeEl = $('#roomJoinCode'), nameEl = $('#roomJoinName');
    const code = (codeEl && codeEl.value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    const playerName = (nameEl && nameEl.value || '').trim();
    if (code.length !== 6) { showFormError('房间码是 6 位字母数字，请向队长确认后再填写。'); if (codeEl) codeEl.focus(); return; }
    if (!playerName) { showFormError('请先填写你的昵称，队友才认得出你。'); if (nameEl) nameEl.focus(); return; }
    showFormError('');
    setRoomFormBusy('#roomJoinForm', true);
    try {
      const data = await roomFetch(`/api/rooms/${encodeURIComponent(code)}/join`, { method: 'POST', body: JSON.stringify({ playerName }) }, 6000);
      enterRoom(data, false);
    } catch (err) {
      setRoomFormBusy('#roomJoinForm', false);
      showFormError((err && err.message) || '加入房间失败，请检查房间码和服务状态。');
    }
  }
  function renderTeamOfflineModal() {
    ui.modal = 'team';
    const isFile = location.protocol === 'file:';
    modalRoot.innerHTML = teamModalShell(`
      <div class="modal-kicker">CO-OP ROOM · 局域网组队</div>
      <h2 id="teamTitle">先启动联机房间服务</h2>
      <p class="modal-desc">${isFile ? '你当前是直接双击打开 index.html（file://），浏览器无法连接房间服务。' : '当前页面由普通静态服务器提供，没有检测到房间 API。'}联机需要在本目录运行内置的 <code>server.py</code>（仅使用 Python 标准库，无需安装依赖）。</p>
      <div class="team-setup">
        <div class="team-step"><span>1</span><div><strong>在游戏目录打开终端</strong><p>也就是同时包含 <code>server.py</code> 与 <code>index.html</code> 的目录。</p></div></div>
        <div class="team-step"><span>2</span><div><strong>运行房间服务器</strong>
          <div class="team-cmd"><code>python server.py</code><button class="team-copy-btn" type="button" data-room-action="copy-cmd" data-cmd="python server.py" aria-label="复制命令">${icon('copy')}</button></div>
          <p>默认监听 8080 端口；若端口被占用，可运行 <code>python server.py --port 8090</code>。</p>
        </div></div>
        <div class="team-step"><span>3</span><div><strong>全队用浏览器打开服务地址</strong><p>本机打开 <code>http://127.0.0.1:8080</code>；队友在同一 Wi-Fi/局域网下打开终端打印的「局域网访问」地址（如 <code>http://192.168.x.x:8080</code>）。</p></div></div>
        <div class="team-step"><span>4</span><div><strong>顶栏点「组队联机」</strong><p>创建房间后复制邀请链接发给队友，或让队友输入 6 位房间码加入。</p></div></div>
      </div>
      <p class="team-tip">${icon('shield')}当前单人闯关完全不受影响，进度仍安全保存在本机浏览器中。</p>
      <div class="modal-actions"><button class="btn btn-primary btn-small" type="button" data-modal-action="close">我知道了</button></div>
    `);
  }
  function renderTeamEntryModal(tab, prefillCode) {
    ui.modal = 'team';
    const joinTab = tab === 'join';
    modalRoot.innerHTML = teamModalShell(`
      <div class="modal-kicker">CO-OP ROOM · 局域网组队</div>
      <h2 id="teamTitle">组队闯关</h2>
      <p class="modal-desc">创建一个房间，或输入房间码加入小队。全队共享 19 关进度、求助记录与评级，最多 ${ROOM_MAX_PLAYERS} 人合作；任何队员完成步骤都会实时同步到所有队友。</p>
      <div class="team-auth-tabs" role="tablist" aria-label="房间操作">
        <button class="team-auth-tab${joinTab ? '' : ' is-active'}" type="button" role="tab" aria-selected="${joinTab ? 'false' : 'true'}" data-room-action="auth-tab" data-tab="create">创建房间</button>
        <button class="team-auth-tab${joinTab ? ' is-active' : ''}" type="button" role="tab" aria-selected="${joinTab ? 'true' : 'false'}" data-room-action="auth-tab" data-tab="join">加入房间</button>
      </div>
      <form class="team-form" id="roomCreateForm" autocomplete="off" ${joinTab ? 'hidden' : ''}>
        <label class="team-field"><span>你的昵称</span><input id="roomCreateName" type="text" maxlength="16" placeholder="例如：阿明" required></label>
        <label class="team-field"><span>队伍名称 <em>可选</em></span><input id="roomCreateTeam" type="text" maxlength="20" placeholder="例如：矿洞敢死队（默认：破壁小队）"></label>
        <button class="btn btn-primary btn-block" type="submit">创建房间 ${icon('arrow')}</button>
      </form>
      <form class="team-form" id="roomJoinForm" autocomplete="off" ${joinTab ? '' : 'hidden'}>
        <label class="team-field"><span>房间码</span><input id="roomJoinCode" class="team-code-input" type="text" maxlength="6" placeholder="6 位房间码" value="${escapeAttr(prefillCode || '')}" required></label>
        <label class="team-field"><span>你的昵称</span><input id="roomJoinName" type="text" maxlength="16" placeholder="例如：小红" required></label>
        <button class="btn btn-primary btn-block" type="submit">加入房间 ${icon('arrow')}</button>
      </form>
      <div class="form-error" id="roomFormError" role="alert" hidden></div>
      <p class="team-foot">房间保存在房间服务的内存中；房间服务停止后房间会关闭，但每个人的单人进度仍保存在各自浏览器里，互不影响。</p>
    `);
    const focusEl = joinTab ? (prefillCode ? $('#roomJoinName') : $('#roomJoinCode')) : $('#roomCreateName');
    if (focusEl) setTimeout(() => focusEl.focus(), 80);
  }
  function renderTeamPanelModal() {
    if (!roomSession || !roomState) return;
    ui.modal = 'team';
    const room = roomState;
    const invite = roomInviteURL(room.code);
    const members = (room.players || []).map(p => `<div class="team-member${p.online ? '' : ' is-offline'}${p.id === roomSession.playerId ? ' is-me' : ''}">
      <span class="member-avatar" style="--member-color:${escapeAttr(p.color || '#e6b566')}">${escapeHtml((p.name || '?').slice(0, 1))}</span>
      <div class="member-main">
        <strong>${escapeHtml(p.name)}${p.id === roomSession.playerId ? ' <em>（你）</em>' : ''}</strong>
        <span>${p.isHost ? '队长 · ' : ''}${p.online ? '在线' : '离线'} · 完成 ${p.steps} 步 · 贡献 ${p.xp} 符文</span>
      </div>
      <span class="member-state-dot${p.online ? '' : ' is-off'}" title="${p.online ? '在线' : '离线'}"></span>
    </div>`).join('');
    modalRoot.innerHTML = teamModalShell(`
      <div class="modal-kicker">CO-OP ROOM · 局域网联机</div>
      <h2 id="teamTitle">小队面板</h2>
      <div class="team-code-row">
        <div><span>房间码 ROOM CODE</span><strong class="team-code">${escapeHtml(room.code)}</strong></div>
        <div class="team-connection${roomOnline ? '' : ' is-off'}"><i></i>${roomOnline ? '实时同步中' : '连接中断，重连中…'}</div>
      </div>
      <div class="team-invite-box">
        <code title="${escapeAttr(invite)}">${escapeHtml(invite)}</code>
        <button class="btn btn-ghost btn-small" type="button" data-room-action="copy-invite">${icon('copy')}复制邀请链接</button>
      </div>
      <p class="team-invite-hint">邀请链接已自动优先使用局域网地址；如果队友仍打不开，请让他们改用终端打印的「局域网访问」地址打开，再输入房间码 ${escapeHtml(room.code)}。</p>
      <p class="modal-desc">队伍：<strong>${escapeHtml(room.teamName)}</strong> · 在线 ${room.onlineCount}/${room.players.length} 人 · 队伍进度 ${room.doneStages}/${STAGES.length} 关 · 团队符文 ${room.xp}/1900</p>
      <div class="team-member-list">${members}</div>
      <p class="team-tip">${icon('hint')}任何队员完成步骤或申请提示，都会立刻同步到全队；评级按全队总求助步数计算。队友暂时离线会保留贡献，重新打开页面后会自动回到队伍。</p>
      <div class="modal-actions">
        <button class="btn btn-danger btn-small" type="button" data-modal-action="leave-room">离开小队</button>
        <button class="btn btn-primary btn-small" type="button" data-modal-action="close">返回闯关 ${icon('arrow')}</button>
      </div>
    `);
  }
  async function openTeamModal(opts = {}) {
    const req = ++teamModalReq;
    ui.modal = 'team';
    if (roomSession && roomState && !opts.entry) { renderTeamPanelModal(); return; }
    modalRoot.innerHTML = teamModalShell(`<div class="team-loading">正在检测联机房间服务…</div>`);
    const ok = await checkRoomApi(true);
    if (req !== teamModalReq || ui.modal !== 'team') return;
    if (!ok) { renderTeamOfflineModal(); return; }
    if (roomSession && roomState) { renderTeamPanelModal(); return; }
    renderTeamEntryModal(opts.tab === 'join' ? 'join' : 'create', opts.code || '');
  }
  function handleRoomAction(action, el) {
    switch (action) {
      case 'open':
        if (roomSession && roomState) { ui.modal = 'team'; renderTeamPanelModal(); }
        else openTeamModal();
        break;
      case 'copy-invite':
        if (roomSession) copyText(roomInviteURL(roomSession.code), '邀请链接已复制，发给队友即可加入');
        break;
      case 'copy-cmd':
        copyText((el && el.dataset.cmd) || 'python server.py', '命令已复制');
        break;
      case 'auth-tab':
        switchTeamAuthTab(el && el.dataset ? el.dataset.tab : 'create');
        break;
      default:
        break;
    }
  }
  async function initRoom() {
    updateRoomButton();
    if (roomSession) {
      const sess = roomSession;
      const ok = await checkRoomApi(true);
      if (!roomSession || roomSession.code !== sess.code) return;
      if (!ok) {
        dropRoomSession();
        updateRoomUI();
        showToast('联机房间服务未连接，已回到单人模式');
        return;
      }
      try {
        const data = await roomFetch(`/api/rooms/${encodeURIComponent(sess.code)}?playerId=${encodeURIComponent(sess.playerId)}&token=${encodeURIComponent(sess.token)}`, {}, 5000);
        if (!roomSession || roomSession.code !== sess.code) return;
        roomState = data.room;
        roomOnline = true;
        roomSignature = '';
        roomSession.lastEventId = maxEventId(data.room.events);
        saveRoomSession();
        applyRoomState(data.room);
        const intro = $('#intro');
        if (intro && !intro.classList.contains('is-hidden')) dismissIntro();
        const resetBtn = $('#resetBtn'); if (resetBtn) resetBtn.hidden = true;
        renderMap(); setView('map'); updateTopbar(); updateRoomUI(); window.scrollTo(0, 0);
        startRoomPolling();
        showToast(`已回到联机小队「${roomState.teamName}」`);
      } catch (err) {
        if (!roomSession || roomSession.code !== sess.code) return;
        dropRoomSession();
        updateRoomUI();
        showToast(err && err.status === 404 ? '房间已关闭，已回到单人模式' : '联机房间不可用，已回到单人模式');
      }
      return;
    }
    const params = new URLSearchParams(location.search);
    const invite = (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (invite) openTeamModal({ tab: 'join', code: invite });
  }

  /* ---------- 全局事件 ---------- */
  function handleModalAction(action, el) {
    switch (action) {
      case 'close':
        closeModal();
        break;
      case 'next-stage': {
        const id = el && el.dataset ? el.dataset.stageId : null;
        closeModal();
        if (id && STAGE_MAP[id]) openStage(id);
        break;
      }
      case 'ending':
        closeModal();
        showEndingModal();
        break;
      case 'real-lab': {
        const labStage = el && el.dataset ? el.dataset.stageId : null;
        closeModal();
        openRealLabModal(labStage);
        break;
      }
      case 'case-learning': {
        const learnStage = el && el.dataset ? el.dataset.stageId : null;
        closeModal();
        openCaseLearningModal(learnStage);
        break;
      }
      case 'codex':
        closeModal();
        showCodex();
        break;
      case 'map':
        closeModal();
        showMap();
        break;
      case 'reset-confirm':
        doReset();
        break;
      case 'leave-room':
        leaveRoom();
        break;
      default:
        break;
    }
  }

  function bindGlobalEvents() {
    document.addEventListener('click', (e) => {
      const t = e.target;
      if (t && t.matches && t.matches('.modal-backdrop')) { closeModal(); return; }
      const modalAction = t.closest('[data-modal-action]');
      if (modalAction) { handleModalAction(modalAction.dataset.modalAction, modalAction); return; }
      const roomAction = t.closest('[data-room-action]');
      if (roomAction) { handleRoomAction(roomAction.dataset.roomAction, roomAction); return; }
      const learnContinue = t.closest('[data-learning-continue]');
      if (learnContinue) { resumeStepFromLearning(); return; }
      const navBtn = t.closest('[data-nav]');
      if (navBtn) {
        if (navBtn.dataset.nav === 'codex') showCodex();
        else if (navBtn.dataset.nav === 'path') showPath();
        else showMap();
        return;
      }
      const filterBtn = t.closest('[data-filter]');
      if (filterBtn) { ui.codexFilter = filterBtn.dataset.filter; renderCodex(); return; }
      const openBtn = t.closest('[data-open-stage]');
      if (openBtn) { openStage(openBtn.dataset.openStage); return; }
      const stepBtn = t.closest('[data-step]');
      if (stepBtn) { if (!stepBtn.disabled) openStage(ui.stageId, stepBtn.dataset.step); return; }
      const guideBtn = t.closest('[data-guide-toggle]');
      if (guideBtn) {
        const item = guideBtn.closest('.guide-item');
        if (item) {
          const open = item.classList.toggle('is-open');
          guideBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        }
        return;
      }
      const coachOpen = t.closest('[data-coach-open]');
      if (coachOpen) { openCoach(coachOpen.dataset.coachOpen); return; }
      const coachToggle = t.closest('[data-coach-toggle]');
      if (coachToggle) { toggleCoach(); return; }
      const coachTab = t.closest('[data-coach-tab]');
      if (coachTab) { selectCoachTab(coachTab.dataset.coachTab, true); return; }
      const coachNext = t.closest('[data-coach-next]');
      if (coachNext) { revealCoachStep(); return; }
      const copyBtn = t.closest('[data-copy]');
      if (copyBtn) { copyText(copyBtn.getAttribute('data-copy') || '', copyBtn.dataset.copyToast || 'Payload 已复制'); return; }
    });

    document.addEventListener('submit', (e) => {
      if (!e.target || !e.target.id) return;
      if (e.target.id === 'roomCreateForm') { e.preventDefault(); submitCreateRoom(); }
      else if (e.target.id === 'roomJoinForm') { e.preventDefault(); submitJoinRoom(); }
    });

    document.addEventListener('input', (e) => {
      if (e.target && e.target.id === 'roomJoinCode') {
        const v = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
        if (v !== e.target.value) e.target.value = v;
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modalRoot.innerHTML.trim() !== '') closeModal();
    });

    const resetBtn = $('#resetBtn');
    if (resetBtn) resetBtn.addEventListener('click', () => {
      if (roomSession) { openTeamModal(); return; }
      openResetConfirm();
    });
  }

  function init() {
    bindGlobalEvents();
    initIntro();
    updateTopbar();
    renderMap();
    setView('map');
    initRoom();
    initVoiceGuide();
  }

  /* ==========================================================================
     破防小游戏 · 渲染与绑定
     ========================================================================== */
  const XSS_RE = /<\s*script\b|<\s*[a-z][^>]*\bon[a-z]+\s*=/i;

  function idleHTML(text) { return `<span class="term-idle">${escapeHtml(text || '_ 等待输入…')}</span>`; }

  function renderTerm(outEl, lines) {
    if (!outEl) return;
    outEl.innerHTML = '';
    lines.forEach((line, i) => {
      const item = typeof line === 'string' ? { text: line } : line;
      if (item.gap) {
        const gap = document.createElement('span');
        gap.className = 'term-line is-gap';
        outEl.appendChild(gap);
        return;
      }
      const span = document.createElement('span');
      span.className = 'term-line' + (item.type ? ` is-${item.type}` : '');
      span.textContent = item.text == null ? '' : String(item.text);
      span.style.animationDelay = `${Math.min(i * 32, 420)}ms`;
      outEl.appendChild(span);
    });
  }

  function renderExploitHTML(s, solved) {
    const k = s.exploit.kind;
    if (k === 'terminal') return terminalHTML(s);
    if (k === 'upload') return uploadHTML(s);
    if (k === 'js_console') return jsConsoleHTML(s);
    if (k === 'csp_audit') return cspHTML(s);
    if (k === 'brute_gate') return bruteHTML(s);
    if (k === 'weak_id') return weakHTML(s);
    if (k === 'captcha_flow') return captchaHTML(s);
    if (k === 'csrf_builder') return csrfHTML(s);
    if (k === 'bac_cookie') return bacHTML(s);
    if (k === 'authbypass') return authbypassHTML(s);
    if (k === 'api_lab') return apiHTML(s);
    if (k === 'crypto_blocks') return cryptoHTML(s);
    return '';
  }

  function bindExploit(s, solved) {
    const k = s.exploit.kind;
    if (k === 'terminal') return bindTerminal(s);
    if (k === 'upload') return bindUpload(s);
    if (k === 'js_console') return bindJsConsole(s);
    if (k === 'csp_audit') return bindCsp(s);
    if (k === 'brute_gate') return bindBrute(s);
    if (k === 'weak_id') return bindWeak(s);
    if (k === 'captcha_flow') return bindCaptcha(s);
    if (k === 'csrf_builder') return bindCsrf(s);
    if (k === 'bac_cookie') return bindBac(s);
    if (k === 'authbypass') return bindAuthbypass(s);
    if (k === 'api_lab') return bindApi(s);
    if (k === 'crypto_blocks') return bindCrypto(s);
  }

  /* ---------- 终端类关卡 ---------- */
  function terminalHTML(s) {
    const e = s.exploit;
    return `<div class="terminal">
      <div class="terminal-bar"><span class="term-dots"><i></i><i></i><i></i></span><span>dvwa-arena · simulated session</span></div>
      <div class="terminal-body">
        <label class="term-label" for="termInput">${escapeHtml(e.inputLabel || '输入')}</label>
        <form class="term-inputline" id="termForm" autocomplete="off">
          <span class="term-prompt" title="${escapeAttr(e.prompt || '')}">${escapeHtml(e.prompt || '>')}</span>
          <input class="term-input" id="termInput" name="input" type="text" placeholder="${escapeAttr(e.placeholder || '')}" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="${escapeAttr(e.inputLabel || '输入')}">
          <button class="term-submit" type="submit">${escapeHtml(e.actionLabel || '执行')}</button>
        </form>
        <div class="term-output" id="termOutput" aria-live="polite">${idleHTML()}</div>
      </div>
    </div>
    <p class="mini-note">本地模拟终端：不会执行真实命令或脚本，只推演输入如何改变服务端逻辑。</p>`;
  }
  function bindTerminal(s) {
    const form = $('#termForm');
    const input = $('#termInput');
    const out = $('#termOutput');
    if (!form || !input || !out) return;
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const v = input.value.trim();
      if (!v) {
        renderTerm(out, [{ type: 'err', text: '输入为空：先写出你想发送的参数。' }]);
        return;
      }
      const res = simulateTerminal(s.id, v);
      renderTerm(out, res.lines);
      if (res.ok) finishStep(s, 'exploit');
      input.focus();
    });
    setTimeout(() => input.focus({ preventScroll: true }), 80);
  }

  function simulateSqli(v) {
    const hasQ = v.includes("'");
    const hasUnion = /\bunion\b[\s\S]*\bselect\b/i.test(v);
    const hasOrTrue = /\bor\b[\s\S]*=/i.test(v);
    if (hasQ && hasUnion) {
      return { ok: true, lines: [
        { type: 'cmd', text: `SQL> SELECT first_name, last_name FROM users WHERE user_id = '${v}';` },
        { type: 'dim', text: '→ 查询成功，返回 5 行' },
        { gap: true },
        { type: 'ok', text: 'first_name | last_name | password (MD5)' },
        { text: 'admin      | admin     | 5f4dcc3b5aa765d61d8327deb882cf99' },
        { text: 'gordonb    | gordonb   | e99a18c428cb38d5f260853678922e03' },
        { text: '1337       | 1337      | 8d3533d75ae2c3966d7e0d4fcc69216b' },
        { text: 'pablo      | pablo     | 0d107d09f5bbe40cade3de5c71e9e9b7' },
        { text: 'smithy     | smithy    | 5f4dcc3b5aa765d61d8327deb882cf99' },
        { gap: true },
        { type: 'ok', text: '破防成功：花名册与 5 个口令哈希全部带出。' },
        { type: 'dim', text: '本地模拟回显；真实 DVWA 的具体返回依部署环境而定。' }
      ] };
    }
    if (hasQ && hasOrTrue) {
      return { ok: false, lines: [
        { type: 'cmd', text: `SQL> SELECT first_name, last_name FROM users WHERE user_id = '${v}';` },
        { text: 'admin | admin' }, { text: 'gordonb | gordonb' }, { text: '1337 | 1337' }, { text: 'pablo | pablo' }, { text: 'smithy | smithy' },
        { gap: true },
        { type: 'err', text: '恒真条件带出了全部姓名，但原查询只有 2 列姓名，还没有口令哈希。' },
        { type: 'dim', text: '用 UNION SELECT 追加你自己的两列：user, password。' }
      ] };
    }
    if (hasQ) {
      return { ok: false, lines: [
        { type: 'cmd', text: `SQL> SELECT first_name, last_name FROM users WHERE user_id = '${v}';` },
        { type: 'err', text: "You have an error in your SQL syntax ... near ''' (模拟报错)" },
        { type: 'dim', text: '引号闭合了，但后面还需要合法的 SQL 结构，例如 UNION SELECT user, password FROM users-- -' }
      ] };
    }
    if (/^\d+$/.test(v)) {
      return { ok: false, lines: [
        { text: 'First name: admin' }, { text: 'Surname: admin' },
        { type: 'dim', text: '只返回了 1 行。目标是把 users 表里的 5 行账号与口令哈希都带出来。' }
      ] };
    }
    return { ok: false, lines: [
      { text: `First name: ${v}` }, { text: 'Surname: ' },
      { type: 'dim', text: '输入只是普通字符串，没有改变 SQL 结构。试着用单引号闭合它。' }
    ] };
  }

  function simulateSqliBlind(v) {
    const hasQ = v.includes("'");
    const hasLogic = /\b(and|or)\b/i.test(v);
    const hasSleep = /\bsleep\s*[\(\s]\s*[1-9]\d*/i.test(v);
    if (hasQ && hasLogic && hasSleep) {
      return { ok: true, lines: [
        { type: 'cmd', text: `Cookie: id=${v}` },
        { type: 'dim', text: `SQL> SELECT first_name, last_name FROM users WHERE user_id = '${v}' LIMIT 1;` },
        { gap: true },
        { text: 'HTTP/1.1 200 OK' },
        { text: '响应耗时：≈ 3.04s（基线 ≈ 0.02s）' },
        { type: 'ok', text: '条件为真 → 数据库执行 SLEEP → 时间信道建立' },
        { type: 'dim', text: '模拟推演：把问题换成 SUBSTRING()/ASCII() 的逐位判断，就能还原数据库版本。' },
        { type: 'ok', text: '破防成功：页面没有回显数据，却用“停顿”回答了你的问题。' }
      ] };
    }
    if (hasSleep && !hasQ) {
      return { ok: false, lines: [
        { type: 'cmd', text: `Cookie: id=${v}` },
        { type: 'err', text: '语法错误（模拟）：字符串上下文缺少单引号闭合，SLEEP 没有执行。' },
        { type: 'dim', text: "Low 层的 id 被包在 '$id' 里，先用 ' 闭合再写 AND SLEEP(3)-- -。" }
      ] };
    }
    if (hasSleep && hasQ && !hasLogic) {
      return { ok: false, lines: [{ type: 'err', text: 'SLEEP 被当成了普通值，没有被 AND/OR 逻辑连接。' }] };
    }
    return { ok: false, lines: [
      { type: 'cmd', text: `Cookie: id=${v}` },
      { text: 'User ID is MISSING from the database.' },
      { type: 'dim', text: '页面没有报错，也没有延迟。试试用单引号闭合后拼接 AND SLEEP(3)。' }
    ] };
  }

  function simulateExec(v) {
    const hasSep = /(&&|\|\||;|\||\n)/.test(v);
    const wantsUser = /(whoami|\bid\b)/i.test(v);
    const wantsHost = /(hostname|uname\s+-n)/i.test(v);
    const hasAnyCmd = wantsUser || wantsHost || /(cat|ls|dir|uname)/i.test(v);
    const pingLines = [
      { type: 'cmd', text: `$ ping -c 4 ${v}` },
      { text: 'PING 127.0.0.1 (127.0.0.1) 56(84) bytes of data.' },
      { text: '64 bytes from 127.0.0.1: icmp_seq=1 ttl=64 time=0.031 ms' },
      { text: '64 bytes from 127.0.0.1: icmp_seq=2 ttl=64 time=0.028 ms' },
      { dim: true, type: 'dim', text: '... 4 packets transmitted, 4 received, 0% packet loss' }
    ];
    const cmdLines = [];
    if (wantsUser) cmdLines.push({ text: /\bid\b/i.test(v) && !/whoami/i.test(v) ? 'uid=33(www-data) gid=33(www-data) groups=33(www-data)' : 'www-data' });
    if (wantsHost) cmdLines.push({ text: 'dvwa-arena' });
    if (hasSep && wantsUser && wantsHost) {
      return { ok: true, lines: pingLines.concat([{ gap: true }], cmdLines, [
        { gap: true },
        { type: 'ok', text: '破防成功：Web 服务以 www-data 运行，主机名为 dvwa-arena。' },
        { type: 'dim', text: '模拟输出。真实环境中权限取决于部署方式，请仅在授权靶场练习。' }
      ]) };
    }
    if (hasSep && hasAnyCmd) {
      return { ok: false, lines: pingLines.concat([{ gap: true }], cmdLines, [
        { gap: true },
        { type: 'err', text: !wantsUser ? '拿到了主机信息，但还缺“运行用户”。追加 && whoami。' : '拿到了用户信息，但还缺“主机名”。追加 && hostname。' }
      ]) };
    }
    if (hasSep && !hasAnyCmd) {
      return { ok: false, lines: pingLines.concat([{ type: 'dim', text: '命令分隔符生效了，但后面没有可读结果的命令。追加 whoami && hostname。' }]) };
    }
    return { ok: false, lines: pingLines.concat([{ type: 'dim', text: '这只是正常的 ping 回显。shell 还把哪些符号当作命令分隔符？试试 && 或 ;。' }]) };
  }

  function simulateFi(v) {
    if (/fi\.php/i.test(v)) {
      return { ok: true, lines: [
        { type: 'cmd', text: `include('${v}');` },
        { gap: true },
        { text: '1.) Bond. James Bond' },
        { text: "2.) My name is Sherlock Holmes. It is my business to know what other people don't know." },
        { text: '3.) --LINE HIDDEN ;)--' },
        { text: '4.) The pool on the roof must have a leak.' },
        { text: "5.) The world isn't run by weapons anymore, or energy, or money. It's run by little ones and zeroes, little bits of data. It's all just electrons." },
        { gap: true },
        { type: 'ok', text: '破防成功：五句密语已读出（第 4 句在源码中以 Base64 保存，第 5 句是 HTML 注释）。' }
      ] };
    }
    if (/passwd/i.test(v)) {
      return { ok: false, lines: [
        { type: 'cmd', text: `include('${v}');` },
        { text: 'root:x:0:0:root:/root:/bin/bash' },
        { text: 'www-data:x:33:33:www-data:/var/www:/usr/sbin/nologin' },
        { type: 'err', text: '读到了系统账号文件，但本关目标是 hackable/flags/fi.php 里的五句密语。' }
      ] };
    }
    return { ok: false, lines: [
      { type: 'cmd', text: `include('${v}');` },
      { type: 'err', text: "Warning: include(...): failed to open stream: No such file or directory (模拟)" },
      { type: 'dim', text: '从 vulnerabilities/fi/ 出发，需要向上两级再进入 hackable/flags/fi.php。' }
    ] };
  }

  function simulateXssR(v) {
    if (XSS_RE.test(v)) {
      return { ok: true, lines: [
        { type: 'cmd', text: `GET /vulnerabilities/xss_r/?name=${v}` },
        { type: 'dim', text: `响应 HTML 片段：<pre>Hello ${v}</pre>` },
        { gap: true },
        { text: '[模拟浏览器] 解析服务器返回的 HTML …' },
        { text: '[模拟浏览器] 检测到可执行脚本 / 事件属性' },
        { type: 'ok', text: /\bdocument\.cookie\b/i.test(v) ? '模拟执行：alert(document.cookie) 已弹窗，Cookie 被脚本读取。' : '模拟执行：脚本 / 事件处理器被触发（alert 弹窗）。' },
        { gap: true },
        { type: 'ok', text: '破防成功：恶意输入随单次响应反射回页面，并在访客浏览器中执行。' },
        { type: 'dim', text: '仅为文字模拟，未在真实浏览器中执行任何脚本。' }
      ] };
    }
    return { ok: false, lines: [
      { type: 'cmd', text: `GET /vulnerabilities/xss_r/?name=${v}` },
      { type: 'dim', text: `响应 HTML 片段：<pre>Hello ${v}</pre>` },
      { type: 'dim', text: '它现在只是文字。要让浏览器把它当成代码，需要 HTML 标签或事件属性。' }
    ] };
  }

  function simulateXssS(v) {
    if (XSS_RE.test(v)) {
      const redirect = /\b(location|href|redirect)\b/i.test(v);
      return { ok: true, lines: [
        { type: 'cmd', text: `POST /vulnerabilities/xss_s/  txtName=${v}` },
        { type: 'dim', text: "INSERT INTO guestbook (comment, name) VALUES ('...', '<payload>') → OK" },
        { text: '留言墙已保存该署名。' },
        { gap: true },
        { text: '[模拟] 第 1 位访客打开留言板 …' },
        { type: 'ok', text: redirect ? '存储的脚本执行：页面被重定向到攻击者指定的外部地址（模拟）。' : '存储的脚本执行：alert 弹窗触发（模拟）。' },
        { text: '[模拟] 第 2 位访客打开留言板 … 同样中招。' },
        { gap: true },
        { type: 'ok', text: '破防成功：payload 已持久化，每个访问者都会加载并执行它。' }
      ] };
    }
    return { ok: false, lines: [
      { type: 'cmd', text: `POST /vulnerabilities/xss_s/  txtName=${v}` },
      { text: '留言已写入 guestbook，但内容只是普通文字。' },
      { type: 'dim', text: '把 HTML 标签或事件属性写进署名/留言，让它被浏览器当作代码解析。' }
    ] };
  }

  function simulateXssD(v) {
    const hashIdx = v.indexOf('#');
    const allowed = /^(french|english|german|spanish)$/i;
    if (hashIdx >= 0) {
      const serverPart = v.slice(0, hashIdx);
      const fragment = v.slice(hashIdx + 1);
      if (XSS_RE.test(fragment)) {
        return { ok: true, lines: [
          { type: 'cmd', text: `浏览器地址：?default=${v}` },
          { text: `浏览器发送给服务器：GET /vulnerabilities/xss_d/?default=${serverPart || 'English'}（# 之后不会发送）` },
          { type: 'dim', text: '服务端白名单校验通过，返回正常页面。' },
          { gap: true },
          { text: '[客户端 JS] location.href 包含完整地址（含 # 片段）' },
          { text: `[客户端 JS] document.write 把片段写入 <select>：${fragment}` },
          { type: 'ok', text: '模拟执行：片段中的脚本 / 事件被触发（alert(1)）。' },
          { gap: true },
          { type: 'ok', text: '破防成功：# 片段绕过服务端白名单，在浏览器 DOM 中执行。' }
        ] };
      }
      return { ok: false, lines: [
        { text: '服务端只收到 # 之前的部分，白名单放行。' },
        { type: 'dim', text: '但 # 之后的片段里没有可执行的 HTML 标签或事件属性。' }
      ] };
    }
    if (XSS_RE.test(v)) {
      return { ok: false, lines: [
        { type: 'cmd', text: `GET /vulnerabilities/xss_d/?default=${v}` },
        { type: 'err', text: '服务端白名单拦截：default 只接受 French / English / German / Spanish。' },
        { type: 'dim', text: '已重定向回 ?default=English。试试把 payload 放进不会发给服务器的 # 片段。' }
      ] };
    }
    if (allowed.test(v.trim())) {
      return { ok: false, lines: [
        { type: 'dim', text: `页面正常显示语言选项：${v}，没有触发脚本。` },
        { type: 'dim', text: '服务器只检查 default 参数；客户端还会读取完整的 location.href。' }
      ] };
    }
    return { ok: false, lines: [
      { type: 'err', text: '服务端白名单拒绝：只允许 French / English / German / Spanish。' }
    ] };
  }

  function simulateOpenRedirect(v) {
    if (!/info\.php/i.test(v)) {
      return { ok: false, lines: [
        { type: 'err', text: 'HTTP/1.1 500 Internal Server Error' },
        { text: 'You can only redirect to the info page.' },
        { type: 'dim', text: "High 层只检查目标字符串里是否包含 info.php，并不检查它最终指向哪里。" }
      ] };
    }
    const external = /^(https?:)?\/\//i.test(v) && !/^(https?:)?\/\/(localhost|127\.0\.0\.1|dvwa)/i.test(v);
    if (external) {
      return { ok: true, lines: [
        { type: 'cmd', text: `GET /vulnerabilities/open_redirect/?redirect=${v}` },
        { text: 'HTTP/1.1 302 Found' },
        { text: `Location: ${v}` },
        { gap: true },
        { text: '[模拟] 浏览器跟随 Location → 离开 DVWA 站点，抵达外部页面。' },
        { type: 'ok', text: '破防成功：目标字符串包含 info.php 通过了检查，但 Location 指向站外。' },
        { type: 'dim', text: '钓鱼者常把这种链接伪装成“可信站点的跳转链接”。' }
      ] };
    }
    if (/info\.php/i.test(v)) {
      return { ok: false, lines: [
        { text: 'HTTP/1.1 302 Found' },
        { text: `Location: ${v}` },
        { type: 'dim', text: '这只是跳到了站内的 info.php（或路径不明确），用户没有离开站点。把它放进外部主机的 URL 里，例如 https://evil.example/?next=info.php。' }
      ] };
    }
    return { ok: false, lines: [{ type: 'err', text: '未触发跳转。' }] };
  }

  function simulateTerminal(id, v) {
    switch (id) {
      case 'sqli': return simulateSqli(v);
      case 'sqli_blind': return simulateSqliBlind(v);
      case 'exec': return simulateExec(v);
      case 'fi': return simulateFi(v);
      case 'xss_r': return simulateXssR(v);
      case 'xss_s': return simulateXssS(v);
      case 'xss_d': return simulateXssD(v);
      case 'open_redirect': return simulateOpenRedirect(v);
      default: return { ok: false, lines: [{ type: 'err', text: '未实现的模拟。' }] };
    }
  }

  /* ---------- 文件上传伪造 ---------- */
  function uploadHTML(s) {
    const e = s.exploit;
    const group = (field, title, options) => `<div class="forge-field"><span>${title}</span><div class="chip-list">${options.map((o, i) => `<button class="chip-btn" type="button" data-forge="${field}" data-value="${escapeAttr(o.v)}">${escapeHtml(o.label)}</button>`).join('')}</div></div>`;
    return `<div class="forge-grid">
        ${group('filename', '文件名（后缀）', e.filenameOptions)}
        ${group('mime', '声明的 Content-Type', e.mimeOptions)}
        ${group('content', '文件内容', e.contentOptions)}
      </div>
      <div class="widget-actions"><button class="btn btn-primary" type="button" id="uploadRun">伪造并上传 ${icon('arrow')}</button><button class="btn btn-ghost btn-small" type="button" id="uploadClear">清空选择</button></div>
      <div class="term-output output-wrap" id="uploadOut">${idleHTML('_ 选择三个部件，拼出一只“图片木马”…')}</div>`;
  }
  function bindUpload(s) {
    const e = s.exploit;
    const sel = { filename: null, mime: null, content: null };
    const out = $('#uploadOut');
    $$('[data-forge]', $('#stepBody')).forEach(btn => {
      btn.addEventListener('click', () => {
        const f = btn.dataset.forge;
        sel[f] = btn.dataset.value;
        $$(`[data-forge="${f}"]`, $('#stepBody')).forEach(b => b.classList.toggle('is-selected', b === btn));
      });
    });
    const clear = $('#uploadClear');
    if (clear) clear.addEventListener('click', () => {
      sel.filename = sel.mime = sel.content = null;
      $$('[data-forge]', $('#stepBody')).forEach(b => b.classList.remove('is-selected'));
      renderTerm(out, [{ type: 'idle', text: '_ 已清空选择。' }]);
    });
    const run = $('#uploadRun');
    if (run) run.addEventListener('click', () => {
      if (!sel.filename || !sel.mime || !sel.content) {
        renderTerm(out, [{ type: 'err', text: '先把文件名、Content-Type 与内容三个部件都选好。' }]);
        return;
      }
      const ext = (sel.filename.split('.').pop() || '').toLowerCase();
      const extOk = ['jpg', 'jpeg', 'png'].includes(ext);
      const mimeOk = /^image\/(jpeg|png)$/.test(sel.mime);
      const content = (e.contentOptions.find(o => o.v === sel.content) || {}).label || '';
      const magicOk = content.startsWith('GIF89a');
      const hasPhp = content.includes('<?php');
      const base = [{ type: 'cmd', text: `upload: ${sel.filename} · ${sel.mime} · ${content.length} bytes` }];
      if (!extOk) {
        renderTerm(out, base.concat([{ type: 'err', text: 'High 校验失败：仅允许 jpg / jpeg / png 后缀，.php 被拒绝。' }, { type: 'dim', text: '换一个图片后缀，同时想清楚：后缀只是第一道检查。' }]));
        return;
      }
      if (!mimeOk) {
        renderTerm(out, base.concat([{ type: 'err', text: 'MIME 校验失败：Content-Type 必须是 image/jpeg 或 image/png。' }]));
        return;
      }
      if (!magicOk) {
        renderTerm(out, base.concat([{ type: 'err', text: 'getimagesize() 返回 false：文件头不是可识别的图片格式，上传被拒绝。' }, { type: 'dim', text: '在 PHP 代码前加一个图片魔数（例如 GIF89a），让 getimagesize() 能识别。' }]));
        return;
      }
      if (!hasPhp) {
        renderTerm(out, base.concat([{ type: 'ok', text: '后缀、MIME、getimagesize() 全部通过，文件已保存。' }, { type: 'err', text: '但内容里没有任何可执行代码——它真的只是一张普通图片，破防未成立。' }]));
        return;
      }
      renderTerm(out, base.concat([
        { type: 'ok', text: 'High 校验通过：后缀 .jpg / MIME image/jpeg / getimagesize() 识别成功' },
        { text: '文件已保存到 hackable/uploads/（模拟：随机命名，保留 .jpg 后缀）' },
        { gap: true },
        { text: '结合文件包含（FI）加载该文件 → PHP 代码被解析执行（模拟）' },
        { type: 'ok', text: '破防成功：图片头只是伪装，附加的 PHP 代码仍然保留在文件里。' },
        { type: 'dim', text: '在真实 DVWA 中，上传 .jpg 后需配合文件包含才能触发执行；请只在本地靶场练习。' }
      ]));
      finishStep(s, 'exploit');
    });
  }

  /* ---------- 客户端 JS 控制台 ---------- */
  function jsConsoleHTML(s) {
    const initialPhrase = 'ChangeMe';
    const initialToken = md5(rot13(initialPhrase));
    return `<div class="js-console">
      <div class="js-console-head"><span>dvwa://javascript/low · console</span><button class="console-run" type="button" id="jsRun">${icon('play')}generate_token()</button></div>
      <div class="console-log" id="jsLog"><span class="term-line is-dim">function generate_token(){ token = md5(rot13(phrase)); }</span></div>
    </div>
    <form class="js-form" id="jsForm" autocomplete="off">
      <div class="field-row">
        <div class="field-group"><label class="field-label" for="jsPhrase">Phrase</label><input class="text-input" id="jsPhrase" type="text" value="${initialPhrase}" spellcheck="false"></div>
        <div class="field-group"><label class="field-label" for="jsToken">Token</label><input class="text-input" id="jsToken" type="text" value="${initialToken}" spellcheck="false"></div>
      </div>
      <div class="widget-actions">
        <button class="btn btn-primary" type="submit">提交表单 ${icon('arrow')}</button>
        <button class="btn btn-ghost btn-small" type="button" id="jsReset">重置输入</button>
      </div>
    </form>
    <div class="term-output output-wrap" id="jsOut">${idleHTML('_ 页面提示：Submit the word "success" to win.')}</div>`;
  }
  function bindJsConsole(s) {
    const phrase = $('#jsPhrase'), token = $('#jsToken'), log = $('#jsLog'), out = $('#jsOut'), form = $('#jsForm');
    const appendLog = (text, cls) => {
      const line = document.createElement('span');
      line.className = 'term-line' + (cls ? ' is-' + cls : '');
      line.textContent = text;
      log.appendChild(line);
    };
    const run = $('#jsRun');
    if (run) run.addEventListener('click', () => {
      const val = phrase.value;
      const nextToken = md5(rot13(val));
      token.value = nextToken;
      appendLog(`[console] generate_token() → md5(rot13("${val}")) = ${nextToken}`, 'ok');
    });
    const reset = $('#jsReset');
    if (reset) reset.addEventListener('click', () => {
      phrase.value = 'ChangeMe';
      token.value = md5(rot13('ChangeMe'));
      log.innerHTML = '';
      appendLog('function generate_token(){ token = md5(rot13(phrase)); }', 'dim');
      renderTerm(out, [{ type: 'idle', text: '_ 已重置输入。' }]);
    });
    if (!form) return;
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const p = phrase.value;
      const t = token.value.trim();
      const expected = md5(rot13('success'));
      if (p === 'success' && t === expected) {
        renderTerm(out, [
          { type: 'cmd', text: `POST phrase=${p}&token=${t}` },
          { type: 'ok', text: 'Well done!' },
          { gap: true },
          { type: 'ok', text: '破防成功：你在客户端复现了 generate_token()，算出了合法令牌。' },
          { type: 'dim', text: 'token 只是 md5(rot13("success"))；真正的问题不是哈希太弱，而是校验全在客户端。' }
        ]);
        finishStep(s, 'exploit');
      } else if (p !== 'success') {
        renderTerm(out, [
          { type: 'err', text: 'You got the phrase wrong.' },
          { type: 'dim', text: '提示：目标短语是 success；改完 Phrase 后别忘了同步 Token。' }
        ]);
      } else {
        renderTerm(out, [
          { type: 'err', text: 'Invalid token.' },
          { type: 'dim', text: 'Phrase 已经是 success，但 Token 还是旧的。点控制台的 generate_token() 让它同步。' }
        ]);
      }
    });
  }

  /* ---------- CSP 策略审计 ---------- */
  function cspHTML(s) {
    const e = s.exploit;
    const options = e.options.map((o, i) => `<button class="option-card" type="button" data-csp="${i}">
      <span class="option-key">${'ABCD'[i]}</span>
      <span class="option-body">${escapeHtml(o.label)}<span class="option-sub">${escapeHtml(o.meta)} · ${escapeHtml(o.desc)}</span></span>
    </button>`).join('');
    return `<div class="cookie-card">Content-Security-Policy: script-src 'self' https://cdn.arena.test</div>
      <div class="options" id="cspOptions" style="margin-top:12px">${options}</div>
      <div class="widget-actions"><button class="btn btn-primary" type="button" id="cspRun">加载选中的脚本 ${icon('arrow')}</button></div>
      <div class="term-output output-wrap" id="cspOut">${idleHTML('_ 选择一个你认为会被浏览器执行的候选脚本…')}</div>`;
  }
  function bindCsp(s) {
    const e = s.exploit;
    const options = $$('#cspOptions .option-card', $('#stepBody'));
    const out = $('#cspOut');
    let picked = -1;
    options.forEach(btn => btn.addEventListener('click', () => {
      picked = Number(btn.dataset.csp);
      options.forEach(b => b.classList.remove('is-selected', 'is-wrong'));
      btn.classList.add('is-selected');
    }));
    const run = $('#cspRun');
    if (run) run.addEventListener('click', () => {
      const base = [{ type: 'cmd', text: "CSP: script-src 'self' https://cdn.arena.test" }];
      if (picked < 0) { renderTerm(out, base.concat([{ type: 'err', text: '先选择一个候选脚本。' }])); return; }
      if (picked === e.answer) {
        options[picked].classList.remove('is-selected'); options[picked].classList.add('is-correct'); options[picked].disabled = true;
        renderTerm(out, base.concat([
          { type: 'ok', text: "来源检查：https://cdn.arena.test 命中 script-src 白名单" },
          { type: 'ok', text: 'MIME 检查：application/javascript → 允许作为脚本执行' },
          { type: 'ok', text: '模拟结果：外部脚本加载并执行成功。' },
          { gap: true },
          { type: 'ok', text: '破防成功：白名单源上的合法 JS 文件被放行。' },
          { type: 'dim', text: '如果白名单过宽（允许了用户可上传内容的站点），攻击者就能借它托管恶意脚本。' }
        ]));
        finishStep(s, 'exploit');
      } else {
        const messages = [
          "内联脚本被拦截：策略没有 'unsafe-inline'，也没有匹配的 nonce / hash。",
          '',
          '来源命中白名单，但服务器以 text/plain 返回；浏览器拒绝执行非 JavaScript MIME 的文件。',
          '来源 https://evil.example 不在 script-src 白名单中，请求被 CSP 阻止。'
        ];
        options[picked].classList.remove('is-selected'); options[picked].classList.add('is-wrong');
        renderTerm(out, base.concat([{ type: 'err', text: messages[picked] || '脚本未被允许执行。' }]));
      }
    });
  }

  /* ---------- 登录爆破 ---------- */
  function bruteHTML(s) {
    const e = s.exploit;
    return `<div class="status-strip">
        <span class="status-pill"><i></i>无验证码</span>
        <span class="status-pill"><i></i>无失败锁定</span>
        <span class="status-pill"><i></i>无请求延迟</span>
      </div>
      <form class="login-box" id="bruteForm" autocomplete="off">
        <div class="login-fixed"><span>Username: <strong>admin</strong></span><span>DVWA · brute force (simulated)</span></div>
        <label class="term-label" for="bruteInput">Password</label>
        <div class="term-inputline">
          <span class="term-prompt">password=</span>
          <input class="term-input" id="bruteInput" type="text" placeholder="输入口令或点选下方候选" spellcheck="false" autocomplete="off">
          <button class="term-submit" type="submit">尝试登录</button>
        </div>
        <div class="chip-row" id="bruteChips">${e.candidates.map(c => `<button class="chip-btn" type="button" data-pw="${escapeAttr(c)}">${escapeHtml(c)}</button>`).join('')}</div>
        <div class="brute-attempts"><span>尝试次数：<strong id="bruteCount">0</strong></span><span>响应时间：≈ 0.04s · 无限重试</span></div>
      </form>
      <div class="term-output output-wrap" id="bruteOut">${idleHTML('_ 闸门已就绪：输入候选口令并尝试登录…')}</div>`;
  }
  function bindBrute(s) {
    const e = s.exploit;
    const form = $('#bruteForm'), input = $('#bruteInput'), out = $('#bruteOut'), countEl = $('#bruteCount');
    const log = [];
    $$('#bruteChips .chip-btn', $('#stepBody')).forEach(btn => btn.addEventListener('click', () => {
      input.value = btn.dataset.pw; input.focus();
    }));
    if (!form) return;
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const pw = input.value.trim();
      if (!pw) { renderTerm(out, [{ type: 'err', text: '先输入一个候选口令。' }]); return; }
      const ok = pw === e.answer;
      log.push({ pw, ok });
      if (countEl) countEl.textContent = String(log.length);
      const lines = [];
      log.forEach((item, i) => {
        lines.push({ type: 'cmd', text: `[#${i + 1}] POST username=admin&password=${item.pw}&Login=Login` });
        if (item.ok) lines.push({ type: 'ok', text: 'Welcome to the password protected area admin' });
        else lines.push({ type: 'err', text: 'Username and/or password incorrect.' });
      });
      if (ok) {
        lines.push({ gap: true });
        lines.push({ type: 'ok', text: `破防成功：第 ${log.length} 次尝试命中了弱口令 “${e.answer}”。` });
        lines.push({ type: 'dim', text: '没有锁定、没有延迟、没有验证码——字典里的每个词都只需要一次请求。' });
        renderTerm(out, lines);
        finishStep(s, 'exploit');
      } else {
        lines.push({ gap: true });
        lines.push({ type: 'dim', text: '闸门连停顿都没有，继续试下一个候选。' });
        renderTerm(out, lines);
      }
      input.select();
    });
  }

  /* ---------- 弱会话 ID ---------- */
  function weakHTML(s) {
    return `<div class="cookie-card">Set-Cookie: dvwaSession=1
当前身份：1 号访客（服务端 last_session_id = 1）</div>
      <div class="field-row" style="margin-top:12px">
        <div class="field-group">
          <label class="field-label" for="weakInput">伪造 Cookie 值</label>
          <input class="text-input" id="weakInput" type="text" placeholder="例如：dvwaSession=2" spellcheck="false" autocomplete="off">
        </div>
      </div>
      <div class="widget-actions"><button class="btn btn-primary" type="button" id="weakRun">带入浏览器并刷新 ${icon('arrow')}</button></div>
      <div class="term-output output-wrap" id="weakOut">${idleHTML('_ 观察 dvwaSession 的生成规律，猜出下一位用户的会话值…')}</div>`;
  }
  function bindWeak(s) {
    const input = $('#weakInput'), out = $('#weakOut'), run = $('#weakRun');
    if (!run) return;
    const go = () => {
      const raw = input.value.trim();
      if (!raw) { renderTerm(out, [{ type: 'err', text: '先用 dvwaSession=... 猜一个值。' }]); return; }
      const val = raw.replace(/^dvwaSession\s*=\s*/i, '').trim();
      if (val === '2') {
        renderTerm(out, [
          { type: 'cmd', text: 'Cookie: dvwaSession=2' },
          { text: 'GET /vulnerabilities/weak_id/' },
          { type: 'ok', text: '[模拟] 服务端按 dvwaSession 查找会话 → 命中 2 号访客' },
          { text: 'Welcome, user #2（模拟）' },
          { gap: true },
          { type: 'ok', text: '破防成功：自增的会话编号被猜中，你借用了下一位访客的会话。' },
          { type: 'dim', text: 'Low 层的 dvwaSession 只是 1、2、3… 自增；Medium 换成时间戳，High 换成 md5(计数器)，输入空间仍然很小。' }
        ]);
        finishStep(s, 'exploit');
      } else if (val === '1') {
        renderTerm(out, [{ type: 'cmd', text: 'Cookie: dvwaSession=1' }, { type: 'dim', text: '这仍然是你自己的会话（1 号访客）。下一位用户的 ID 会是多少？' }]);
      } else if (/^\d+$/.test(val)) {
        renderTerm(out, [{ type: 'cmd', text: `Cookie: dvwaSession=${val}` }, { type: 'err', text: '该会话不存在：目前只发放到 2 号。试试紧邻的数值。' }]);
      } else {
        renderTerm(out, [{ type: 'err', text: 'Cookie 值应为整数，或带 dvwaSession= 前缀，例如 dvwaSession=2。' }]);
      }
    };
    run.addEventListener('click', go);
    input.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); go(); } });
  }

  /* ---------- 不安全验证码：三层请求构造 ---------- */
  function captchaHTML(s) {
    return `<div class="round-strip" id="capRounds"></div>
      <div class="round-prompt" id="capPrompt"></div>
      <div class="options" id="capOptions"></div>
      <div class="widget-actions">
        <button class="btn btn-primary" type="button" id="capRun">发送请求 ${icon('arrow')}</button>
        <button class="btn btn-ghost btn-small" type="button" id="capReset">回到第一层</button>
      </div>
      <div class="term-output output-wrap" id="capOut">${idleHTML('_ 按 Low → Medium → High 的顺序，为每层挑选能绕过验证码的请求…')}</div>`;
  }
  function captchaFail(roundIdx, picked) {
    const map = {
      0: {
        0: '你只是按流程进入了第二步确认页，密码还没有被修改。目标是直接调用真正改密的 step=2 分支。',
        2: '验证码校验失败，第一步没有通过，无法进入改密流程。',
        3: '不存在 step=3 分支，什么也没有发生。'
      },
      1: {
        0: 'You have not passed the CAPTCHA.（step=2 检查了 passed_captcha，但请求里没有这个字段）',
        2: 'reCAPTCHA 响应错误，第一步校验失败。'
      },
      2: {
        0: 'High 层已不再处理 step=2 分支，这次请求不会改密。',
        1: 'g-recaptcha-response 对了，但源码里的后门还要求 User-Agent == reCAPTCHA。',
        3: '验证码为空，第三方校验失败。'
      }
    };
    return (map[roundIdx] && map[roundIdx][picked]) || '请求失败：没有绕过当前层的校验。';
  }
  function bindCaptcha(s) {
    const e = s.exploit;
    const roundsEl = $('#capRounds'), promptEl = $('#capPrompt'), optionsEl = $('#capOptions');
    const runBtn = $('#capRun'), resetBtn = $('#capReset'), out = $('#capOut');
    let roundIdx = 0;
    let picked = -1;
    let locked = false;
    const roundLabels = ['Low · 两步流程', 'Medium · 客户端状态', 'High · 合并步骤与后门'];

    function drawRounds() {
      roundsEl.innerHTML = e.rounds.map((r, i) => {
        const cls = i === roundIdx ? ' is-active' : (i < roundIdx ? ' is-done' : '');
        return `<span class="round-pill${cls}">${escapeHtml(roundLabels[i] || r.label)}</span>` + (i < e.rounds.length - 1 ? '<span class="round-sep"></span>' : '');
      }).join('');
    }
    function drawRound() {
      const r = e.rounds[roundIdx];
      locked = false;
      picked = -1;
      drawRounds();
      promptEl.textContent = r.prompt;
      optionsEl.innerHTML = r.options.map((o, i) => `<button class="option-card" type="button" data-cap-opt="${i}">
        <span class="option-key">${'ABCD'[i]}</span>
        <span class="option-body">${escapeHtml(o.title)}<span class="option-sub">${escapeHtml(o.req)} — ${escapeHtml(o.desc)}</span></span>
      </button>`).join('');
      $$('.option-card', optionsEl).forEach(btn => btn.addEventListener('click', () => {
        if (locked) return;
        picked = Number(btn.dataset.capOpt);
        $$('.option-card', optionsEl).forEach(b => b.classList.remove('is-selected', 'is-wrong'));
        btn.classList.add('is-selected');
      }));
      runBtn.disabled = false;
      runBtn.innerHTML = `发送请求 ${icon('arrow')}`;
      runBtn.dataset.mode = 'send';
      renderTerm(out, [{ type: 'idle', text: `_ 当前第 ${roundIdx + 1} / ${e.rounds.length} 层：${roundLabels[roundIdx]}` }]);
    }

    if (runBtn) runBtn.addEventListener('click', () => {
      if (runBtn.dataset.mode === 'next') {
        roundIdx += 1;
        drawRound();
        return;
      }
      if (locked) return;
      if (picked < 0) {
        renderTerm(out, [{ type: 'err', text: '先选择一个要发送的请求。' }]);
        return;
      }
      const r = e.rounds[roundIdx];
      const opt = r.options[picked];
      const cards = $$('.option-card', optionsEl);
      if (picked === r.answer) {
        locked = true;
        cards.forEach((b, i) => {
          b.disabled = true;
          b.classList.remove('is-selected', 'is-wrong');
          if (i === r.answer) b.classList.add('is-correct'); else b.classList.add('is-dim');
        });
        renderTerm(out, [
          { type: 'cmd', text: `${r.label}: ${opt.req}` },
          { type: 'ok', text: 'Password Changed.（模拟）' },
          { gap: true },
          { type: 'ok', text: r.explain },
          { type: 'dim', text: '仅为教学模拟：请求未离开本页，也不会修改任何真实账户。' }
        ]);
        const isLast = roundIdx === e.rounds.length - 1;
        if (isLast) {
          runBtn.disabled = true;
          runBtn.innerHTML = `${icon('check')}三层绕过完成`;
          finishStep(s, 'exploit');
        } else {
          runBtn.innerHTML = `进入下一层 ${icon('arrow')}`;
          runBtn.dataset.mode = 'next';
        }
      } else {
        const card = cards[picked];
        card.classList.remove('is-wrong'); void card.offsetWidth; card.classList.add('is-wrong');
        renderTerm(out, [
          { type: 'cmd', text: `${r.label}: ${opt.req}` },
          { type: 'err', text: captchaFail(roundIdx, picked) },
          { type: 'dim', text: '修改请求后重试，或展开上方提示。' }
        ]);
      }
    });

    if (resetBtn) resetBtn.addEventListener('click', () => { roundIdx = 0; drawRound(); });
    drawRound();
  }

  /* ---------- CSRF 诱饵构造 ---------- */
  function csrfHTML(s) {
    return `<div class="cookie-card">目标：让已登录的 admin 在不知情时把口令改成你指定的值。
接口：GET /vulnerabilities/csrf/  ·  无 CSRF token  ·  无来源校验</div>
      <div class="field-row" style="margin-top:12px">
        <div class="field-group"><label class="field-label" for="csrfNew">password_new</label><input class="text-input" id="csrfNew" type="text" placeholder="hacked" spellcheck="false" autocomplete="off"></div>
        <div class="field-group"><label class="field-label" for="csrfConf">password_conf</label><input class="text-input" id="csrfConf" type="text" placeholder="hacked" spellcheck="false" autocomplete="off"></div>
      </div>
      <div class="request-preview" id="csrfPreview"></div>
      <div class="widget-actions"><button class="btn btn-primary" type="button" id="csrfRun">投递诱饵 ${icon('arrow')}</button></div>
      <div class="term-output output-wrap" id="csrfOut">${idleHTML('_ 把两次密码设成同一个值，构造一条让管理员“顺手”改密的请求…')}</div>`;
  }
  function bindCsrf(s) {
    const newIn = $('#csrfNew'), confIn = $('#csrfConf'), preview = $('#csrfPreview'), out = $('#csrfOut'), run = $('#csrfRun');
    function updatePreview() {
      const a = encodeURIComponent(newIn.value || '…');
      const b = encodeURIComponent(confIn.value || '…');
      preview.innerHTML = `诱饵链接：<strong>http://dvwa.local/vulnerabilities/csrf/?password_new=${escapeHtml(a)}&amp;password_conf=${escapeHtml(b)}&amp;Change=Change</strong>`;
    }
    [newIn, confIn].forEach(el => el.addEventListener('input', updatePreview));
    updatePreview();
    if (!run) return;
    run.addEventListener('click', () => {
      const a = newIn.value, b = confIn.value;
      if (!a || !b) { renderTerm(out, [{ type: 'err', text: 'password_new 与 password_conf 都不能为空。' }]); return; }
      if (a !== b) { renderTerm(out, [{ type: 'err', text: 'Passwords did not match.（两次确认不一致，服务端不会改密）' }]); return; }
      const encA = encodeURIComponent(a), encB = encodeURIComponent(b);
      renderTerm(out, [
        { type: 'cmd', text: `<img src="http://dvwa.local/vulnerabilities/csrf/?password_new=${encA}&password_conf=${encB}&Change=Change">` },
        { type: 'dim', text: '管理员已登录 DVWA，浏览器在加载“图片”时自动发出请求…' },
        { text: 'Cookie: PHPSESSID=…; security=low （浏览器自动携带）' },
        { type: 'ok', text: '服务端响应：Password Changed.' },
        { gap: true },
        { type: 'ok', text: '破防成功：已登录用户的口令被改成了你指定的值（模拟）。' },
        { type: 'dim', text: '这里利用了“浏览器自动带 Cookie + 服务端只看 Cookie”的组合；改密这类操作本就不该用 GET。' }
      ]);
      finishStep(s, 'exploit');
    });
  }

  /* ---------- 越权访问：Cookie 伪造 ---------- */
  function bacHTML(s) {
    return `<div class="cookie-card">当前登录：gordonb（普通用户）
请求目标：GET /vulnerabilities/bac/?user_id=1&action=View+Profile
档案所有者：user_id = 1（admin）</div>
      <div class="cookie-grid">
        <div><label class="field-label" for="bacRole">Cookie · user_role</label><input class="text-input" id="bacRole" type="text" value="regular_user" spellcheck="false" autocomplete="off"></div>
        <div><label class="field-label" for="bacId">Cookie · user_id</label><input class="text-input" id="bacId" type="text" value="2" spellcheck="false" autocomplete="off"></div>
      </div>
      <div class="request-preview" id="bacPreview"></div>
      <div class="widget-actions"><button class="btn btn-primary" type="button" id="bacRun">发送请求 ${icon('arrow')}</button></div>
      <div class="term-output output-wrap" id="bacOut">${idleHTML('_ 服务端究竟相信了哪个 Cookie？改一改，再请求 1 号档案…')}</div>`;
  }
  function bindBac(s) {
    const target = s.exploit.targetId || '1';
    const roleIn = $('#bacRole'), idIn = $('#bacId'), preview = $('#bacPreview'), out = $('#bacOut'), run = $('#bacRun');
    function updatePreview() {
      preview.innerHTML = `请求：<strong>GET /vulnerabilities/bac/?user_id=${escapeHtml(target)}&amp;action=View+Profile</strong><br>Cookie：<strong>user_role=${escapeHtml(roleIn.value || '')}; user_id=${escapeHtml(idIn.value || '')}</strong>`;
    }
    [roleIn, idIn].forEach(el => el.addEventListener('input', updatePreview));
    updatePreview();
    if (!run) return;
    run.addEventListener('click', () => {
      const role = roleIn.value.trim();
      const uid = idIn.value.trim();
      const roleOk = role.toLowerCase() === 'admin';
      const idOk = uid === target;
      const base = [
        { type: 'cmd', text: `GET /vulnerabilities/bac/?user_id=${target}&action=View+Profile` },
        { type: 'cmd', text: `Cookie: user_role=${role || '(empty)'}; user_id=${uid || '(empty)'}` }
      ];
      if (roleOk || idOk) {
        const lines = base.concat([
          { gap: true },
          { text: 'HTTP/1.1 200 OK' },
          { text: 'User ID: 1 | Name: admin admin | Role shown: admin' },
          { gap: true }
        ]);
        if (idOk) lines.push({ type: 'ok', text: '服务端相信了 Cookie 里的 user_id=1（Low/High 的身份信任缺陷），把 1 号档案交给了你。' });
        if (roleOk) lines.push({ type: 'ok', text: '服务端直接相信了 Cookie 里的 user_role=admin（页面/Medium 的角色信任缺陷），放宽了访问限制。' });
        lines.push({ type: 'ok', text: '破防成功：你以 gordonb 的身份看到了 admin 的档案（模拟）。' });
        lines.push({ type: 'dim', text: '身份与角色都应由服务端会话决定；客户端 Cookie 只是可篡改的请求数据。' });
        renderTerm(out, lines);
        finishStep(s, 'exploit');
      } else if (uid === '2') {
        renderTerm(out, base.concat([
          { gap: true },
          { type: 'err', text: 'HTTP/1.1 403 Forbidden · Access denied：你只能查看自己的档案（user_id=2）。' },
          { type: 'dim', text: 'Cookie 里的 user_id 和 user_role 都由客户端控制。试着把 user_id 改成 1，或把 user_role 改成 admin。' }
        ]));
      } else {
        renderTerm(out, base.concat([
          { gap: true },
          { type: 'err', text: 'HTTP/1.1 403 Forbidden · Access denied.' },
          { type: 'dim', text: '目标档案的 user_id 是 1，或者让 user_role 变成 admin。' }
        ]));
      }
    });
  }

  /* ---------- 授权绕过：端点探测台 ---------- */
  function authbypassHTML(s) {
    const e = s.exploit;
    return `<div class="cookie-card">当前身份：gordonb（非管理员） · 当前安全等级：High
管理页面与 GET 数据接口都已封锁；请找出仍可越权的入口。</div>
      <div class="endpoint-list" id="authEndpoints" style="margin-top:12px">
        ${e.options.map((o, i) => `<button class="endpoint-btn" type="button" data-endpoint="${i}">
          <span class="method is-${o.method.toLowerCase()}">${escapeHtml(o.method)}</span>
          <span class="endpoint-text"><strong>${escapeHtml(o.label)}</strong><code>/${escapeHtml(o.path)}</code><small>${escapeHtml(o.desc)}</small></span>
        </button>`).join('')}
      </div>
      <div class="term-output output-wrap" id="authOut">${idleHTML('_ 依次探测三个入口，观察哪一个没有返回 403…')}</div>`;
  }
  function bindAuthbypass(s) {
    const e = s.exploit;
    const out = $('#authOut');
    const buttons = $$('#authEndpoints .endpoint-btn', $('#stepBody'));
    buttons.forEach(btn => btn.addEventListener('click', () => {
      const o = e.options[Number(btn.dataset.endpoint)];
      const base = [{ type: 'cmd', text: `${o.method} /${o.path}` }];
      if (o.id === 'update') {
        buttons.forEach(b => { b.disabled = true; });
        btn.classList.add('is-correct');
        renderTerm(out, base.concat([
          { type: 'dim', text: 'Content-Type: application/json' },
          { type: 'dim', text: '{"id":1,"first_name":"Harry","surname":"Hacker"}' },
          { gap: true },
          { text: 'HTTP/1.1 200 OK' },
          { type: 'ok', text: '{"result":"ok"}' },
          { gap: true },
          { type: 'ok', text: '破防成功：修改用户资料的 POST 接口没有做管理员校验，gordonb 改掉了 1 号用户的数据（模拟）。' },
          { type: 'dim', text: 'Low 只隐藏菜单；Medium 锁了页面却漏了 get_user_data.php；High 锁了读接口，却漏了写接口。' }
        ]));
        finishStep(s, 'exploit');
      } else {
        btn.classList.remove('is-wrong'); void btn.offsetWidth; btn.classList.add('is-wrong');
        renderTerm(out, base.concat([
          { gap: true },
          { type: 'err', text: 'HTTP/1.1 403 Forbidden' },
          { text: '{"result":"fail","error":"Access denied"}' },
          { type: 'dim', text: 'High 层对页面和 GET 读取接口都做了 dvwaCurrentUser() == admin 检查。把注意力放到“写”接口上。' }
        ]));
      }
    }));
  }

  /* ---------- API 安全：三任务工坊 ---------- */
  function apiHTML(s) {
    return `<div class="round-strip" id="apiBar"></div>
      <div id="apiStage"></div>
      <div class="term-output output-wrap" id="apiOut">${idleHTML('_ 三个任务：版本探测 → 批量赋值 → 健康检查命令注入…')}</div>`;
  }
  function bindApi(s) {
    const e = s.exploit;
    const bar = $('#apiBar'), stage = $('#apiStage'), out = $('#apiOut');
    const labels = ['任务 1 · 版本探测', '任务 2 · 批量赋值', '任务 3 · 健康检查注入'];
    const idles = ['_ 先找一个仍泄露口令哈希的接口版本…', '_ 更新资料时，加上哪个字段才能把自己变成管理员？', '_ 构造 target，让健康检查执行一条额外的系统命令…'];
    let round = 0;
    let picked = -1;
    let nextReady = false;

    function drawBar() {
      bar.innerHTML = labels.map((l, i) => `<span class="round-pill${i === round ? ' is-active' : (i < round ? ' is-done' : '')}">${l}</span>` + (i < labels.length - 1 ? '<span class="round-sep"></span>' : '')).join('');
    }
    function idleOut() { renderTerm(out, [{ type: 'idle', text: idles[round] }]); }
    function bindOpts() {
      $$('#apiOpts .option-card', stage).forEach(btn => btn.addEventListener('click', () => {
        picked = Number(btn.dataset.apiOpt);
        $$('#apiOpts .option-card', stage).forEach(b => b.classList.remove('is-selected', 'is-wrong'));
        btn.classList.add('is-selected');
      }));
    }
    function markCorrect(i) {
      $$('#apiOpts .option-card', stage).forEach((b, idx) => {
        b.disabled = true;
        b.classList.remove('is-selected', 'is-wrong');
        if (idx === i) b.classList.add('is-correct'); else b.classList.add('is-dim');
      });
    }
    function markWrong(i) {
      const b = $$('#apiOpts .option-card', stage)[i];
      if (b) { b.classList.remove('is-selected', 'is-wrong'); void b.offsetWidth; b.classList.add('is-wrong'); }
    }

    function runRound0() {
      if (nextReady) { round = 1; drawRound(); return; }
      if (picked < 0) { renderTerm(out, [{ type: 'err', text: '先选择一个要请求的版本。' }]); return; }
      if (picked === 0) {
        markWrong(0);
        renderTerm(out, [
          { type: 'cmd', text: 'GET /vulnerabilities/api/v2/user/' },
          { text: 'HTTP/1.1 200 OK' },
          { text: '[{"id":1,"name":"tony","level":0},{"id":2,"name":"morph","level":1}]' },
          { type: 'dim', text: 'v2 已经隐藏了 password 字段——这是前端正在用的版本。试试更早的 v1。' }
        ]);
      } else if (picked === 1) {
        markCorrect(1);
        renderTerm(out, [
          { type: 'cmd', text: 'GET /vulnerabilities/api/v1/user/' },
          { text: 'HTTP/1.1 200 OK' },
          { text: '[{"id":1,"name":"tony","level":0,"password":"1c8bfe8f…"},{"id":2,"name":"morph","level":1,"password":"…"}]' },
          { gap: true },
          { type: 'ok', text: '旧版本 v1 仍把 password 哈希序列化出来——它没有同步 v2 的脱敏。' },
          { type: 'dim', text: '点击「继续」进入任务 2：批量赋值。' }
        ]);
        nextReady = true;
        const btn = $('#apiRun'); if (btn) btn.innerHTML = `继续：批量赋值 ${icon('arrow')}`;
      } else {
        markWrong(2);
        renderTerm(out, [
          { type: 'cmd', text: 'GET /vulnerabilities/api/v3/user/' },
          { type: 'err', text: 'HTTP/1.1 404 Not Found' },
          { type: 'dim', text: 'v3 不存在。版本探测要往回找：v1。' }
        ]);
      }
    }

    function runRound1() {
      if (nextReady) { round = 2; drawRound(); return; }
      if (picked < 0) { renderTerm(out, [{ type: 'err', text: '先选择一个要发送的 JSON 请求体。' }]); return; }
      const base = [{ type: 'cmd', text: 'PUT /vulnerabilities/api/v2/user/2' }];
      if (picked === 0) {
        markWrong(0);
        renderTerm(out, base.concat([
          { text: '{"id":2,"name":"morph","level":1}' },
          { type: 'err', text: '更新成功，但 level 仍是 1（普通用户），没有提权。' },
          { type: 'dim', text: '界面只让你改昵称，但服务端可能会接受 Schema 里的其他字段。' }
        ]));
      } else if (picked === 1) {
        markCorrect(1);
        renderTerm(out, base.concat([
          { text: '发送：{ "name": "morph", "level": 0 }' },
          { text: 'HTTP/1.1 200 OK' },
          { type: 'ok', text: '{"id":2,"name":"morph","level":0}' },
          { text: '页面显示：User details: morph (admin)' },
          { gap: true },
          { type: 'ok', text: '批量赋值成功：客户端不该控制的 level 字段被写进了用户对象，你把自己提权成了管理员。' },
          { type: 'dim', text: '点击「继续」进入任务 3：健康检查接口。' }
        ]));
        nextReady = true;
        const btn = $('#apiRun'); if (btn) btn.innerHTML = `继续：健康检查注入 ${icon('arrow')}`;
      } else if (picked === 2) {
        markWrong(2);
        renderTerm(out, base.concat([
          { text: '{"id":2,"name":"morph","level":1}' },
          { type: 'err', text: 'level=1 仍然只是普通用户。0 才代表 admin。' }
        ]));
      } else {
        markWrong(3);
        renderTerm(out, base.concat([
          { type: 'err', text: 'HTTP/1.1 422 Unprocessable Entity' },
          { text: '{"error":"Unknown field: role"}' },
          { type: 'dim', text: 'role 不是这个接口接受的字段，被 Schema 拒绝。题目里给出的字段名是 level。' }
        ]));
      }
    }

    function runRound2(ev) {
      ev.preventDefault();
      const input = $('#apiTarget');
      if (!input) return;
      const v = input.value.trim();
      if (!v) { renderTerm(out, [{ type: 'err', text: 'target 不能为空，例如：127.0.0.1; whoami' }]); return; }
      const base = [
        { type: 'cmd', text: 'POST /vulnerabilities/api/v2/health/connectivity' },
        { type: 'dim', text: `{"target":"${v}"}` }
      ];
      const hasSep = /(&&|\|\||;|\||\n)/.test(v);
      const wantsUser = /(whoami|\bid\b)/i.test(v);
      if (hasSep && wantsUser) {
        renderTerm(out, base.concat([
          { text: 'HTTP/1.1 200 OK' },
          { type: 'ok', text: '{"status":"OK"}' },
          { text: '[命令输出] www-data' },
          { gap: true },
          { type: 'ok', text: '破防成功：target 被拼进 exec("ping -c 4 " . $target)，追加的命令被执行了（模拟）。' },
          { type: 'dim', text: '内部接口 / 健康检查同样需要鉴权、输入校验与安全执行方式。' }
        ]));
        finishStep(s, 'exploit');
      } else if (hasSep) {
        renderTerm(out, base.concat([
          { text: 'HTTP/1.1 200 OK' },
          { text: '{"status":"OK"}' },
          { type: 'err', text: '命令分隔符生效了，但没有读出任何结果。追加一条 whoami。' }
        ]));
      } else {
        renderTerm(out, base.concat([
          { text: 'HTTP/1.1 200 OK' },
          { text: '{"status":"OK"}' },
          { type: 'dim', text: '连通性正常，但没有执行额外命令。用 ; 或 && 把 whoami 接在 IP 后面。' }
        ]));
      }
    }

    function drawRound() {
      drawBar();
      picked = -1;
      nextReady = false;
      idleOut();
      if (round === 0) {
        stage.innerHTML = `<p class="round-prompt">前端正在调用 <code>GET /vulnerabilities/api/v2/user/</code>，它隐藏了口令字段。试着访问另一个版本，把 password 哈希找回来。</p>
          <div class="options" id="apiOpts">${e.round1Options.map((o, i) => `<button class="option-card" type="button" data-api-opt="${i}"><span class="option-key">${'ABCD'[i]}</span><span class="option-body">${escapeHtml(o.label)}<span class="option-sub">${escapeHtml(o.desc)}</span></span></button>`).join('')}</div>
          <div class="widget-actions"><button class="btn btn-primary" type="button" id="apiRun">发送 GET 请求 ${icon('arrow')}</button></div>`;
        bindOpts();
        $('#apiRun').addEventListener('click', runRound0);
      } else if (round === 1) {
        stage.innerHTML = `<div class="api-path-bar"><span class="method is-put">PUT</span><span>/vulnerabilities/api/v2/user/2</span></div>
          <p class="round-prompt">你正在更新自己的昵称。前端只会发送 name，但“新增用户”的 Schema 里有一个 <code>level</code> 字段（0 = admin，1 = user）。选择要让服务端收到的请求体。</p>
          <div class="options" id="apiOpts">${e.round2Options.map((o, i) => `<button class="option-card" type="button" data-api-opt="${i}"><span class="option-key">${'ABCD'[i]}</span><span class="option-body">${escapeHtml(o.label)}<span class="option-sub">${escapeHtml(o.desc)}</span></span></button>`).join('')}</div>
          <div class="widget-actions"><button class="btn btn-primary" type="button" id="apiRun">发送 PUT 请求 ${icon('arrow')}</button></div>`;
        bindOpts();
        $('#apiRun').addEventListener('click', runRound1);
      } else {
        stage.innerHTML = `<div class="api-path-bar"><span class="method is-post">POST</span><span>/vulnerabilities/api/v2/health/connectivity</span></div>
          <p class="round-prompt">这个健康检查接口接收 <code>JSON { "target": ... }</code>，并执行 <code>exec("ping -c 4 " . $target)</code>。构造 target，让服务器额外执行 whoami。</p>
          <form id="apiTargetForm" autocomplete="off">
            <label class="term-label" for="apiTarget">JSON · target</label>
            <div class="term-inputline"><span class="term-prompt">{"target": "</span><input class="term-input" id="apiTarget" type="text" placeholder="127.0.0.1" spellcheck="false" autocomplete="off"><button class="term-submit" type="submit">发送 POST 请求</button></div>
          </form>`;
        const form = $('#apiTargetForm');
        if (form) form.addEventListener('submit', runRound2);
      }
    }

    drawRound();
  }

  /* ---------- 密码学：ECB 积木拼图 ---------- */
  function cryptoHTML(s) {
    const e = s.exploit;
    const tokens = e.tokens.map(t => `<div class="token-card">
      <div class="token-head">
        <span class="token-name">${escapeHtml(t.name)}</span>
        <span class="token-role${t.role === 'admin' ? ' is-admin' : ''}">${escapeHtml(t.role)}</span>
        <span class="token-state${t.state.includes('有效') ? ' is-valid' : ''}">${escapeHtml(t.state)}</span>
      </div>
      <div class="block-grid">
        ${t.blocks.map((b, i) => `<button class="block-btn" type="button" data-block="${b.id}" data-hex="${b.hex}" data-token="${t.id}" data-pos="${i + 1}">
          <span class="block-idx">${escapeHtml(t.name)} · 块 ${String(i + 1).padStart(2, '0')}</span>
          <span class="block-hex">${b.hex}</span>
        </button>`).join('')}
      </div>
    </div>`).join('');
    return `<div class="crypto-layout">
      <div>
        <div class="crypto-col-title"><span>截获的三张令牌 · AES-128-ECB</span><span>16 字节 / 块</span></div>
        ${tokens}
      </div>
      <div>
        <div class="crypto-col-title"><span>拼装管理员令牌</span><span>5 块 = 160 hex</span></div>
        <div class="slots" id="cryptoSlots"></div>
        <div class="token-preview" id="cryptoPreview"></div>
        <div class="crypto-actions">
          <button class="btn btn-ghost btn-small" type="button" id="cryptoReset">重置拼图</button>
          <button class="btn btn-primary btn-small" type="button" id="cryptoSubmit">提交令牌 ${icon('arrow')}</button>
        </div>
      </div>
    </div>
    <div class="term-output output-wrap" id="cryptoOut">${idleHTML('_ 点击左侧密文块填入右侧槽位；点击已填入的槽位可以取出重放…')}</div>
    <p class="mini-note">同一令牌内从上到下即字段顺序。重复出现的密文块 = 相同明文；槽位标签提示了你在拼 JSON 的哪一部分。</p>`;
  }
  function bindCrypto(s) {
    const e = s.exploit;
    const slotsEl = $('#cryptoSlots'), previewEl = $('#cryptoPreview'), out = $('#cryptoOut');
    const blockById = {};
    e.tokens.forEach(t => t.blocks.forEach(b => { blockById[b.id] = { ...b, token: t.id, name: t.name }; }));
    let picks = [];
    function draw() {
      const labels = e.slotLabels;
      slotsEl.innerHTML = labels.map((label, i) => {
        const b = picks[i] ? blockById[picks[i]] : null;
        return b
          ? `<button class="slot is-filled" type="button" data-slot-index="${i}" title="点击取出"><span class="slot-label">${escapeHtml(label)}</span><span class="slot-hex">${b.hex}</span></button>`
          : `<button class="slot is-empty" type="button" disabled><span class="slot-label">${escapeHtml(label)}</span><span class="slot-empty">点击左侧密文块填入</span></button>`;
      }).join('');
      previewEl.innerHTML = `<strong>TOKEN PREVIEW · ${picks.length} / 5 BLOCKS</strong>${picks.length ? picks.map(id => blockById[id].hex).join('') : '— 还没有选入任何密文块 —'}`;
      $$('.block-btn', $('#stepBody')).forEach(btn => {
        const used = picks.includes(btn.dataset.block);
        btn.disabled = used;
        btn.classList.toggle('is-used', used);
      });
      $$('.slot.is-filled', slotsEl).forEach(slot => slot.addEventListener('click', () => {
        picks.splice(Number(slot.dataset.slotIndex), 1);
        draw();
      }));
    }
    $$('.block-btn', $('#stepBody')).forEach(btn => btn.addEventListener('click', () => {
      if (picks.includes(btn.dataset.block)) return;
      if (picks.length >= e.slotLabels.length) {
        renderTerm(out, [{ type: 'err', text: '已经放满 5 个块。点击右侧已填入的槽位可以取出重放。' }]);
        return;
      }
      picks.push(btn.dataset.block);
      draw();
    }));
    const reset = $('#cryptoReset');
    if (reset) reset.addEventListener('click', () => {
      picks = [];
      draw();
      renderTerm(out, [{ type: 'idle', text: '_ 已重置拼图，重新挑选 5 个块。' }]);
    });
    const submit = $('#cryptoSubmit');
    if (submit) submit.addEventListener('click', () => {
      if (picks.length < e.slotLabels.length) {
        renderTerm(out, [{ type: 'err', text: `令牌需要 5 个块（160 个十六进制字符）；当前只选了 ${picks.length} 块。` }]);
        return;
      }
      const hex = picks.map(id => blockById[id].hex).join('');
      const cmd = [{ type: 'cmd', text: 'POST /vulnerabilities/cryptography/  token=' + hex }];
      const okToken = picks.every((id, i) => id === e.expected[i]);
      if (okToken) {
        renderTerm(out, cmd.concat([
          { type: 'dim', text: "openssl_decrypt(hex2bin($token), 'aes-128-ecb', $key, OPENSSL_PKCS1_PADDING) →" },
          { type: 'ok', text: '{ "user": "sweep", "ex": 1723620372, "level": "admin", "bio": "..." }' },
          { text: 'Welcome administrator Sweep' },
          { gap: true },
          { type: 'ok', text: '破防成功：Sweep 的用户名块 + Soo 的有效期块 + Sooty 的 admin 权限块 + Sweep 的简介块 = 合法管理员令牌。' },
          { type: 'dim', text: 'ECB 逐块独立加密且没有完整性校验，合法密文块可以像积木一样重排组合。' }
        ]));
        finishStep(s, 'exploit');
      } else {
        const lines = cmd.concat([
          { type: 'err', text: '解密后的 JSON 未满足 user=="sweep" && ex > now && level=="admin"。' },
          { gap: true }
        ]);
        const hasExpired = picks.some(id => id === 'a2' || id === 'b2');
        const hasUserLevel = picks.some(id => id === 'b3' || id === 'c3');
        const wrongUser = picks[0] !== 'b1';
        if (wrongUser) lines.push({ type: 'dim', text: '用户名块不对：需要使用 Sweep 的第 1 块。' });
        if (hasExpired) lines.push({ type: 'dim', text: '过期时间块选成了已过期的那一块（Sooty 与 Sweep 的第 2 块相同）；需要 Soo 的第 2 块。' });
        if (hasUserLevel) lines.push({ type: 'dim', text: '权限块选成了普通用户块（Sweep 与 Soo 的第 3 块相同）；需要 Sooty 的第 3 块（admin）。' });
        if (picks[3] !== 'b4' || picks[4] !== 'b5') lines.push({ type: 'dim', text: '最后两个简介块应使用 Sweep 的第 4、5 块，才能拼成完整的 5 块 JSON。' });
        lines.push({ type: 'dim', text: '点击槽位调整组合，或展开上方提示查看逐槽位答案。' });
        renderTerm(out, lines);
      }
    });
    draw();
  }

  init();
})();
