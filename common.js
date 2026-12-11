/* 연말 한 판 — 메인 화면과 휴대폰 화면이 같이 쓰는 도구 (게임 등록, 소리, 탭, 순위 카드, 카운트다운) */
(function () {
  'use strict';
  const COLORS = ['#ff6b6b', '#ffc94d', '#5ad17a', '#4fd1c5', '#5c9dff', '#b78cff', '#ff8ad8', '#ff9f43'];
  const CATS = [
    { id: 'draw', kind: 'group', name: '추첨', icon: '🎲', desc: '한 번에 모두의 순위가 정해져요' },
    { id: 'guess', kind: 'group', name: '어림·퀴즈', icon: '💡', desc: '다 같이 보고 각자 답해요' },
    { id: 'speed', kind: 'turn', name: '순발력', icon: '⚡', desc: '손 빠른 사람' },
    { id: 'bold', kind: 'turn', name: '배짱·운', icon: '💰', desc: '언제 멈출지가 관건' },
    { id: 'memory', kind: 'turn', name: '기억·눈썰미', icon: '👀', desc: '집중력 승부' },
    { id: 'sense', kind: 'turn', name: '감각·노력', icon: '💪', desc: '끈기 있는 사람' },
  ];

  const PG = window.PG = { games: [], byId: {}, CATS, COLORS };
  PG.register = (g) => { PG.games.push(g); PG.byId[g.id] = g; };

  const esc = PG.esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sleep = PG.sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  PG.toast = (msg) => {
    const t = document.createElement('div');
    t.className = 'toast pop'; t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 1800);
  };

  /* 무대 누르기 + 스페이스바를 같은 '탭'으로. 반환값을 부르면 해제 */
  PG.listenTap = (el, fn) => {
    const down = (e) => { if (e.button > 0) return; e.preventDefault(); fn(e); };
    const key = (e) => { if (e.code === 'Space' && !e.repeat) { e.preventDefault(); fn(e); } };
    el.addEventListener('pointerdown', down);
    window.addEventListener('keydown', key);
    return () => { el.removeEventListener('pointerdown', down); window.removeEventListener('keydown', key); };
  };
  /* 무대가 사라졌는지(그만두기) */
  PG.gone = (el) => !el.isConnected;

  // ── 소리 (짧은 삑 소리만). PG.soundOn 을 바꾸면 끌 수 있음 ──
  let actx = null;
  PG.soundOn = () => true;
  const sound = PG.sound = {
    beep(freq, dur, type, vol) {
      if (!PG.soundOn()) return;
      try {
        actx = actx || new (window.AudioContext || window.webkitAudioContext)();
        if (actx.state === 'suspended') actx.resume();
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = type || 'sine'; o.frequency.value = freq;
        g.gain.setValueAtTime(vol || 0.12, actx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + (dur || 0.12));
        o.connect(g); g.connect(actx.destination);
        o.start(); o.stop(actx.currentTime + (dur || 0.12));
      } catch (e) { /* 소리 없이 계속 */ }
    },
    tick() { this.beep(880, 0.05, 'square', 0.05); },
    tap() { this.beep(660, 0.04, 'triangle', 0.08); },
    good() { this.beep(880, 0.1, 'sine'); setTimeout(() => this.beep(1320, 0.12, 'sine'), 90); },
    bad() { this.beep(200, 0.25, 'sawtooth', 0.08); },
    boom() { this.beep(90, 0.6, 'sawtooth', 0.2); this.beep(60, 0.8, 'square', 0.12); },
    fanfare() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.beep(f, 0.18, 'triangle', 0.12), i * 130)); },
  };

  // ── 이름표 · 메달 · 순위 카드 ──
  const nameTag = PG.nameTag = (p) => `<span class="dot" style="background:${p.color}"></span>${esc(p.name)}`;
  const medal = PG.medal = (r) => (r === 1 ? '🥇' : r === 2 ? '🥈' : r === 3 ? '🥉' : `<span class="rn">${r}</span>`);
  /* items: [{p, rank, value, note, active}] */
  PG.rankList = (items, title) => `<div class="rlist">${title ? `<div class="rt">${title}</div>` : ''}${items.map((it) => `
    <div class="ri${it.active ? ' on' : ''}${it.rank === 1 ? ' top' : ''}" style="--pc:${it.p.color}">
      <span class="md">${it.rank ? medal(it.rank) : '⏳'}</span><span class="nm">${nameTag(it.p)}</span>
      <span class="vl">${it.value}</span>${it.note ? `<span class="nt">${it.note}</span>` : ''}</div>`).join('')}</div>`;

  // ── 공통 화면 도구 (게임들이 ctx.ui 로 씀) ──
  const ui = PG.ui = {
    /* “○○님 차례” 화면. [준비됐어요] 또는 스페이스·엔터 */
    handoff(stage, player, title, sub) {
      return new Promise((resolve) => {
        stage.innerHTML = `<div class="center pop">
          <div class="sub" style="font-size:18px">${title || ''}</div>
          <div class="who" style="color:${player.color};margin:10px 0">${esc(player.name)}님 차례</div>
          <div class="sub" style="font-size:16px;margin-bottom:22px">${sub || '화면을 넘겨 주세요'}</div>
          <button class="btn primary big" id="ready">준비됐어요</button></div>`;
        const done = () => { window.removeEventListener('keydown', key); resolve(); };
        const key = (e) => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); done(); } };
        setTimeout(() => window.addEventListener('keydown', key), 300);
        stage.querySelector('#ready').onclick = done;
      });
    },
    async countdown(stage) {
      for (const n of [3, 2, 1]) {
        if (!stage.isConnected) return;
        stage.innerHTML = `<div class="huge pop">${n}</div>`;
        sound.beep(n === 1 ? 880 : 600, 0.12, 'triangle', 0.12);
        await sleep(650);
      }
    },
    wait(stage, html, label) {
      return new Promise((resolve) => {
        stage.innerHTML = `<div class="center pop" style="padding:16px;max-width:900px;width:100%">${html}<div class="row c" style="margin-top:22px"><button class="btn primary big" id="nx">${label || '다음'}</button></div></div>`;
        const key = (e) => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); done(); } };
        const done = () => { window.removeEventListener('keydown', key); resolve(); };
        setTimeout(() => window.addEventListener('keydown', key), 400);
        stage.querySelector('#nx').onclick = done;
      });
    },
  };

  /* 서버와 주고받기 (짧게 묻기 방식). 메인 화면·휴대폰 둘 다 씀 */

  // ── 테마: 어두운 바탕(기본) / 밝은 바탕 — 기기마다 따로 저장 ──
  PG.theme = {
    get() { return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'; },
    set(t) {
      if (t === 'light') document.documentElement.dataset.theme = 'light';
      else delete document.documentElement.dataset.theme;
      try { localStorage.setItem('pg-theme', t); } catch (e) { /* 저장 못 해도 괜찮음 */ }
      const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = t === 'light' ? '#FAFAF7' : '#121829';
      const b = document.getElementById('btnTheme');
      if (b) { b.textContent = t === 'light' ? '🌙' : '☀️'; b.title = t === 'light' ? '어두운 바탕으로' : '밝은 바탕으로'; }
    },
    toggle() { PG.theme.set(PG.theme.get() === 'light' ? 'dark' : 'light'); },
  };
  PG.theme.set(PG.theme.get());
  { const b = document.getElementById('btnTheme'); if (b) b.onclick = () => PG.theme.toggle(); }

  PG.http = {
    async post(path, body) {
      try {
        const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
        return await r.json();
      } catch (e) { return { ok: false, error: 'net' }; }
    },
    async get(path) {
      try { const r = await fetch(path, { cache: 'no-store' }); return await r.json(); } catch (e) { return { ok: false, error: 'net' }; }
    },
    /* 계속 물어보기. params: 쿼리 객체(room, hid|token). onData({msgs, players...}) / onError(err) 가 false 를 돌려주면 멈춤 */
    poller(params, onData, onError) {
      let since = params.since || 0, stopped = false;
      (async () => {
        while (!stopped) {
          const t0 = Date.now();
          const q = new URLSearchParams(Object.assign({}, params, { since, wait: 1 })).toString();
          const d = await PG.http.get('api/poll?' + q);
          if (stopped) break;
          if (!d.ok) {
            const go = onError ? await onError(d.error) : true;
            if (go === false) break;
            if (go && go.since !== undefined) since = go.since;
            await sleep(1200);
            continue;
          }
          since = d.last;
          onData(d);
          if (!d.msgs.length && Date.now() - t0 < 250) await sleep(450); // 오래 기다려 주지 않는 서버(Worker)일 때
        }
      })();
      return { stop() { stopped = true; }, reset(s) { since = s || 0; } };
    },
  };
})();
