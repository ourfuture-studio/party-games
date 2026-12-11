/* 연말 한 판 — 화면 흐름 (참가 → 로비 → 소개 → 진행 → 판 결과 → 시상), 저장, 소리, 공통 입력 도구 */
(function () {
  'use strict';
  const C = window.PartyCore;
  const KEY = 'pg-state-v1', HALL_KEY = 'pg-hall-v1';

  const PG = window.PG, CATS = PG.CATS, COLORS = PG.COLORS;
  const $ = (s, el) => (el || document).querySelector(s);
  const esc = PG.esc, sleep = PG.sleep, toast = PG.toast, sound = PG.sound;
  const main = $('#main');
  PG.soundOn = () => S.settings.sound;

  // ── 저장 ──
  function blank() {
    return { v: 2, players: [], totalRounds: 3, rounds: [], bests: {}, started: null,
      settings: { doubleLast: false, alternate: true, noRepeat: true, sound: true } };
  }
  let S = blank();
  try { const raw = localStorage.getItem(KEY); if (raw) S = Object.assign(blank(), JSON.parse(raw)); } catch (e) { /* 새로 */ }
  S.settings = Object.assign(blank().settings, S.settings);
  // v1에서 기본 8판이던 것 → 아직 시작 전이면 3판으로
  if (S.v === 1) { if (!S.rounds.length && S.totalRounds === 8) S.totalRounds = 3; S.v = 2; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 저장 못 해도 진행 */ } };
  PG.state = () => S;

  let hall = {};
  try { hall = JSON.parse(localStorage.getItem(HALL_KEY) || '{}'); } catch (e) { hall = {}; }
  const saveHall = () => { try { localStorage.setItem(HALL_KEY, JSON.stringify(hall)); } catch (e) { /* 무시 */ } };

  const playerById = (id) => S.players.find((p) => p.id === id);
  const nameTag = PG.nameTag;

  function lsBar(g) {
    return `<div class="ls"><i class="l" style="width:${g.luck}%"></i><i class="s" style="width:${100 - g.luck}%"></i></div>
      <div class="lsl"><span class="a">운 ${g.luck}</span><span class="b">실력 ${100 - g.luck}</span></div>`;
  }

  // ── 머리줄 ──
  // ── 판 수 고르기: − 3판 + / 정하지 않음 ──
  function roundPicker(id) {
    return `<div class="rpick" id="${id}"><button class="btn small" data-d="-1" aria-label="한 판 줄이기">−</button>
      <span class="rpn"></span><button class="btn small" data-d="1" aria-label="한 판 늘리기">+</button>
      <span class="seg"><button data-free="1">정하지 않음</button></span></div>`;
  }
  function bindRoundPicker(el, n, onChange) {
    let last = n || 3;
    const draw = () => {
      el.querySelector('.rpn').textContent = n ? n + '판' : '∞';
      el.querySelector('[data-free]').classList.toggle('on', !n);
      el.querySelector('[data-d="-1"]').disabled = !!n && n <= 1;
    };
    el.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.free) n = n ? 0 : last;
      else n = Math.max(1, Math.min(30, (n || last) + +b.dataset.d));
      if (n) last = n;
      draw(); onChange(n || null);
    };
    draw();
  }

  function setInfo() {
    const n = S.rounds.length;
    $('#info').textContent = S.players.length ? `${n + 1 > (S.totalRounds || 999) ? n : n + 1}판째${S.totalRounds ? ' / ' + S.totalRounds + '판' : ''} · ${S.players.length}명` : '';
    $('#btnSound').textContent = S.settings.sound ? '🔊' : '🔇';
  }
  $('#btnSound').onclick = () => { S.settings.sound = !S.settings.sound; save(); setInfo(); };
  $('#home').onclick = () => { if (!playing) go(); };
  $('#btnMenu').onclick = () => { if (!playing) openMenu(); else toast('게임 중에는 메뉴를 열 수 없어요'); };

  let playing = false, quitFn = null;
  const NET = PG.net;
  let rosterView = null; // 참가자 명단이 바뀌면 다시 그릴 화면
  $('#btnQuit').onclick = () => {
    if (confirm('이번 판을 그만둘까요? 점수는 남지 않아요.')) { if (quitFn) quitFn(); }
  };
  function setPlaying(on, onQuit) {
    playing = on; quitFn = onQuit || null;
    rosterView = null;
    $('#btnQuit').hidden = !on;
  }

  function go() {
    setPlaying(false);
    if (NET.on && !S.rounds.length && S.players.length < 2) return renderRoom();
    if (!S.players.length) renderJoin(); else renderLobby();
  }

  // ══════════ 1. 참가 ══════════
  function renderJoin() {
    if (NET.on) return renderRoom();
    setInfo();
    const names = S.players.length ? S.players.map((p) => p.name) : ['', '', '', '', '', ''];
    let total = S.totalRounds;
    main.innerHTML = `<div class="page">
      <h2>참가하기</h2>
      <p class="sub">닉네임을 적어 주세요 (2~8명). 한 화면을 같이 보면서, 다 같이 게임은 한 번에, 차례 게임은 화면을 돌려 가며 해요.</p>
      <div class="card"><div class="names" id="names"></div>
        <div class="row" style="margin-top:12px"><button class="btn small" id="addP">+ 사람 추가</button><button class="btn small ghost" id="delP">− 빼기</button></div>
      </div>
      <div class="card" style="margin-top:12px">
        <h3>몇 판 할까요?</h3>
        ${roundPicker('total')}
        <p class="sub" style="margin:10px 0 0">차례 게임은 한 판에 3~4분, 다 같이 게임은 1~2분쯤 걸려요.</p>
      </div>
      <div class="row" style="margin-top:18px"><button class="btn primary big" id="start">시작하기</button></div>
    </div>`;
    const box = $('#names');
    const draw = () => {
      box.innerHTML = names.map((n, i) => `<label><span class="dot" style="background:${COLORS[i]};width:16px;height:16px"></span>
        <input maxlength="8" placeholder="${i + 1}번 닉네임" value="${esc(n)}" data-i="${i}"></label>`).join('');
      box.querySelectorAll('input').forEach((inp) => { inp.oninput = () => { names[+inp.dataset.i] = inp.value; }; });
    };
    draw();
    $('#addP').onclick = () => { if (names.length < 8) { names.push(''); draw(); } };
    $('#delP').onclick = () => { if (names.length > 2) { names.pop(); draw(); } };
    bindRoundPicker($('#total'), total, (v) => { total = v; });
    $('#start').onclick = () => {
      const list = names.map((n) => n.trim()).filter(Boolean);
      if (list.length < 2) return toast('2명 이상 적어 주세요');
      if (new Set(list).size !== list.length) return toast('같은 닉네임이 있어요');
      const keep = S.players.length && S.rounds.length;
      if (keep && !confirm('참가자를 바꾸면 지금까지 점수가 지워져요. 계속할까요?')) return;
      S.players = list.map((n, i) => ({ id: 'p' + i, name: n, color: COLORS[i] }));
      S.totalRounds = total || null; S.rounds = []; S.bests = {}; S.started = new Date().toISOString();
      save(); sound.good(); renderLobby();
    };
  }

  // ══════════ 2. 로비 ══════════
  function renderLobby() {
    setPlaying(false); setInfo();
    const st = C.standings(S);
    const n = S.rounds.length, finished = S.totalRounds && n >= S.totalRounds;
    const played = {};
    S.rounds.forEach((r) => { played[r.gameId] = (played[r.gameId] || 0) + 1; });
    const catCard = (cat) => {
      const gs = PG.games.filter((g) => g.cat === cat.id);
      return `<div class="card cat"><h3>${cat.icon} ${cat.name} <span class="tag ${cat.kind === 'group' ? 'group' : ''}">${cat.kind === 'group' ? '다 같이' : '차례'}</span></h3>
        <div class="sub">${cat.desc}</div>
        <div class="glist">${gs.map((g) => `<button class="gbtn" data-g="${g.id}"><span class="n">${esc(g.name)}</span>
          <span class="done">${played[g.id] ? '했음 ✓' + (played[g.id] > 1 ? '×' + played[g.id] : '') : ''}</span>
          <span class="d">${lsBar(g)}</span></button>`).join('')}</div>
        <button class="btn small" data-rand="${cat.id}">🎲 이 안에서 랜덤</button></div>`;
    };
    main.innerHTML = `<div class="page">
      ${finished ? `<div class="banner">정한 ${S.totalRounds}판을 모두 했어요! <button class="btn primary small" id="toAward" style="margin-left:8px">🏆 시상하러 가기</button> <span class="sub">더 하고 싶으면 계속 골라도 돼요.</span></div>` : ''}
      ${S.totalRounds && n === S.totalRounds - 1 && S.settings.doubleLast ? `<div class="banner">🔥 마지막 판! 이번 판 점수는 2배예요.</div>` : ''}
      ${NET.on ? miniJoin() : ''}
      <div class="row" style="justify-content:space-between"><h2 style="margin:0">누적 순위</h2><span class="sub">${n}판 했어요</span></div>
      <div class="standing" style="margin:10px 0 4px">${st.map((r) => {
        const p = playerById(r.id);
        return `<span class="chip"><span class="rk ${r.pos <= 3 ? 'r' + r.pos : ''}" style="width:24px;height:24px;font-size:13px">${r.pos}</span>${nameTag(p)} <b>${r.total}</b></span>`;
      }).join('')}</div>
      <div class="row" style="margin-top:16px">
        <button class="btn primary big" id="randAll">🎲 전체 랜덤</button>
        <button class="btn big" id="randGroup">👥 다 같이만 랜덤</button>
      </div>
      <div class="sec-label">다 같이 게임 — 큰 화면을 모두 같이 봐요${NET.on ? ' (답·버저·고르기는 휴대폰으로)' : ''}</div>
      <div class="cats">${CATS.filter((c) => c.kind === 'group').map(catCard).join('')}</div>
      <div class="sec-label">${NET.on ? '각자 게임 — 휴대폰으로 모두 동시에, 메인 화면에 실시간 순위' : '차례 게임 — 화면을 돌려 가며 한 사람씩 (누적 꼴찌부터)'}</div>
      <div class="cats">${CATS.filter((c) => c.kind === 'turn').map(catCard).join('')}</div>
      <div class="row" style="margin-top:22px">
        <button class="btn" id="drawOnly">🎯 추첨만 하기 (점수 없음)</button>
        <button class="btn" id="toAward2">🏆 모임 끝내기 · 시상</button>
        <button class="btn ghost" id="openTable">📋 판별 기록</button>
      </div>
      <p class="sub" style="margin-top:14px">진행 팁: 차례 게임과 다 같이 게임을 번갈아 하면 기다리는 시간이 줄어요. “전체 랜덤”은 기본으로 번갈아 뽑아요(메뉴 → 설정).</p>
    </div>`;
    main.querySelectorAll('.gbtn').forEach((b) => { b.onclick = () => renderIntro(PG.byId[b.dataset.g]); });
    main.querySelectorAll('[data-rand]').forEach((b) => { b.onclick = () => randomPick(PG.games.filter((g) => g.cat === b.dataset.rand)); });
    $('#randAll').onclick = () => {
      let pool = PG.games;
      const last = S.rounds[S.rounds.length - 1];
      if (S.settings.alternate && last && PG.byId[last.gameId]) {
        const other = PG.byId[last.gameId].kind === 'turn' ? 'group' : 'turn';
        pool = PG.games.filter((g) => g.kind === other);
      }
      randomPick(pool);
    };
    $('#randGroup').onclick = () => randomPick(PG.games.filter((g) => g.kind === 'group'));
    $('#drawOnly').onclick = renderDrawOnly;
    $('#toAward2').onclick = () => renderAwards(true);
    if ($('#toAward')) $('#toAward').onclick = () => renderAwards(true);
    $('#openTable').onclick = showTable;
    if (NET.on) { rosterView = renderLobby; pushLobby(); }
  }

  function randomPick(pool) {
    let list = pool.slice();
    if (S.settings.noRepeat) {
      const recent = S.rounds.slice(-2).map((r) => r.gameId);
      const f = list.filter((g) => !recent.includes(g.id));
      if (f.length) list = f;
    }
    const pick = list[Math.floor(Math.random() * list.length)];
    const ov = document.createElement('div');
    ov.className = 'overlay';
    ov.innerHTML = `<div class="center"><div class="sub" style="margin-bottom:10px">랜덤 뽑는 중…</div><div class="spin-name" id="sn"></div></div>`;
    document.body.appendChild(ov);
    const all = pool.length > 1 ? pool : PG.games;
    let i = 0, delay = 50;
    const step = () => {
      const g = delay > 260 ? pick : all[i++ % all.length];
      $('#sn', ov).textContent = g.name; sound.tick();
      if (delay > 260) { sound.good(); setTimeout(() => { ov.remove(); renderIntro(pick); }, 900); return; }
      delay *= 1.12; setTimeout(step, delay);
    };
    step();
  }

  // ══════════ 3. 게임 소개 ══════════
  function renderIntro(g) {
    setPlaying(false); setInfo();
    const cat = CATS.find((c) => c.id === g.cat);
    main.innerHTML = `<div class="page" style="max-width:720px">
      <div class="row"><span class="tag ${g.kind === 'group' ? 'group' : ''}">${g.kind === 'group' ? '다 같이' : '차례'}</span>
        <span class="tag">${cat.icon} ${cat.name}</span>${g.same ? '<span class="tag same">모두 같은 문제</span>' : ''}</div>
      <h2 style="font-size:34px;margin-top:10px">${esc(g.name)}</h2>
      ${PG.howto ? PG.howto(g.id) : ''}
      <div class="card"><ul style="margin:0;padding-left:20px;line-height:1.8;font-size:18px">${rulesFor(g).map((r) => `<li>${r}</li>`).join('')}</ul>
        <div style="margin-top:14px;max-width:360px">${lsBar(g)}</div>
        <p class="sub" style="margin:10px 0 0">${g.luckNote ? '운이 들어가는 곳: ' + g.luckNote : ''}</p>
        <p class="sub" style="margin:6px 0 0">순위: ${g.rankNote || (g.better === 'low' ? g.unit + '이(가) 작을수록 1위' : g.unit + '이(가) 클수록 1위')}</p>
      </div>
      <div class="row" style="margin-top:18px">
        <button class="btn primary big" id="go">시작</button>
        ${g.kind === 'turn' ? '<button class="btn big" id="practice">연습 한 번 (점수 없음)</button>' : ''}
        <button class="btn ghost" id="back">← 로비</button>
      </div>
    </div>`;
    $('#go').onclick = () => (g.kind === 'turn' ? (NET.on ? runTurnNet(g) : runTurn(g)) : runGroup(g));
    if (NET.on) {
      if ($('#practice')) $('#practice').hidden = true;
      NET.send('all', { t: 'intro', gameId: g.id, kind: g.kind, html: phoneIntro(g) });
    }
    $('#back').onclick = renderLobby;
    if ($('#practice')) $('#practice').onclick = () => practice(g);
  }

  // ── 공통 입력 도구 (게임들이 씀) ──
  function freshStage() {
    main.innerHTML = '';
    const st = document.createElement('div');
    st.className = 'stage';
    main.appendChild(st);
    return st;
  }
  PG.freshStage = freshStage;

  const ui = PG.ui;
  Object.assign(ui, {
    /* 한 사람이 몰래 숫자 입력 (키패드). 확인하면 가려짐 */
    secretNumber(stage, player, prompt, max) {
      return new Promise((resolve) => {
        let v = '';
        stage.innerHTML = `<div class="center pop"><div class="sub" style="font-size:17px">${prompt}</div>
          <div style="font-size:26px;font-weight:800;color:${player.color};margin:8px 0">${esc(player.name)}님 입력</div>
          <div class="numview" id="nv">&nbsp;</div>
          <div class="pad" id="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<button data-d="${d}">${d}</button>`).join('')}
            <button data-d="back">←</button><button data-d="0">0</button><button class="ok" data-d="ok">확인</button></div></div>`;
        const nv = $('#nv', stage);
        const press = (d) => {
          if (d === 'ok') { if (v === '') return; window.removeEventListener('keydown', key); sound.tap(); resolve(+v); return; }
          if (d === 'back') v = v.slice(0, -1);
          else if (v.length < String(max || 9999).length) v = (v + d).replace(/^0+(?=\d)/, '');
          nv.innerHTML = v === '' ? '&nbsp;' : v; sound.tick();
        };
        const key = (e) => {
          if (/^\d$/.test(e.key)) press(e.key);
          else if (e.key === 'Backspace') press('back');
          else if (e.key === 'Enter') press('ok');
        };
        window.addEventListener('keydown', key);
        $('#pad', stage).onclick = (e) => { const b = e.target.closest('button'); if (b) press(b.dataset.d); };
      });
    },
    /* 진행자가 모두의 숫자를 한 화면에 입력 (동시에 외치기 방식) */
    hostNumbers(stage, players, prompt) {
      return new Promise((resolve) => {
        stage.innerHTML = `<div class="page" style="max-width:520px;width:100%"><h3>${prompt}</h3>
          <p class="sub">“하나 둘 셋!” 하고 동시에 외친 숫자를 진행자가 적어요.</p>
          <div class="card">${players.map((p) => `<label class="row" style="margin:6px 0"><span style="flex:1;font-size:18px">${nameTag(p)}</span>
            <input type="number" inputmode="numeric" min="0" style="width:120px;font-size:20px" data-id="${p.id}"></label>`).join('')}</div>
          <div class="row" style="margin-top:14px"><button class="btn primary big" id="ok">확인</button></div></div>`;
        stage.style.justifyContent = 'flex-start'; stage.style.overflow = 'auto';
        const first = stage.querySelector('input'); if (first) first.focus();
        $('#ok', stage).onclick = () => {
          const out = {};
          let missing = 0;
          stage.querySelectorAll('input').forEach((i) => { const v = i.value.trim(); if (v === '') missing++; out[i.dataset.id] = v === '' ? null : +v; });
          if (missing && !confirm(`${missing}명이 비어 있어요. 빈 사람은 꼴찌로 할까요?`)) return;
          stage.style.justifyContent = ''; stage.style.overflow = '';
          resolve(out);
        };
      });
    },
    /* 숫자 모으기: mode 'secret'(돌려 가며 몰래) | 'host'(진행자 입력) */
    async collectNumbers(stage, players, prompt, mode, max) {
      if (mode === 'host') return ui.hostNumbers(stage, players, prompt);
      const out = {};
      for (const p of players) {
        await ui.handoff(stage, p, prompt, '다른 사람은 화면을 보지 마세요 🙈');
        out[p.id] = await ui.secretNumber(stage, p, prompt, max);
      }
      return out;
    },
    /* 입력 방식 고르기 */
    pickInputMode(stage, title) {
      return new Promise((resolve) => {
        stage.innerHTML = `<div class="center pop" style="max-width:560px;padding:16px"><h2>${title}</h2>
          <p class="sub">답을 어떻게 모을까요?</p>
          <div class="row c" style="margin-top:14px">
            <button class="btn primary big" data-m="host">📣 동시에 외치기<br><small style="font-weight:500;font-size:13px">진행자가 한 화면에 입력 (빠름)</small></button>
            <button class="btn big" data-m="secret">🙈 돌려 가며 몰래 입력<br><small style="font-weight:500;font-size:13px">한 사람씩 키패드로</small></button>
          </div></div>`;
        stage.querySelectorAll('[data-m]').forEach((b) => { b.style.flexDirection = 'column'; b.style.padding = '12px 22px'; b.onclick = () => resolve(b.dataset.m); });
      });
    },
  });

  // 차례 순서: 첫 판은 무작위, 그다음부터 누적 꼴찌부터
  function turnOrder() {
    if (!S.rounds.length) return C.rng(C.newSeed()).shuffle(S.players);
    return C.standings(S).reverse().map((r) => playerById(r.id));
  }
  PG.turnOrder = turnOrder;
  const personalSeed = (g, seed, idx) => (g.same ? seed : (seed + (idx + 1) * 7919) >>> 0);

  // ══════════ 4-1. 차례 게임 진행 ══════════
  async function runTurn(g) {
    let aborted = false;
    const stage = freshStage();
    setPlaying(true, () => { aborted = true; renderLobby(); });
    const order = turnOrder();
    const seed = C.newSeed();
    const raws = {}, retried = {};
    for (let i = 0; i < order.length; i++) {
      const p = order[i];
      let s = personalSeed(g, seed, i);
      for (;;) {
        await ui.handoff(stage, p, `${g.name} · ${i + 1}/${order.length}`);
        if (aborted) return;
        if (!g.noCountdown) await ui.countdown(stage);
        if (aborted) return;
        const area = document.createElement('div');
        area.className = 'stage';
        stage.innerHTML = ''; stage.appendChild(area);
        const raw = await g.play({ stage: area, seed: s, rng: C.rng(s), player: p, sound, ui, practice: false });
        if (aborted) return;
        // 이번 판 지금까지 순위
        const now = Object.assign({}, raws, { [p.id]: raw });
        const rk = C.rankRaws(now, g.better);
        const list = Object.keys(now).sort((a, b) => rk[a] - rk[b]);
        const again = await new Promise((resolve) => {
          stage.innerHTML = `<div class="center pop" style="padding:16px">
            <div class="sub" style="font-size:18px">${esc(p.name)}님 기록</div>
            <div class="huge" style="color:${p.color}">${g.fmt(raw)}</div>
            <div style="margin:4px 0 14px;font-size:22px">${PG.medal(rk[p.id])} 지금 <b>${rk[p.id]}위</b> <span class="sub">/ ${list.length}명</span></div>
            <div style="margin:0 auto 18px;max-width:460px">${PG.rankList(list.map((id) => ({ p: playerById(id), rank: rk[id], value: g.fmt(now[id]), active: id === p.id })), '📊 이번 판 지금 순위')}</div>
            <div class="row c"><button class="btn primary big" id="nx">${i + 1 < order.length ? '다음 사람 ▶' : '결과 보기 ▶'}</button>
            ${retried[p.id] ? '' : '<button class="btn" id="re">↺ 다시 하기 (1번)</button>'}</div></div>`;
          const key = (e) => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); window.removeEventListener('keydown', key); resolve(false); } };
          setTimeout(() => window.addEventListener('keydown', key), 500);
          $('#nx', stage).onclick = () => { window.removeEventListener('keydown', key); resolve(false); };
          if ($('#re', stage)) $('#re', stage).onclick = () => { window.removeEventListener('keydown', key); resolve(true); };
        });
        if (aborted) return;
        if (again) { retried[p.id] = true; if (!g.same) s = (s + 104729) >>> 0; continue; }
        raws[p.id] = raw;
        break;
      }
    }
    finishRound(g, { raws }, seed);
  }

  async function practice(g) {
    let aborted = false;
    const stage = freshStage();
    setPlaying(true, () => { aborted = true; renderIntro(g); });
    const p = { id: 'practice', name: '연습', color: '#a7acc8' };
    if (!g.noCountdown) await ui.countdown(stage);
    if (aborted) return;
    const area = document.createElement('div'); area.className = 'stage';
    stage.innerHTML = ''; stage.appendChild(area);
    const s = C.newSeed();
    const raw = await g.play({ stage: area, seed: s, rng: C.rng(s), player: p, sound, ui, practice: true });
    if (aborted) return;
    await ui.wait(stage, `<div class="sub">연습 기록</div><div class="huge">${g.fmt(raw)}</div>`, '소개로 돌아가기');
    renderIntro(g);
  }

  // ══════════ 4-2. 다 같이 게임 진행 ══════════
  async function runGroup(g) {
    let aborted = false;
    const stage = freshStage();
    setPlaying(true, () => { aborted = true; renderLobby(); });
    const seed = C.newSeed();
    const res = await g.play({ stage, seed, rng: C.rng(seed), players: turnOrder(), sound, ui, mode: 'score', net: NET.on ? NET : null });
    if (aborted || !res) return;
    finishRound(g, res, seed);
  }

  // ══════════ 5. 판 결과 ══════════
  function finishRound(g, res, seed) {
    const isLast = S.totalRounds && S.rounds.length === S.totalRounds - 1;
    const bests = S.bests[g.id] || {};
    const sc = C.scoreRound(g, res, { bests, double: !!(S.settings.doubleLast && isLast) });
    const round = { gameId: g.id, seed, ranks: sc.ranks, points: sc.points, bonus: sc.bonus, at: Date.now() };
    if (res.raws) round.raws = res.raws;
    if (res.order) round.order = res.order;
    if (res.detail) round.detail = res.detail;
    if (res.labels) round.labels = res.labels;
    S.rounds.push(round);
    if (res.raws && g.kind === 'turn') S.bests[g.id] = C.updateBests(g, bests, res.raws);
    // 명예의 전당 (모임이 바뀌어도 남음)
    let newHall = null;
    if (res.raws && g.kind === 'turn') {
      for (const id in res.raws) {
        const v = res.raws[id];
        if (v === null || v === undefined) continue;
        const h = hall[g.id];
        if (!h || (g.better === 'low' ? v < h.raw : v > h.raw)) { hall[g.id] = { raw: v, name: playerById(id).name, date: new Date().toISOString().slice(0, 10) }; newHall = hall[g.id]; }
      }
      if (newHall) saveHall();
    }
    save();
    sound.fanfare();
    renderRoundResult(g, round, newHall, !!(S.settings.doubleLast && isLast));
  }

  function renderRoundResult(g, round, newHall, doubled) {
    setPlaying(false); setInfo();
    const mv = C.movement(S);
    const st = C.standings(S);
    const totals = {}; st.forEach((r) => { totals[r.id] = r.total; });
    const ids = Object.keys(round.ranks).sort((a, b) => round.ranks[a] - round.ranks[b]);
    const rawCell = (id) => {
      if (round.labels && round.labels[id]) return esc(round.labels[id]);
      if (round.raws && g.fmt) return g.fmt(round.raws[id]);
      return '';
    };
    const h = hall[g.id];
    const allDone = !!S.totalRounds && S.rounds.length === S.totalRounds;
    main.innerHTML = `<div class="page" style="max-width:820px">
      <div class="row"><span class="tag">${S.rounds.length}판째</span><span class="tag">${esc(g.name)}</span>${doubled ? '<span class="tag">점수 2배</span>' : ''}</div>
      <h2 style="margin-top:8px">이번 판 결과</h2>
      ${round.detail ? `<p class="sub">${round.detail}</p>` : ''}
      <div class="card scroll-x"><table class="res">
        <tr><th>순위</th><th>이름</th><th class="num">기록</th><th class="num">받은 점수</th><th class="num">누적</th><th class="num">변화</th></tr>
        ${ids.map((id) => {
          const p = playerById(id), r = round.ranks[id], m = mv[id] || 0;
          return `<tr><td><span class="rk ${r <= 3 ? 'r' + r : ''}">${r}</span></td><td>${nameTag(p)}</td>
            <td class="num">${rawCell(id)}</td>
            <td class="num"><b>+${round.points[id]}</b>${round.bonus && round.bonus[id] ? '<span class="bonus">노력 +1</span>' : ''}</td>
            <td class="num">${totals[id]}</td>
            <td class="num ${m > 0 ? 'up' : m < 0 ? 'down' : ''}">${m > 0 ? '▲' + m : m < 0 ? '▼' + (-m) : '–'}</td></tr>`;
        }).join('')}
      </table></div>
      ${g.kind === 'turn' && h ? `<p class="sub" style="margin-top:12px">${newHall ? '🏅 <b style="color:var(--acc)">명예의 전당 새 기록!</b> ' : '🏅 명예의 전당: '}${esc(h.name)} · ${g.fmt(h.raw)} (${h.date})</p>` : ''}
      <p class="sub">노력 +1: 이 게임에서 자기 최고 기록을 넘으면 받아요(첫 기록 제외).</p>
      ${allDone ? `<div class="banner" style="margin-top:14px;font-size:18px">🎉 정한 ${S.totalRounds}판을 모두 했어요! <b id="autoT">10</b>초 뒤 시상식이 시작돼요.</div>` : ''}
      <div class="row" style="margin-top:16px">${allDone ? '<button class="btn primary big" id="award">🏆 시상식 바로 시작</button><button class="btn" id="lobby">잠깐, 로비로 (더 하기)</button>' : '<button class="btn primary big" id="lobby">로비로 ▶</button>'}
        <button class="btn" id="again">같은 게임 한 번 더</button></div>
    </div>`;
    let autoId = null;
    const stopAuto = () => { if (autoId) { clearInterval(autoId); autoId = null; } };
    $('#lobby').onclick = () => { stopAuto(); renderLobby(); };
    $('#again').onclick = () => { stopAuto(); renderIntro(g); };
    if (allDone) {
      const page = main.firstElementChild;
      let left = 10;
      $('#award').onclick = () => { stopAuto(); renderAwards(true); };
      autoId = setInterval(() => {
        if (!page.isConnected) return stopAuto();
        left--; const t = $('#autoT'); if (t) t.textContent = left;
        if (left <= 3 && left > 0) sound.tick();
        if (left <= 0) { stopAuto(); renderAwards(true); }
      }, 1000);
    }
    if (NET.on) {
      ids.forEach((id) => {
        const r = round.ranks[id], pos = st.find((x) => x.id === id);
        NET.screen([id], `<div class="sub" style="font-size:16px">${esc(g.name)} · 이번 판</div><div class="em">${r <= 3 ? ['🥇', '🥈', '🥉'][r - 1] : '🎯'}</div>
          <div class="big">${r}위 <span style="color:var(--acc)">+${round.points[id] + ((round.bonus || {})[id] || 0)}점</span></div>
          ${rawCell(id) ? `<div class="sub" style="font-size:17px">기록: ${rawCell(id)}</div>` : ''}
          ${round.bonus && round.bonus[id] ? '<div style="margin-top:6px"><span class="bonus" style="font-size:15px">💪 노력 +1 (자기 최고 기록!)</span></div>' : ''}
          <div class="card" style="margin-top:16px;width:100%;max-width:360px">누적 <b style="font-size:22px">${pos ? pos.total : 0}점</b> · 지금 <b style="font-size:22px">${pos ? pos.pos : '-'}위</b>${(mv[id] || 0) > 0 ? ` <span class="up">▲${mv[id]}</span>` : (mv[id] || 0) < 0 ? ` <span class="down">▼${-mv[id]}</span>` : ''}</div>
          <p class="sub" style="margin-top:14px">메인 화면에서 다음 게임을 골라요 📺</p>`);
      });
    }
  }

  // ══════════ 6. 시상 ══════════
  async function renderAwards(withShow) {
    setPlaying(false); setInfo();
    if (!S.rounds.length) { toast('아직 한 판도 안 했어요'); return renderLobby(); }
    const a = C.awards(S, PG.byId);
    const finalView = a.final.map((r) => ({ ...r, color: playerById(r.id).color }));
    const sendRank = (r) => NET.on && NET.screen([r.id], `<div class="em">${r.pos <= 3 ? ['🥇', '🥈', '🥉'][r.pos - 1] : '🎉'}</div><div class="sub" style="font-size:17px">최종 순위</div>
        <div class="big">${r.pos}위 · ${r.total}점</div><p class="sub" style="font-size:16px">1위 ${r.wins}번 · 노력 ${r.bonus}번</p><p class="sub">메인 화면에서 시상식을 보세요 🏆</p>`);
    if (withShow) {
      const byName = (n) => { const p = S.players.find((q) => q.name === n); return { name: n, color: p ? p.color : 'var(--ink)' }; };
      const aw = [['🍀 운왕', a.luck, '운이 많이 따르는 게임에서 점수를 가장 많이 받은 사람'], ['🎯 실력왕', a.skill, '실력 게임에서 점수를 가장 많이 받은 사람'],
        ['💪 노력상', a.effort, '자기 최고 기록을 가장 많이 넘은 사람'], ['🚀 역전상', a.comeback, '가장 낮던 순위에서 가장 많이 올라온 사람']];
      const data = {
        rounds: S.rounds.map((r, i) => {
          const ids = Object.keys(r.ranks).filter((id) => r.ranks[id] === 1);
          return { no: i + 1, game: (PG.byId[r.gameId] || { name: r.gameId }).name, pts: ids.length ? r.points[ids[0]] : 0,
            winners: ids.map((id) => { const p = playerById(id) || { name: '?', color: '#999' }; return { id, name: p.name, color: p.color }; }) };
        }),
        awards: aw.map(([t, x, desc]) => ({ t, desc, names: x ? x.names.map(byName) : [] })),
        final: finalView,
      };
      if (NET.on) NET.screen('all', '<div class="em">🏆</div><div class="big">시상식 중!</div><p class="sub" style="font-size:17px">메인 화면을 보세요 📺<br>내 등수가 나오면 여기에도 떠요</p>');
      const host = document.createElement('div');
      host.className = 'stage';
      main.innerHTML = ''; main.appendChild(host);
      await PG.ceremony(host, data, { sound, onRank: sendRank });
      if (!host.isConnected) return;
    }
    const top = a.final.slice(0, 3);
    const pod = [top[1], top[0], top[2]];
    const hgt = [110, 150, 80];
    const col = ['#d6dbe8', '#ffd24d', '#e3a06b'];
    const award = (t, x, unit, desc) => `<div class="card award"><div class="t">${t}</div>
      <div class="n">${x ? x.names.map(esc).join(', ') : '<span class="muted">없음</span>'}</div>
      <div class="sub">${x ? x.value + unit + ' · ' : ''}${desc}</div></div>`;
    main.innerHTML = `<div class="page" style="max-width:900px;position:relative">
      <h2 class="center" style="font-size:32px">🏆 연말 한 판 시상식</h2>
      <p class="sub center">${S.rounds.length}판 · ${S.players.length}명</p>
      <div class="podium">${pod.map((r, i) => r ? `<div><div class="nm" style="color:${playerById(r.id).color}">${esc(r.name)}</div>
        <div class="sub">${r.total}점</div><div class="blk" style="height:${hgt[i]}px;background:${col[i]};color:#222">${r.pos}</div></div>` : '<div></div>').join('')}</div>
      <div class="awards">
        ${award('🍀 운왕', a.luck, '점', '운 비중 55% 이상 게임에서 받은 순위 점수 합 1위')}
        ${award('🎯 실력왕', a.skill, '점', '운 비중 30% 이하 게임에서 받은 순위 점수 합 1위')}
        ${award('💪 노력상', a.effort, '번', '자기 최고 기록을 가장 많이 넘은 사람')}
        ${award('🚀 역전상', a.comeback, '계단', '가장 낮았던 순위에서 가장 많이 올라온 사람')}
      </div>
      <div class="card" style="margin-top:14px"><h3>최종 순위</h3><table class="res">
        ${a.final.map((r) => `<tr><td><span class="rk ${r.pos <= 3 ? 'r' + r.pos : ''}">${r.pos}</span></td><td>${nameTag(playerById(r.id))}</td><td class="num"><b>${r.total}</b>점</td><td class="num sub">1위 ${r.wins}번 · 노력 ${r.bonus}</td></tr>`).join('')}
      </table></div>
      <div class="row" style="margin-top:16px"><button class="btn primary" id="replay">🎬 시상식 다시 보기</button><button class="btn" id="table">📋 판별 기록</button><button class="btn" id="lobby">로비로</button>
        <button class="btn ghost" id="reset">새 모임 시작</button></div>
      <p class="sub">화면을 캡처해서 단체방에 공유하세요.</p>
    </div>`;
    if (!withShow) { sound.fanfare(); finalView.forEach(sendRank); }
    PG.fireworks(main, { ms: withShow ? 2500 : 3500, sound });
    $('#replay').onclick = () => renderAwards(true);
    $('#table').onclick = showTable; $('#lobby').onclick = renderLobby; $('#reset').onclick = resetAll;
  }

  function showTable() {
    const ov = document.createElement('div');
    ov.className = 'overlay';
    const st = C.standings(S);
    ov.innerHTML = `<div class="modal" style="width:min(960px,96vw)"><div class="row" style="justify-content:space-between"><h3 style="margin:0">판별 기록 (받은 점수)</h3><button class="btn small" id="x">닫기</button></div>
      ${S.rounds.length ? `<div class="scroll-x" style="margin-top:10px"><table class="res"><tr><th>이름</th>${S.rounds.map((r, i) => `<th class="num" title="${esc(PG.byId[r.gameId] ? PG.byId[r.gameId].name : r.gameId)}">${i + 1}<br><span style="font-weight:400">${esc((PG.byId[r.gameId] || { name: '?' }).name).slice(0, 5)}</span></th>`).join('')}<th class="num">합</th></tr>
        ${st.map((row) => `<tr><td>${nameTag(playerById(row.id))}</td>${S.rounds.map((r) => `<td class="num">${(r.points[row.id] || 0) + ((r.bonus || {})[row.id] || 0)}</td>`).join('')}<td class="num"><b>${row.total}</b></td></tr>`).join('')}
      </table></div>` : '<p class="sub">아직 기록이 없어요.</p>'}</div>`;
    document.body.appendChild(ov);
    $('#x', ov).onclick = () => ov.remove();
    ov.onclick = (e) => { if (e.target === ov) ov.remove(); };
  }

  function resetAll() {
    if (!confirm('참가자와 점수를 모두 지우고 새 모임을 시작할까요? (명예의 전당·퀴즈 문제는 남아요)')) return;
    const keep = S.settings;
    S = blank(); S.settings = keep; save();
    if (NET.on) NET.resetPlayers();
    go();
  }

  // ══════════ 추첨만 하기 ══════════
  function renderDrawOnly() {
    setPlaying(false); setInfo();
    const names = S.players.map((p) => p.name).join('\n');
    main.innerHTML = `<div class="page" style="max-width:720px">
      <h2>🎯 추첨만 하기</h2><p class="sub">점수와 상관없이 “오늘 계산할 사람”, “벌칙 한 명”, “선물 고르는 순서” 같은 걸 정해요.</p>
      <div class="card"><h3>무엇으로?</h3><div class="seg" id="tool"><button data-t="marble" class="on">구슬 레이스</button><button data-t="ladder">사다리</button></div>
        <h3 style="margin-top:16px">이름 (한 줄에 하나, 2~8개)</h3><textarea id="nm" rows="6" style="width:100%">${esc(names)}</textarea>
        <h3 style="margin-top:16px">당첨</h3>
        <div class="seg" id="win"><button data-w="first" class="on">첫 도착</button><button data-w="last">마지막 도착</button><button data-w="order">전체 순서</button></div>
        <div class="row" style="margin-top:10px"><span class="sub">당첨 인원</span><input id="k" type="number" min="1" max="7" value="1" style="width:80px"></div>
        <p class="sub" id="ladderNote" hidden>사다리 아래 칸: 당첨 인원만큼 “당첨”, 나머지는 “꽝”. 아래 칸 이름을 바꾸려면 쉼표로 적어요 (예: 커피, 디저트, 꽝, 꽝).</p>
        <input id="labels" placeholder="아래 칸 이름 (비우면 당첨·꽝)" style="width:100%;margin-top:6px" hidden>
      </div>
      <div class="row" style="margin-top:16px"><button class="btn primary big" id="go">추첨 시작</button><button class="btn ghost" id="back">← 로비</button></div></div>`;
    let tool = 'marble', win = 'first';
    $('#tool').onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return; tool = b.dataset.t;
      $('#tool').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      $('#win').hidden = tool === 'ladder'; $('#ladderNote').hidden = tool !== 'ladder'; $('#labels').hidden = tool !== 'ladder';
    };
    $('#win').onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return; win = b.dataset.w;
      $('#win').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    };
    $('#back').onclick = renderLobby;
    $('#go').onclick = async () => {
      const list = $('#nm').value.split(/[\n,]/).map((s) => s.trim()).filter(Boolean).slice(0, 8);
      if (list.length < 2) return toast('이름을 2개 이상 적어 주세요');
      const k = Math.max(1, Math.min(list.length - 1, +$('#k').value || 1));
      const people = list.map((n, i) => ({ id: 'd' + i, name: n, color: COLORS[i % COLORS.length] }));
      let labels = $('#labels').value.split(',').map((s) => s.trim()).filter(Boolean);
      if (tool === 'ladder' && labels.length !== people.length) labels = people.map((_, i) => (i < k ? '당첨' : '꽝'));
      let aborted = false;
      const stage = freshStage();
      setPlaying(true, () => { aborted = true; renderDrawOnly(); });
      const seed = C.newSeed();
      const g = PG.byId[tool];
      const res = await g.play({ stage, seed, rng: C.rng(seed), players: people, sound, ui, mode: 'draw', draw: { win, k, labels } });
      if (aborted || !res) return;
      let html;
      if (tool === 'ladder') {
        html = `<h2>사다리 결과</h2><div class="card" style="text-align:left">${people.map((p) => `<div style="font-size:22px;margin:6px 0">${nameTag(p)} → <b style="color:var(--acc)">${esc(res.labels[p.id])}</b></div>`).join('')}</div>`;
      } else {
        const ord = res.order.map((id) => people.find((p) => p.id === id));
        const winners = win === 'first' ? ord.slice(0, k) : win === 'last' ? ord.slice(-k).reverse() : ord;
        html = `<div class="sub" style="font-size:18px">${win === 'order' ? '전체 순서' : win === 'first' ? '첫 도착' : '마지막 도착'}</div>
          ${win === 'order' ? `<div class="card" style="text-align:left">${ord.map((p, i) => `<div style="font-size:22px;margin:6px 0"><b>${i + 1}</b>. ${nameTag(p)}</div>`).join('')}</div>`
            : `<div class="who" style="color:var(--acc);margin:10px 0">🎉 ${winners.map((p) => esc(p.name)).join(', ')}</div>`}`;
      }
      sound.fanfare();
      await ui.wait(stage, html, '추첨 화면으로');
      renderDrawOnly();
    };
  }

  // ══════════ 메뉴 · 설정 ══════════
  function openMenu() {
    const ov = document.createElement('div');
    ov.className = 'overlay';
    const s = S.settings;
    ov.innerHTML = `<div class="modal"><div class="row" style="justify-content:space-between"><h3 style="margin:0">메뉴</h3><button class="btn small" id="x">닫기</button></div>
      <div class="card" style="margin-top:12px"><h3>설정</h3>
        <label class="row" style="margin:8px 0"><input type="checkbox" id="s1" ${s.doubleLast ? 'checked' : ''}> 마지막 판 점수 2배 (정한 판 수가 있을 때)</label>
        <label class="row" style="margin:8px 0"><input type="checkbox" id="s2" ${s.alternate ? 'checked' : ''}> 전체 랜덤은 차례·다 같이를 번갈아 뽑기</label>
        <label class="row" style="margin:8px 0"><input type="checkbox" id="s3" ${s.noRepeat ? 'checked' : ''}> 랜덤에서 직전 2판의 게임 빼기</label>
        <div class="row" style="margin:10px 0"><span>판 수</span>${roundPicker('tot')}</div>
      </div>
      <div class="row" style="margin-top:12px">
        <button class="btn" id="m1">📝 퀴즈 문제 고치기</button>
        <button class="btn" id="m2">👥 참가자 바꾸기</button>
        <button class="btn" id="m4">🏅 명예의 전당</button>
        <button class="btn ghost" id="m3">🗑 모임 초기화</button>
        ${/^https?:$/.test(location.protocol) ? '<button class="btn ghost" id="m5">🔀 화면 역할 다시 고르기</button>' : ''}
      </div>
      <p class="sub" style="margin-top:12px">기록은 이 기기(메인 화면)의 브라우저에만 저장돼요. 새로고침해도 이어서 할 수 있어요.${NET.on ? ` 방 번호 ${NET.room}` : ''}</p></div>`;
    document.body.appendChild(ov);
    const close = () => { ov.remove(); setInfo(); };
    $('#x', ov).onclick = close;
    ov.onclick = (e) => { if (e.target === ov) close(); };
    $('#s1', ov).onchange = (e) => { s.doubleLast = e.target.checked; save(); };
    $('#s2', ov).onchange = (e) => { s.alternate = e.target.checked; save(); };
    $('#s3', ov).onchange = (e) => { s.noRepeat = e.target.checked; save(); };
    bindRoundPicker($('#tot', ov), S.totalRounds, (v) => { S.totalRounds = v; save(); });
    $('#m1', ov).onclick = () => { close(); PG.openQuizEditor(); };
    $('#m2', ov).onclick = () => { close(); renderJoin(); };
    if ($('#m5', ov)) $('#m5', ov).onclick = () => { close(); localStorage.removeItem('pg-role'); location.reload(); };
    $('#m3', ov).onclick = () => { close(); resetAll(); };
    $('#m4', ov).onclick = () => {
      close();
      const o2 = document.createElement('div'); o2.className = 'overlay';
      const rows = PG.games.filter((g) => g.kind === 'turn').map((g) => `<tr><td>${esc(g.name)}</td><td>${hall[g.id] ? esc(hall[g.id].name) : '-'}</td><td class="num">${hall[g.id] ? g.fmt(hall[g.id].raw) : ''}</td><td class="sub">${hall[g.id] ? hall[g.id].date : ''}</td></tr>`).join('');
      o2.innerHTML = `<div class="modal"><div class="row" style="justify-content:space-between"><h3 style="margin:0">🏅 명예의 전당 (차례 게임 최고 기록)</h3><button class="btn small" id="x">닫기</button></div>
        <table class="res" style="margin-top:10px">${rows}</table>
        <button class="btn small ghost" id="clr" style="margin-top:10px">명예의 전당 지우기</button></div>`;
      document.body.appendChild(o2);
      $('#x', o2).onclick = () => o2.remove();
      $('#clr', o2).onclick = () => { if (confirm('명예의 전당을 지울까요?')) { hall = {}; saveHall(); o2.remove(); } };
    };
  }

  // ══════════ 휴대폰 접속 (v0.3) ══════════
  const HOTSPOT = `<ol style="margin:6px 0 0;padding-left:20px;line-height:1.8">
      <li>휴대폰과 이 PC가 <b>같은 와이파이</b>에 있어야 해요.</li>
      <li>와이파이가 없으면: 이 PC에서 <b>설정 → 네트워크 및 인터넷 → 모바일 핫스팟</b> 켜기 → 휴대폰들이 그 와이파이에 접속.</li>
      <li>휴대폰 카메라로 QR을 찍거나, 브라우저 주소창에 메인 화면의 주소를 그대로 입력.</li>
      <li>그래도 안 열리면: Windows 보안 → 방화벽 → <b>앱 허용</b>에서 Python의 ‘개인’ 네트워크 체크.</li>
      <li>회사·카페 와이파이는 기기끼리 막혀 있을 수 있어요 → 핫스팟을 쓰세요.</li></ol>`;

  function renderRole(info) {
    setPlaying(false); setInfo();
    const room1 = (info.rooms || []).length === 1 ? '?r=' + info.rooms[0] : '';
    main.innerHTML = `<div class="page" style="max-width:900px">
      <h2 style="font-size:30px">이 화면은 무엇으로 쓸까요?</h2>
      <div class="roles">
        <button class="role" id="rPlayer"><span class="ic">🎮</span><span class="t">플레이어로 참가</span>
          <span class="sub">내 휴대폰으로 게임을 해요. 닉네임만 적으면 끝.</span></button>
        <button class="role main" id="rMain"><span class="ic">📺</span><span class="t">메인 운영 화면</span>
          <span class="sub">TV·PC 큰 화면. QR을 띄우고, 게임을 고르고, 순위를 보여 줘요. <b>모임에 하나만</b>.</span></button>
        <button class="role" id="rSingle"><span class="ic">📱</span><span class="t">한 화면 돌려쓰기</span>
          <span class="sub">와이파이가 없을 때. 기기 하나를 돌려 가며 해요 (예전 방식).</span></button>
      </div>
      <details class="card" style="margin-top:16px"><summary style="cursor:pointer;font-weight:700">📶 처음이면 — 연결 방법</summary>${HOTSPOT}</details>
    </div>`;
    $('#rPlayer').onclick = () => { location.href = 'player.html' + room1; };
    $('#rMain').onclick = () => { localStorage.setItem('pg-role', 'main'); startMain(info); };
    $('#rSingle').onclick = () => { localStorage.setItem('pg-role', 'single'); go(); };
  }

  async function startMain(info) {
    // 돌려쓰기 때 만든 참가자(p0…)는 휴대폰 명단과 섞이지 않게 (점수가 없을 때만 비움)
    if (S.players.some((p) => !/^n\d/.test(p.id)) && !S.rounds.length) { S.players = []; save(); }
    NET.hostSync = () => S.players.map((p) => ({ id: p.id, name: p.name, color: p.color }));
    const ok = await NET.start(info);
    if (!ok) { toast('서버에 방을 못 만들었어요 — 한 화면 돌려쓰기로 해요'); return go(); }
    NET.onRoster(mergeRoster);
    mergeRoster(NET.roster);
    go();
  }

  function mergeRoster(list) {
    let changed = false;
    for (const r of list) {
      const p = playerById(r.pid);
      if (!p) { S.players.push({ id: r.pid, name: r.name, color: r.color }); changed = true; toast(`${r.name}님 들어왔어요 👋`); sound.tap(); }
      else if (p.name !== r.name || p.color !== r.color) { p.name = r.name; p.color = r.color; changed = true; }
    }
    if (changed) save();
    if (rosterView) rosterView();
  }

  const rosterChips = (kick) => S.players.map((p) => {
    const on = NET.isOnline(p.id);
    return `<span class="pc ${on ? '' : 'off'}" style="--pc:${p.color}"><span class="live ${on ? '' : 'off'}"></span>${esc(p.name)}${kick ? `<button class="x" data-kick="${p.id}" title="빼기">✕</button>` : ''}</span>`;
  }).join('');

  function miniJoin() {
    return `<div class="minijoin" style="margin-bottom:14px"><div class="qr">${NET.qr(84)}</div>
      <div style="flex:1;min-width:0"><div class="sub">늦게 온 사람도 들어올 수 있어요 · 방 <b style="color:var(--ink)">${NET.room}</b></div>
        <div style="font-weight:800;color:var(--acc);word-break:break-all">${esc(NET.shortUrl())}</div>
        <div class="roster" style="margin-top:6px;gap:6px">${S.players.map((p) => `<span class="chip"><span class="live ${NET.isOnline(p.id) ? '' : 'off'}"></span>${esc(p.name)}</span>`).join('')}</div></div></div>`;
  }

  function renderRoom() {
    setPlaying(false); setInfo();
    let total = S.totalRounds;
    const noIp = !NET.ips.length && /^(localhost|127\.)/.test(location.hostname);
    main.innerHTML = `<div class="page" style="max-width:980px">
      <h2 style="font-size:28px">📺 휴대폰으로 들어오세요</h2>
      <div class="card joinbox"><div class="qr">${NET.qr(230)}</div><div>
        <div class="sub" style="font-size:16px">① 휴대폰 카메라로 QR을 찍거나, 주소를 입력해요</div>
        <div class="addr">${esc(NET.shortUrl())}</div>
        ${noIp ? '<div class="sub" style="color:var(--bad)">와이파이 주소를 못 찾았어요. 와이파이나 모바일 핫스팟을 켠 뒤 새로고침해 주세요.</div>' : ''}
        <div class="row" style="margin-top:10px;align-items:baseline"><span class="sub" style="font-size:16px">방 번호</span><span class="code">${NET.room}</span></div>
        <div class="sub" style="font-size:16px">② 닉네임을 적고 [참가] → 아래에 이름이 떠요</div></div></div>
      <div class="card" style="margin-top:12px"><h3>참가자 <span id="cnt" style="color:var(--acc)"></span> <span class="sub" style="font-weight:400">(2~8명 · 초록 불 = 연결됨)</span></h3><div class="roster" id="roster"></div></div>
      <div class="card" style="margin-top:12px">
        <h3>몇 판 할까요?</h3>
        ${roundPicker('total')}
        <p class="sub" style="margin:10px 0 0">차례 게임도 휴대폰으로 <b>모두 동시에</b> 해서 한 판에 1~3분이면 돼요.</p></div>
      <details class="card" style="margin-top:12px"><summary style="cursor:pointer;font-weight:700">📶 휴대폰이 안 들어와요</summary>${HOTSPOT}</details>
      <div class="row" style="margin-top:18px"><button class="btn primary big" id="start">시작하기</button>
        <button class="btn ghost" id="toSingle">한 화면 돌려쓰기로 바꾸기</button></div>
    </div>`;
    const draw = () => {
      $('#roster').innerHTML = S.players.length ? rosterChips(true) : '<span class="sub">아직 아무도 없어요. QR을 찍어 보세요 📱</span>';
      $('#cnt').textContent = S.players.length + '명';
      $('#start').textContent = S.players.length >= 2 ? `시작하기 (${S.players.length}명)` : '2명 이상 들어오면 시작';
      $('#start').disabled = S.players.length < 2;
      $('#roster').querySelectorAll('[data-kick]').forEach((b) => {
        b.onclick = async () => {
          const p = playerById(b.dataset.kick);
          if (!confirm(`${p.name}님을 뺄까요?`)) return;
          await NET.kick(p.id);
          S.players = S.players.filter((q) => q.id !== p.id); save(); draw();
        };
      });
    };
    draw();
    rosterView = draw;
    bindRoundPicker($('#total'), total, (v) => { total = v; });
    $('#start').onclick = () => {
      if (S.players.length < 2) return;
      S.totalRounds = total || null;
      if (!S.started) S.started = new Date().toISOString();
      save(); sound.good(); renderLobby();
    };
    $('#toSingle').onclick = () => {
      if (!confirm('휴대폰 접속을 끄고 한 화면 돌려쓰기로 바꿀까요?')) return;
      localStorage.setItem('pg-role', 'single'); location.reload();
    };
    NET.screen('all', `<div class="em">🙌</div><div class="big">참가 완료!</div><p class="sub" style="font-size:17px">다른 사람이 들어오길 기다려요.<br>메인 화면에서 [시작하기]를 누르면 시작해요.</p>`);
  }

  /* 휴대폰 대기 화면: 내 순위 + 누적 순위 */
  function pushLobby() {
    const st = C.standings(S);
    const n = S.rounds.length;
    S.players.forEach((p) => {
      const me = st.find((r) => r.id === p.id);
      NET.screen([p.id], `<div class="sub" style="font-size:16px">${n ? n + '판 했어요' : '곧 시작해요'}</div>
        ${n ? `<div class="big">지금 ${me.pos}위 · ${me.total}점</div>` : `<div class="em">🎲</div><div class="big">게임 고르는 중…</div>`}
        <div style="width:100%;max-width:360px;margin-top:12px">${PG.rankList(st.slice(0, 8).map((r) => ({ p: playerById(r.id), rank: n ? r.pos : 0, value: n ? r.total + '점' : '', active: r.id === p.id })), n ? '🏆 누적 순위' : '👥 참가자')}</div>
        <p class="sub" style="margin-top:12px">메인 화면에서 게임을 고르고 있어요 📺</p>`);
    });
  }

  function rulesFor(g) {
    if (!NET.on) return g.rules;
    if (g.netRules) return g.netRules;
    if (g.kind === 'turn') return g.rules.concat(['📱 <b>모두 각자 휴대폰으로 동시에</b> 해요. 한 번 다시 하기 가능.']);
    return g.rules;
  }
  function phoneIntro(g) {
    return `<div class="sub" style="font-size:15px">다음 게임</div><div class="big">${esc(g.name)}</div>
      ${PG.howto ? PG.howto(g.id) : ''}
      <ul style="text-align:left;margin:4px 0 0;padding-left:20px;line-height:1.6;font-size:15px">${rulesFor(g).map((r) => `<li>${r}</li>`).join('')}</ul>
      <p class="sub" style="margin-top:10px">${g.kind === 'turn' ? '메인 화면에서 [시작]을 누르면 여기에서 바로 해요 📱' : '메인 화면을 같이 봐요 📺 내 차례가 오면 여기에 떠요'}</p>`;
  }

  // ══════════ 차례 게임 — 휴대폰으로 동시에 ══════════
  async function runTurnNet(g) {
    let aborted = false;
    const stage = freshStage();
    const key = 'k' + Date.now().toString(36);
    const players = S.players.slice();
    const seed = C.newSeed();
    const raws = {}, status = {}, tries = {};
    let finish;
    const done = new Promise((r) => { finish = r; });
    const draw = () => {
      if (aborted || PG.gone(stage)) return;
      const rk = C.rankRaws(raws, g.better);
      const fin = Object.keys(raws).sort((a, b) => rk[a] - rk[b]);
      const left = players.filter((p) => !(p.id in raws));
      const label = (p) => (!NET.isOnline(p.id) ? '📵 연결 끊김' : status[p.id] === 'retry' ? '↺ 다시 하는 중' : status[p.id] === 'try' ? '🤔 기록 낼지 고르는 중' : status[p.id] === 'play' ? '🎮 하는 중' : '📱 시작 전');
      stage.innerHTML = `<div style="width:100%;max-width:980px;padding:18px;display:flex;gap:20px;flex-wrap:wrap;align-items:flex-start;justify-content:center;overflow:auto;max-height:100%">
        <div style="flex:1 1 320px;max-width:460px">
          <div class="sub" style="font-size:16px">${esc(g.name)}</div>
          <h2 style="font-size:30px;margin:6px 0 12px">📱 모두 각자 휴대폰으로!</h2>
          ${PG.rankList(fin.map((id) => ({ p: playerById(id), rank: rk[id], value: g.fmt(raws[id]) })).concat(left.map((p) => ({ p, rank: 0, value: tries[p.id] !== undefined ? `<span class="sub">${g.fmt(tries[p.id])}?</span>` : '', note: label(p) }))), '📊 실시간 순위')}
          <div class="row" style="margin-top:16px"><button class="btn" id="close" ${fin.length ? '' : 'disabled'}>마감하고 결과 보기${left.length ? ` (${left.length}명 기록 없음)` : ''}</button></div>
        </div></div>`;
      stage.style.justifyContent = 'flex-start';
      $('#close', stage).onclick = () => { if (!left.length || confirm(`${left.map((p) => p.name).join(', ')}님은 기록 없이 꼴찌로 할까요?`)) finish(); };
    };
    const off = NET.onInput((pid, msg) => {
      if (msg.key !== key || !players.some((p) => p.id === pid) || pid in raws) return;
      if (msg.t === 'status') status[pid] = msg.state;
      if (msg.t === 'try') { tries[pid] = msg.raw; status[pid] = 'try'; }
      if (msg.t === 'result') {
        raws[pid] = msg.raw === undefined ? null : msg.raw; sound.tap();
        const rk = C.rankRaws(raws, g.better);
        NET.screen([pid], `<div class="sub" style="font-size:16px">${esc(g.name)} · 내 기록</div><div class="big" style="color:var(--acc)">${g.fmt(raws[pid])}</div>
          <div style="font-size:20px;margin:6px 0 12px">${PG.medal(rk[pid])} 지금 ${rk[pid]}위</div><p class="sub" style="font-size:16px">다른 사람을 기다려요 ⏳<br>메인 화면에서 실시간 순위를 볼 수 있어요 📺</p>`);
      }
      draw();
      if (players.every((p) => p.id in raws)) finish();
    });
    const offR = NET.onRoster(draw);
    setPlaying(true, () => { aborted = true; off(); offR(); finish(); NET.screen('all', '<div class="em">✋</div><div class="big">이번 판은 그만뒀어요</div>'); renderLobby(); });
    players.forEach((p, i) => {
      const s = personalSeed(g, seed, i);
      NET.send([p.id], { t: 'play', key, gameId: g.id, seed: s, retrySeed: g.same ? s : (s + 104729) >>> 0 });
    });
    draw();
    await done;
    off(); offR();
    if (aborted) return;
    players.forEach((p) => { if (!(p.id in raws)) raws[p.id] = null; });
    sound.good();
    await sleep(700);
    if (aborted) return;
    finishRound(g, { raws }, seed);
  }

  // ══════════ 다 같이 게임 — 숫자 답은 휴대폰으로 ══════════
  const basePick = ui.pickInputMode, baseCollect = ui.collectNumbers;
  ui.pickInputMode = (stage, title) => (NET.on ? Promise.resolve('net') : basePick.call(ui, stage, title));
  ui.collectNumbers = (stage, players, prompt, mode, max) => (mode === 'net' ? netNumbers(stage, players, prompt, max) : baseCollect.call(ui, stage, players, prompt, mode, max));
  function netNumbers(stage, players, prompt, max) {
    return new Promise((resolve) => {
      const ids = players.map((p) => p.id);
      let h = null;
      const draw = () => {
        if (PG.gone(stage)) return;
        stage.innerHTML = `<div class="center${h ? '' : ' pop'}" style="padding:16px;max-width:900px;width:100%">
          <div style="font-size:clamp(22px,3.4vw,36px);font-weight:800;word-break:keep-all">${prompt}</div>
          <p class="sub" style="font-size:18px">📱 각자 휴대폰에 숫자를 적어 [보내기]</p>
          ${NET.chips(players, h ? h.answers : {})}
          <div class="row c" style="margin-top:22px"><button class="btn" id="close">마감 (안 낸 사람은 꼴찌)</button></div></div>`;
        $('#close', stage).onclick = () => { if (confirm('지금 마감할까요?')) h.cancel(); };
      };
      h = NET.ask(ids, { kind: 'number', prompt, max: max || 9999 }, { onAnswer: () => { sound.tap(); draw(); } });
      const offR = NET.onRoster(draw);
      draw();
      h.promise.then((ans) => {
        offR();
        const out = {};
        players.forEach((p) => { out[p.id] = p.id in ans && ans[p.id] !== '' && ans[p.id] !== null ? +ans[p.id] : null; });
        NET.screen(ids.filter((id) => !(id in ans)), '<div class="em">⌛</div><div class="big">마감됐어요</div><p class="sub">메인 화면을 보세요 📺</p>');
        resolve(out);
      });
    });
  }

  PG.goLobby = () => go();
  window.addEventListener('load', async () => {
    // 카테고리 안 게임 순서 고정
    const order = ['marble', 'ladder', 'bomb', 'crowd', 'year', 'chosung', 'ten', 'mole', 'treasure', 'highlow', 'find25', 'pairs', 'stack', 'tap'];
    PG.games.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    main.innerHTML = '<div class="page center sub" style="margin-top:60px">불러오는 중…</div>';
    const info = await NET.probe();
    if (!info) return go(); // 파일로 열었거나 서버 없음 → 한 화면 돌려쓰기
    const role = new URLSearchParams(location.search).get('role') || localStorage.getItem('pg-role');
    if (role === 'main') return startMain(info);
    if (role === 'single') return go();
    renderRole(info);
  });
})();
