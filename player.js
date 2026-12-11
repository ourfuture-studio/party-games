/* 연말 한 판 — 휴대폰(플레이어) 화면.
   메인 화면이 보내는 것: screen(그냥 보여 줄 화면) · intro(다음 게임) · play(차례 게임 하기) · ask(질문: 숫자/고르기/연타/사다리/폭탄/버저)
   휴대폰이 보내는 것: answer(질문 답) · status/try/result(차례 게임 진행·기록) */
(function () {
  'use strict';
  const PG = window.PG, C = window.PartyCore, http = PG.http, esc = PG.esc, sleep = PG.sleep, sound = PG.sound, ui = PG.ui;
  const $ = (s, el) => (el || document).querySelector(s);
  const main = $('#main');
  const qs = new URLSearchParams(location.search);
  const AS = qs.get('as') || ''; // 시험용: 한 브라우저에서 여러 명 (?as=2)
  let room = qs.get('r') || '';
  const meKey = () => 'pg-me-' + room + (AS ? '-' + AS : '');
  let me = null, poller = null, gen = 0;
  let typeCur = null; // 지금 떠 있는 타자 입력 화면
  const answered = new Set(JSON.parse(sessionStorage.getItem('pg-ans' + AS) || '[]'));
  const doneKeys = new Set(JSON.parse(sessionStorage.getItem('pg-done' + AS) || '[]'));
  const remember = () => {
    sessionStorage.setItem('pg-ans' + AS, JSON.stringify([...answered].slice(-60)));
    sessionStorage.setItem('pg-done' + AS, JSON.stringify([...doneKeys].slice(-30)));
  };

  // 소리
  let soundOn = localStorage.getItem('pg-psound') !== 'off';
  PG.soundOn = () => soundOn;
  const setSoundBtn = () => { $('#btnSound').textContent = soundOn ? '🔊' : '🔇'; };
  setSoundBtn();
  $('#btnSound').onclick = () => { soundOn = !soundOn; localStorage.setItem('pg-psound', soundOn ? 'on' : 'off'); setSoundBtn(); };
  const buzz = (ms) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* 없음 */ } };

  const setInfo = () => {
    $('#info').innerHTML = me ? `<span class="dot" style="background:${me.color}"></span>${esc(me.name)} <span class="sub">· 방 ${esc(room)}</span>` : '';
  };
  const netbar = (msg) => { const b = $('#netbar'); b.hidden = !msg; b.textContent = msg || ''; };

  $('#btnMenu').onclick = () => {
    const ov = document.createElement('div');
    ov.className = 'overlay';
    ov.innerHTML = `<div class="modal"><div class="row" style="justify-content:space-between"><h3 style="margin:0">메뉴</h3><button class="btn small" id="x">닫기</button></div>
      <p class="sub">${me ? `${esc(me.name)} · 방 ${esc(room)}` : ''}</p>
      <div class="row"><button class="btn" id="reload">↻ 다시 불러오기</button>${me ? '<button class="btn ghost" id="leave">닉네임 바꾸기 / 나가기</button>' : ''}</div></div>`;
    document.body.appendChild(ov);
    $('#x', ov).onclick = () => ov.remove();
    $('#reload', ov).onclick = () => location.reload();
    if ($('#leave', ov)) $('#leave', ov).onclick = () => {
      if (!confirm('이 기기에서 나갈까요? 같은 닉네임으로 다시 들어오면 점수가 이어져요(메인 화면에 남아 있으면).')) return;
      localStorage.removeItem(meKey()); location.href = 'player.html?r=' + room + (AS ? '&as=' + AS : '');
    };
  };

  function screen(html) {
    gen++;
    main.innerHTML = `<div class="pscreen pop">${html}</div>`;
    return main.firstChild;
  }
  function fresh() {
    gen++;
    main.innerHTML = '';
    const st = document.createElement('div');
    st.className = 'stage';
    main.appendChild(st);
    return st;
  }
  const send = (msg) => http.post('api/input', { room, token: me.token, msg });
  const answer = (id, v) => { answered.add(id); remember(); buzz(30); return send({ t: 'answer', id, v }); };
  const sentScreen = (extra) => screen(`<div class="em">✅</div><div class="big">보냈어요</div><p class="sub" style="font-size:17px">${extra || '메인 화면을 보세요 📺'}</p>`);

  // ══════════ 참가 ══════════
  function renderJoin(err) {
    gen++;
    setInfo();
    const saved = JSON.parse(localStorage.getItem('pg-lastname' + AS) || '""');
    main.innerHTML = `<div class="page" style="max-width:480px">
      <h2 style="font-size:28px;margin-top:10px">🎮 참가하기</h2>
      <div class="card">
        <label class="sub">방 번호 (메인 화면에 크게 떠 있어요)</label>
        <input id="room" inputmode="numeric" maxlength="4" placeholder="4자리" value="${esc(room)}" style="width:100%;font-size:28px;letter-spacing:6px;margin:6px 0 14px;text-align:center">
        <label class="sub">닉네임 (8자까지)</label>
        <input id="name" maxlength="8" placeholder="예: 민수" value="${esc(saved || '')}" style="width:100%;font-size:24px;margin-top:6px">
        <div class="sub" id="err" style="color:var(--bad);min-height:22px;margin-top:8px">${esc(err || '')}</div>
        <button class="btn primary big" id="go" style="width:100%;margin-top:6px">참가</button>
      </div>
      <p class="sub">같은 닉네임으로 다시 들어오면 점수가 이어져요.</p></div>`;
    const go = async () => {
      room = $('#room').value.trim();
      const name = $('#name').value.trim();
      if (!/^\d{4}$/.test(room)) { $('#err').textContent = '방 번호 4자리를 적어 주세요'; return; }
      if (!name) { $('#err').textContent = '닉네임을 적어 주세요'; return; }
      $('#go').disabled = true;
      const old = JSON.parse(localStorage.getItem(meKey()) || 'null');
      const r = await http.post('api/join', { room, name, token: old && old.name === name ? old.token : '', pid: old && old.name === name ? old.pid : '' });
      $('#go').disabled = false;
      if (!r.ok) { $('#err').textContent = r.error === 'no-room' ? '그 번호의 방이 없어요. 메인 화면의 번호를 확인해 주세요' : r.error === 'net' ? '서버에 연결이 안 돼요. 같은 와이파이인지 확인해 주세요' : r.error; return; }
      localStorage.setItem('pg-lastname' + AS, JSON.stringify(name));
      me = { token: r.token, pid: r.pid, name: r.name, color: r.color };
      localStorage.setItem(meKey(), JSON.stringify(me));
      history.replaceState(null, '', 'player.html?r=' + room + (AS ? '&as=' + AS : ''));
      sound.good(); buzz(40);
      connect();
    };
    $('#go').onclick = go;
    $('#name').onkeydown = (e) => { if (e.key === 'Enter') go(); };
    (room ? $('#name') : $('#room')).focus();
  }

  // ══════════ 연결 ══════════
  function connect() {
    setInfo();
    screen('<div class="em">📡</div><div class="big">연결하는 중…</div>');
    if (poller) poller.stop();
    poller = http.poller({ room, token: me.token }, (d) => {
      netbar(d.hostOnline === false ? '📺 메인 화면이 꺼져 있어요 — 켜지면 이어져요' : '');
      d.msgs.forEach(handle);
    }, async (err) => {
      if (err === 'unknown') {
        const r = await http.post('api/join', { room, name: me.name, token: me.token, pid: me.pid });
        if (r.ok) { me = { token: r.token, pid: r.pid, name: r.name, color: r.color }; localStorage.setItem(meKey(), JSON.stringify(me)); setInfo(); return { since: 0 }; }
        localStorage.removeItem(meKey()); me = null; renderJoin(r.error && r.error !== 'no-room' ? r.error : '메인 화면에서 빠졌어요. 다시 참가해 주세요'); return false;
      }
      netbar(err === 'no-room' ? '📺 메인 화면을 기다리는 중…' : '📶 연결이 끊겼어요 — 다시 연결 중…');
      return true;
    });
  }

  function handle(m) {
    if (!m || !m.t) return;
    if (m.t === 'kicked') { localStorage.removeItem(meKey()); if (poller) poller.stop(); me = null; renderJoin('메인 화면에서 빠졌어요. 다시 참가할 수 있어요'); return; }
    if (m.t === 'lobby') return screen(`<div class="em">🙌</div><div class="big">참가 완료!</div><p class="sub" style="font-size:17px">메인 화면에서 시작을 기다려요 📺</p>`);
    if (m.t === 'screen') return screen(m.html);
    if (m.t === 'intro') return intro(m);
    if (m.t === 'play') return play(m);
    if (m.t === 'judge') { if (typeCur && typeCur.id === m.id) typeCur.judge(m); return; }
    if (m.t === 'ask') {
      if (answered.has(m.id)) return sentScreen();
      const fn = ASK[m.kind];
      if (fn) return fn(m);
    }
  }

  // ══════════ 다음 게임 소개 (+ 연습) ══════════
  function intro(m) {
    const el = screen(m.html + (m.kind === 'turn' && PG.byId[m.gameId] ? '<button class="btn big" id="prac" style="margin-top:12px">🏃 기다리는 동안 연습 (점수 없음)</button>' : ''));
    const b = $('#prac', el);
    if (b) b.onclick = async () => {
      const g = PG.byId[m.gameId], myGen = gen + 1;
      const st = fresh();
      await ui.countdown(st);
      if (gen !== myGen) return;
      const area = document.createElement('div'); area.className = 'stage'; st.innerHTML = ''; st.appendChild(area);
      const s = C.newSeed();
      const raw = await g.play({ stage: area, seed: s, rng: C.rng(s), player: me, sound, ui, practice: true });
      if (gen !== myGen) return;
      await ui.wait(st, `<div class="sub">연습 기록</div><div class="huge" style="font-size:56px">${g.fmt(raw)}</div>`, '다시 소개로');
      if (gen === myGen) intro(m);
    };
  }

  // ══════════ 차례 게임: 각자 동시에 ══════════
  async function play(m) {
    const g = PG.byId[m.gameId];
    if (!g) return screen('<div class="big">이 게임을 못 불러왔어요</div><p class="sub">새로고침해 주세요</p>');
    if (doneKeys.has(m.key)) return sentScreen('다른 사람을 기다려요 ⏳');
    const st = fresh(), myGen = gen;
    const alive = () => gen === myGen;
    buzz([60, 60, 60]);
    await new Promise((resolve) => {
      st.innerHTML = `<div class="pscreen pop"><div class="sub" style="font-size:16px">지금 할 게임</div><div class="big">${esc(g.name)}</div>
        ${PG.howto ? PG.howto(g.id) : ''}
        <button class="btn primary big" id="ready" style="min-width:220px;margin-top:8px">▶ 시작!</button>
        <p class="sub">모두 동시에 해요. 한 번 다시 할 수 있어요.</p></div>`;
      $('#ready', st).onclick = resolve;
    });
    if (!alive()) return;
    send({ t: 'status', key: m.key, state: 'play' });
    let attempt = 0, raw;
    for (;;) {
      if (!g.noCountdown) await ui.countdown(st);
      if (!alive()) return;
      const area = document.createElement('div'); area.className = 'stage';
      st.innerHTML = ''; st.appendChild(area);
      const s = attempt ? m.retrySeed : m.seed;
      raw = await g.play({ stage: area, seed: s, rng: C.rng(s), player: me, sound, ui, practice: false });
      if (!alive()) return;
      if (attempt > 0) break;
      send({ t: 'try', key: m.key, raw });
      const again = await new Promise((resolve) => {
        st.innerHTML = `<div class="pscreen pop"><div class="sub" style="font-size:16px">내 기록</div><div class="huge" style="color:${me.color};font-size:clamp(44px,14vw,80px)">${g.fmt(raw)}</div>
          <button class="btn primary big" id="ok" style="min-width:240px;margin-top:10px">이 기록으로 내기 ✔</button>
          <button class="btn big" id="re" style="min-width:240px;margin-top:10px">↺ 다시 하기 (1번만)</button>
          <p class="sub">다시 하면 <b>두 번째 기록</b>이 남아요.</p></div>`;
        $('#ok', st).onclick = () => resolve(false);
        $('#re', st).onclick = () => resolve(true);
      });
      if (!alive()) return;
      if (!again) break;
      attempt++;
      send({ t: 'status', key: m.key, state: 'retry' });
    }
    doneKeys.add(m.key); remember();
    send({ t: 'result', key: m.key, raw });
    sound.good();
    sentScreen('다른 사람을 기다려요 ⏳');
  }

  // ══════════ 질문들 ══════════
  const ASK = {
    /* 숫자 입력 */
    number(m) {
      let v = '';
      const el = screen(`<div style="font-size:19px;font-weight:700;word-break:keep-all;margin-bottom:6px">${m.prompt}</div>
        <div class="numview" id="nv">&nbsp;</div>
        <div class="pad" id="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<button data-d="${d}">${d}</button>`).join('')}
          <button data-d="back">←</button><button data-d="0">0</button><button class="ok" data-d="ok">보내기</button></div>
        <p class="sub">다른 사람에게 보이지 않게 🙈</p>`);
      buzz(50);
      const nv = $('#nv', el);
      $('#pad', el).onclick = (e) => {
        const b = e.target.closest('button'); if (!b) return;
        const d = b.dataset.d;
        if (d === 'ok') { if (v === '') return; sound.good(); answer(m.id, +v); sentScreen(`<b style="font-size:30px;color:var(--acc)">${v}</b><br>메인 화면을 보세요 📺`); return; }
        if (d === 'back') v = v.slice(0, -1);
        else if (v.length < String(m.max || 9999).length) v = (v + d).replace(/^0+(?=\d)/, '');
        nv.innerHTML = v === '' ? '&nbsp;' : v; sound.tick();
      };
    },
    /* 여러 개 중 하나 고르기 (구슬 출발 칸 등) */
    pick(m) {
      const el = screen(`${m.sub ? `<div class="sub" style="font-size:16px">${m.sub}</div>` : ''}<div class="big" style="font-size:26px">${m.title}</div>
        <div class="slotgrid" style="margin-top:12px">${m.options.map((o) => `<button class="btn" data-v="${esc(o.v)}" ${o.taken ? 'disabled' : ''}
          style="${o.taken ? `background:${o.color};color:#111;opacity:1` : ''}"><span style="font-size:24px">${o.taken ? '🔮' : '⚪'}</span><span style="font-size:${o.taken ? 13 : 17}px">${esc(o.taken || o.label)}</span></button>`).join('')}</div>
        ${m.note ? `<p class="sub">${m.note}</p>` : ''}`);
      buzz([80, 40, 80]); sound.good();
      el.querySelectorAll('[data-v]').forEach((b) => { b.onclick = () => { sound.tap(); answer(m.id, b.dataset.v); sentScreen(); }; });
    },
    /* 3초 연타 */
    async tap3(m) {
      const st = fresh(), myGen = gen;
      buzz(60);
      await new Promise((resolve) => {
        st.innerHTML = `<div class="pscreen pop"><div class="big">${m.title || '3초 연타!'}</div><p class="sub" style="font-size:17px">${m.sub || '많이 누를수록 좋아요'}</p>
          <button class="btn primary big" id="ready" style="min-width:220px">준비됐어요</button></div>`;
        $('#ready', st).onclick = resolve;
      });
      if (gen !== myGen) return;
      await ui.countdown(st);
      if (gen !== myGen) return;
      const n = await new Promise((resolve) => {
        let c = 0;
        st.innerHTML = `<div class="hud"><span>탭! 탭! 탭!</span><span><b id="tm">3.0</b>초</span></div><div class="huge" id="n">0</div><div class="sub" style="font-size:18px">화면 아무 데나 빠르게!</div>`;
        const off = PG.listenTap(st, () => { c++; $('#n', st).textContent = c; if (c % 4 === 0) sound.tap(); });
        const t0 = performance.now();
        const loop = () => {
          if (gen !== myGen) { off(); return; }
          const t = (performance.now() - t0) / 1000;
          $('#tm', st).textContent = Math.max(0, 3 - t).toFixed(1);
          if (t >= 3) { off(); resolve(c); return; }
          requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
      });
      if (gen !== myGen) return;
      sound.good();
      answer(m.id, n);
      sentScreen(`<b style="font-size:34px;color:var(--acc)">${n}번</b><br>메인 화면에서 연타 순위를 보세요 📺`);
    },
    /* 타자로 답하기 (초성 퀴즈): 먼저 맞힌 사람이 점수. 틀리면 2초 뒤 다시 */
    type(m) {
      const el = screen(`<div class="sub" style="font-size:16px">${esc(m.title || '')}</div>
        <div style="font-size:clamp(26px,9vw,40px);font-weight:800;letter-spacing:3px;margin:8px 0 14px;word-break:keep-all">${esc(m.cs || '')}</div>
        <div style="width:100%;max-width:360px">
          <input id="ans" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="send" maxlength="40" placeholder="제목을 쳐요" style="width:100%;font-size:24px;text-align:center">
          <button class="btn primary big" id="snd" style="width:100%;margin-top:10px">보내기</button>
          <div id="st" class="sub" style="font-size:17px;min-height:26px;margin-top:10px">띄어쓰기·기호는 안 봐요 · 먼저 맞히면 점수!</div>
          <div id="tries" class="sub" style="margin-top:4px"></div></div>
        <p class="sub">글자가 더 풀리는 건 메인 화면에서 보여요 📺</p>`);
      buzz(50);
      const inp = $('#ans', el), btn = $('#snd', el), st = $('#st', el), tries = [];
      const go = () => {
        const v = inp.value.trim();
        if (!v || btn.disabled) return;
        btn.disabled = true; inp.disabled = true;
        st.textContent = '확인하는 중…'; sound.tap();
        send({ t: 'guess', id: m.id, v });
      };
      btn.onclick = go;
      inp.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go(); } };
      typeCur = { id: m.id, judge(j) {
        if (!inp.isConnected) return;
        tries.unshift(j.v);
        $('#tries', el).innerHTML = '✗ ' + tries.slice(0, 5).map((t) => `<s>${esc(t)}</s>`).join(' · ');
        st.innerHTML = `<b style="color:var(--bad)">땡! 아니에요</b> · 2초 뒤 다시`;
        sound.bad(); buzz([60, 40, 60]);
        inp.classList.remove('shake'); void inp.offsetWidth; inp.classList.add('shake');
        setTimeout(() => {
          if (!inp.isConnected) return;
          btn.disabled = false; inp.disabled = false; inp.value = ''; inp.focus();
          st.textContent = '다시 쳐 보세요';
        }, 2000);
      } };
      setTimeout(() => inp.focus(), 50);
    },
    /* 버저 (초성 퀴즈) */
    buzzer(m) {
      const el = screen(`<div class="sub" style="font-size:17px">${m.title || ''}</div><div class="big" style="font-size:22px;margin-bottom:18px">알면 누르고 <b style="color:var(--acc)">말로</b> 답해요!</div>
        <button class="bell" id="bell">🔔</button><p class="sub" style="margin-top:20px">${m.sub || '먼저 누른 사람이 답할 기회를 얻어요'}</p>`);
      $('#bell', el).onpointerdown = (e) => {
        e.preventDefault();
        sound.beep(1200, 0.15, 'square', 0.1); buzz(120);
        answer(m.id, 1);
        screen('<div class="em">🔔</div><div class="big">눌렀어요!</div><p class="sub" style="font-size:17px">메인 화면에 내 이름이 뜨면<br><b>큰 소리로 답을 말해요</b> 🎤</p>');
      };
    },
    /* 폭탄: 1 → 2 → 3 순서대로 */
    bomb(m) {
      const st = fresh(), myGen = gen;
      buzz([200, 80, 200]);
      sound.beep(300, 0.2, 'sawtooth', 0.1);
      const pos = [];
      while (pos.length < 3) {
        const c = { x: 6 + Math.random() * 64, y: 22 + Math.random() * 56 };
        if (pos.every((q) => Math.hypot(q.x - c.x, (q.y - c.y) * 0.7) > 26)) pos.push(c);
      }
      st.innerHTML = `<div class="hud"><span style="font-size:22px"><span style="font-size:34px">💣</span> <b style="color:var(--bad)">내 차례!</b></span><span>1→2→3</span></div>
        ${pos.map((c, i) => `<button data-n="${i + 1}" style="position:absolute;left:${c.x}%;top:${c.y}%;width:min(26vw,120px);aspect-ratio:1;border-radius:50%;background:${me.color};color:#111;font-size:min(12vw,54px);font-weight:800;box-shadow:0 6px 20px #0008">${i + 1}</button>`).join('')}`;
      let need = 1;
      st.querySelectorAll('[data-n]').forEach((b) => {
        b.onpointerdown = (e) => {
          e.preventDefault();
          if (gen !== myGen) return;
          if (+b.dataset.n === need) {
            b.style.visibility = 'hidden'; sound.tap(); need++;
            if (need > 3) { sound.good(); answer(m.id, 1); screen('<div class="em">👉</div><div class="big">넘겼어요!</div><p class="sub" style="font-size:17px">휴, 살았다 😮‍💨</p>'); }
          } else { sound.bad(); buzz(80); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); }
        };
      });
    },
    /* 사다리: ① 출발 줄 ② 가로줄 하나 몰래 */
    ladder(m) {
      buzz([80, 40, 80]); sound.good();
      PG.ladderPicker({ n: m.n, ALL: m.rows, prizes: m.prizes, taken: m.taken, added: m.added || [], me, sound,
        size: () => ({ w: Math.min(main.clientWidth - 24, 90 * m.n + 30), h: Math.max(240, Math.min(main.clientHeight - 320, 440)), compact: true }),
        mount: (html) => { const el = screen(html + '<p class="sub">다른 사람에게 보이지 않게 🙈</p>'); el.style.justifyContent = 'flex-start'; return el; },
        onDone: (v) => { answer(m.id, v); sentScreen('모두 고르면 메인 화면에서 공개해요 🪜'); } });
    },
  };

  // ══════════ 시작 ══════════
  window.addEventListener('load', () => {
    if (!/^https?:$/.test(location.protocol)) { screen('<div class="big">서버로 열어 주세요</div><p class="sub">python server.py 를 켠 뒤, 메인 화면의 주소로 들어와요.</p>'); return; }
    me = room ? JSON.parse(localStorage.getItem(meKey()) || 'null') : null;
    if (me) connect(); else renderJoin();
  });
})();
