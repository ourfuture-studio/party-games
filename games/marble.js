/* 구슬 레이스 — 이름 구슬이 장애물 판을 굴러 내려가 도착 순서로 순위.
   점수 판: 출발 전 한 사람씩 3초 연타 → 많이 누른 순서대로 출발 칸 고르기. 추첨만 하기: 출발 칸 무작위 */
PG.register({
  id: 'marble', name: '구슬 레이스', cat: 'draw', kind: 'group', luck: 85, same: false, better: 'high',
  unit: '도착 순서', rankNote: '먼저 도착할수록 높은 순위',
  rules: ['이름이 적힌 구슬이 못·회전 막대·깔때기가 있는 판을 굴러 내려가요. <b>먼저 도착한 순서</b>가 순위!', '출발 전에 한 사람씩 <b>3초 연타</b> → 많이 누른 사람부터 출발 칸을 골라요.', '판은 3가지: 못 숲 / 회전문 / 깔때기.'],
  netRules: ['이름이 적힌 구슬이 못·회전 막대·범퍼가 있는 판을 굴러 내려가요. <b>먼저 도착한 순서</b>가 순위!', '📱 먼저 <b>모두 동시에 휴대폰으로 3초 연타</b> → 많이 누른 사람부터 휴대폰에서 출발 칸을 골라요.', '판은 3가지: 못 숲 / 회전문 / 깔때기.'],
  luckNote: '구슬이 튕기는 방향 (출발 칸은 연타로 고름)',
  fmt: (v) => (v === null || v === undefined ? '-' : v + '등'),
  async play(ctx) {
    const { stage, sound, ui, players, mode } = ctx;
    const Sim = window.MarbleSim, C = window.PartyCore, esc = PG.esc;
    const isDraw = mode === 'draw';
    const r = C.rng(ctx.seed ^ 0x5bd1e995);

    // 1) 판 고르기
    const mapId = await new Promise((resolve) => {
      stage.innerHTML = `<div class="center" style="padding:16px;max-width:800px"><h2>🔮 구슬 레이스 — 판 고르기</h2>
        <div class="row c">${Sim.MAPS.map((m) => `<button class="btn big" data-m="${m.id}" style="flex-direction:column;padding:14px 20px;min-width:180px">${m.name}<small class="sub" style="font-weight:500">${m.desc}</small></button>`).join('')}</div>
        <div class="row c" style="margin-top:14px"><button class="btn primary" data-m="random">🎲 아무 판이나</button></div></div>`;
      stage.querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => resolve(b.dataset.m === 'random' ? Sim.MAPS[Math.floor(Math.random() * 3)].id : b.dataset.m); });
    });
    if (PG.gone(stage)) return null;

    // 2) 출발 칸 정하기
    const slotOf = {};
    if (isDraw) {
      const slots = r.shuffle([...Array(Sim.SLOTS).keys()]);
      players.forEach((p, i) => { slotOf[p.id] = slots[i]; });
    } else {
      const taps = {};
      const info0 = Object.fromEntries(players.map((q) => [q.id, q]));
      const net = ctx.net;
      if (net) {
        // 📱 모두 동시에 3초 연타
        const ids = players.map((q) => q.id);
        await new Promise((resolve) => {
          let h = null;
          const draw = () => {
            if (PG.gone(stage)) return;
            const got = Object.keys(h ? h.answers : {});
            const rk = C.rankRaws(Object.fromEntries(got.map((id) => [id, +h.answers[id]])), 'high');
            stage.innerHTML = `<div class="center${h ? '' : ' pop'}" style="padding:16px;max-width:560px;width:100%"><div class="sub" style="font-size:18px">구슬 레이스</div>
              <h2 style="font-size:32px;margin:6px 0">📱 각자 휴대폰으로 <b style="color:var(--acc)">3초 연타!</b></h2>
              <p class="sub" style="font-size:17px">많이 누른 사람부터 출발 칸을 골라요</p>
              ${PG.rankList(got.sort((a, b) => rk[a] - rk[b]).map((id) => ({ p: info0[id], rank: rk[id], value: '👆 ' + h.answers[id] + '번' }))
                .concat(players.filter((q) => !got.includes(q.id)).map((q) => ({ p: q, rank: 0, value: '', note: net.isOnline(q.id) ? '연타 준비 중…' : '📵 연결 끊김' }))), '🔥 연타 순위')}
              <div class="row c" style="margin-top:16px"><button class="btn" id="close">마감 (안 한 사람은 0번)</button></div></div>`;
            stage.querySelector('#close').onclick = () => { if (confirm('지금 마감할까요?')) h.cancel(); };
          };
          h = net.ask(ids, { kind: 'tap3', title: '🔮 구슬 레이스 · 3초 연타', sub: '많이 누를수록 출발 칸을 먼저 골라요' }, { onAnswer: () => { sound.tap(); draw(); }, after: false });
          draw();
          h.promise.then((a) => { ids.forEach((id) => { taps[id] = id in a ? +a[id] || 0 : 0; }); resolve(); });
        });
        if (PG.gone(stage)) return null;
        sound.good();
        await PG.sleep(900);
      }
      for (const p of (net ? [] : players)) {
        await ui.handoff(stage, p, '구슬 레이스 · 3초 연타', '많이 누를수록 출발 칸을 먼저 골라요');
        if (PG.gone(stage)) return null;
        await ui.countdown(stage);
        if (PG.gone(stage)) return null;
        taps[p.id] = await new Promise((resolve) => {
          let n = 0;
          stage.innerHTML = `<div class="hud"><span>${esc(p.name)}</span><span><b id="tm">3.0</b>초</span></div><div class="huge" id="n">0</div><div class="sub">탭! 탭! 탭!</div>`;
          const off = PG.listenTap(stage, () => { n++; stage.querySelector('#n').textContent = n; });
          const t0 = performance.now();
          const loop = () => {
            if (PG.gone(stage)) { off(); return; }
            const t = (performance.now() - t0) / 1000;
            stage.querySelector('#tm').textContent = Math.max(0, 3 - t).toFixed(1);
            if (t >= 3) { off(); sound.good(); setTimeout(() => resolve(n), 300); return; }
            requestAnimationFrame(loop);
          };
          requestAnimationFrame(loop);
        });
        if (PG.gone(stage)) return null;
        // 방금 기록 + 지금까지 연타 순위
        const sofar = C.rankRaws(Object.fromEntries(Object.keys(taps).map((id) => [id, taps[id]])), 'high');
        const ids = Object.keys(taps).sort((a, b) => sofar[a] - sofar[b]);
        await ui.wait(stage, `<div style="font-size:20px">👆 <b style="color:${p.color}">${esc(p.name)}</b>님 연타</div>
          <div class="huge" style="color:${p.color}">${taps[p.id]}번</div>
          <div style="font-size:22px;margin-bottom:14px">${PG.medal(sofar[p.id])} 지금 <b>${sofar[p.id]}위</b></div>
          <div style="max-width:420px;margin:0 auto">${PG.rankList(ids.map((id) => ({ p: info0[id], rank: sofar[id], value: taps[id] + '번', active: id === p.id })), '🔥 연타 순위')}</div>`,
          Object.keys(taps).length < players.length ? '다음 사람 ▶' : '출발 칸 고르기 ▶');
        if (PG.gone(stage)) return null;
      }
      // 연타 많은 순서로 고르기 (같으면 먼저 한 사람)
      const pickOrder = players.slice().sort((a, b) => taps[b.id] - taps[a.id]);
      const tapRank = C.rankRaws(taps, 'high');
      for (const p of pickOrder) {
        if (PG.gone(stage)) return null;
        let pickAsk = null;
        if (ctx.net) {
          const pos = pickOrder.indexOf(p);
          pickAsk = ctx.net.ask([p.id], { kind: 'pick', sub: `🔥 연타 ${taps[p.id]}번 · ${tapRank[p.id]}위`, title: '출발 칸을 고르세요 🔮', note: '왼쪽부터 1~' + Sim.SLOTS + '번 칸',
            options: [...Array(Sim.SLOTS)].map((_, s) => { const who = players.find((q) => slotOf[q.id] === s); return { v: s, label: s + 1 + '번', taken: who ? who.name : '', color: who ? who.color : '' }; }) },
          { after: '<div class="em">🔮</div><div class="big">출발 칸 골랐어요</div><p class="sub" style="font-size:17px">메인 화면을 보세요 📺</p>' });
          ctx.net.screen(pickOrder.slice(pos + 1).map((q) => q.id), `<div class="em">⏳</div><div class="big">${esc(p.name)}님이 고르는 중</div><p class="sub" style="font-size:17px">곧 내 차례가 와요 (연타 순서대로)</p>`);
        }
        await new Promise((resolve) => {
          if (pickAsk) pickAsk.promise.then((a) => {
            if (!(p.id in a) || slotOf[p.id] !== undefined) return;
            const s = +a[p.id];
            if (players.some((q) => slotOf[q.id] === s)) return;
            slotOf[p.id] = s; sound.tap(); stage.style.justifyContent = ''; stage.style.overflow = ''; resolve();
          });
          const narrow0 = stage.clientWidth < 620;
          stage.innerHTML = `<div style="padding:16px;width:100%;max-width:980px;display:flex;gap:18px;flex-wrap:wrap;align-items:flex-start;justify-content:center">
            <div style="flex:1 1 280px;max-width:340px">${PG.rankList(pickOrder.map((q) => ({
              p: q, rank: tapRank[q.id], value: '👆 ' + taps[q.id] + '번', active: q.id === p.id,
              note: slotOf[q.id] !== undefined ? `🔮 ${slotOf[q.id] + 1}번 칸 출발` : (q.id === p.id ? '⬅ 지금 고르는 중' : '기다리는 중'),
            })), '🔥 연타 순위 = 고르는 순서')}</div>
            <div style="flex:2 1 420px;text-align:center">
              <div class="sub" style="font-size:16px">🏁 ${Sim.MAPS.find((m) => m.id === mapId).name} 판 · 출발 칸 고르기</div>
              <h2 style="margin:10px 0 16px;font-size:${narrow0 ? 24 : 30}px">${PG.medal(tapRank[p.id])} <b style="color:${p.color}">${esc(p.name)}</b>님, 출발 칸을 고르세요</h2>
              <div style="display:grid;grid-template-columns:repeat(${narrow0 ? 4 : Sim.SLOTS},1fr);gap:8px">${[...Array(Sim.SLOTS)].map((_, s) => {
                const who = players.find((q) => slotOf[q.id] === s);
                return `<button class="btn" data-s="${s}" ${who ? 'disabled' : ''} style="min-height:76px;padding:4px;flex-direction:column;gap:2px;${who ? `background:${who.color};color:#111;opacity:1` : ''}">
                  <span style="font-size:24px">${who ? '🔮' : '⚪'}</span><span style="font-size:${who ? 13 : 16}px">${who ? esc(who.name) : s + 1 + '번'}</span></button>`;
              }).join('')}</div>
              <p class="sub" style="margin-top:12px">${ctx.net ? '📱 <b>휴대폰에서 고르세요</b> (여기서 대신 눌러도 돼요) · ' : ''}칸은 왼쪽부터 1~${Sim.SLOTS}번 · 이미 고른 칸은 색으로 표시돼요</p></div></div>`;
          stage.style.justifyContent = 'flex-start'; stage.style.overflow = 'auto';
          stage.querySelectorAll('[data-s]').forEach((b) => { b.onclick = () => { if (pickAsk) pickAsk.cancel(); slotOf[p.id] = +b.dataset.s; sound.tap(); stage.style.justifyContent = ''; stage.style.overflow = ''; resolve(); }; });
        });
        if (PG.gone(stage)) return null;
      }
    }

    // 3) 레이스
    if (ctx.net) ctx.net.screen(players.map((p) => p.id), '<div class="em">🔮</div><div class="big">레이스 시작!</div><p class="sub" style="font-size:17px">메인 화면을 보세요 📺<br>내 구슬을 응원해요!</p>');
    const race = Sim.createRace({ seed: ctx.seed, mapId, starts: players.map((p) => ({ id: p.id, slot: slotOf[p.id] })) });
    const map = race.map;
    const info = {};
    players.forEach((p) => { info[p.id] = p; });
    // 좁은 화면(세로 휴대폰)은 판을 넓게, 도착 순서는 아래 한 줄로
    const narrow = stage.clientWidth < 620;
    stage.innerHTML = narrow
      ? `<div style="position:absolute;inset:0;display:flex;flex-direction:column;gap:8px;padding:8px">
        <canvas id="cv" style="flex:1;min-height:0;width:100%;border-radius:14px;background:#10142a"></canvas>
        <canvas id="mini" style="display:none"></canvas>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;min-height:40px"><span class="sub">도착</span><span id="arr" style="display:contents"></span><span class="sub" id="tm" style="margin-left:auto"></span></div></div>`
      : `<div style="position:absolute;inset:0;display:flex;gap:10px;padding:10px">
        <canvas id="cv" style="flex:1;min-width:0;border-radius:14px;background:#10142a"></canvas>
        <canvas id="mini" style="width:46px;border-radius:10px;background:#10142a"></canvas>
        <div style="width:min(220px,32vw);display:flex;flex-direction:column;gap:6px"><div class="sub">도착 순서</div><div id="arr" style="display:flex;flex-direction:column;gap:6px"></div>
          <div class="sub" id="tm" style="margin-top:auto"></div></div></div>`;
    const cv = stage.querySelector('#cv'), mini = stage.querySelector('#mini'), arr = stage.querySelector('#arr'), tmEl = stage.querySelector('#tm');
    const g = cv.getContext('2d'), mg = mini.getContext('2d');
    let cam = 0, shownArr = 0, go = false, last = performance.now(), lastBoing = 0;
    const resize = () => {
      for (const c of [cv, mini]) { c.width = c.clientWidth * devicePixelRatio; c.height = c.clientHeight * devicePixelRatio; }
    };
    resize();
    const drawWorld = (ctx2, sc, ox, oy, mini2) => {
      ctx2.save(); ctx2.translate(ox, oy); ctx2.scale(sc, sc);
      ctx2.strokeStyle = '#5b6496'; ctx2.lineWidth = mini2 ? 6 : 4; ctx2.lineCap = 'round';
      for (const s of map.segs) { ctx2.beginPath(); ctx2.moveTo(s.x1, s.y1); ctx2.lineTo(s.x2, s.y2); ctx2.stroke(); }
      for (const p of map.pegs) {
        if (p.bump) {
          // 범퍼: 맞은 직후 번쩍
          const fresh = p.hitT !== undefined && race.t - p.hitT < 0.18;
          if (fresh && !mini2) { ctx2.fillStyle = 'rgba(255,95,162,.35)'; ctx2.beginPath(); ctx2.arc(p.x, p.y, p.r + 10 + (race.t - p.hitT) * 60, 0, 7); ctx2.fill(); }
          ctx2.fillStyle = fresh ? '#fff3a0' : '#ff5fa2'; ctx2.beginPath(); ctx2.arc(p.x, p.y, p.r, 0, 7); ctx2.fill();
          if (!mini2) { ctx2.strokeStyle = '#ffd1e6'; ctx2.lineWidth = 3; ctx2.beginPath(); ctx2.arc(p.x, p.y, p.r - 5, 0, 7); ctx2.stroke(); }
        } else { ctx2.fillStyle = '#8a93c9'; ctx2.beginPath(); ctx2.arc(p.x, p.y, p.r, 0, 7); ctx2.fill(); }
      }
      ctx2.strokeStyle = '#ff9f43'; ctx2.lineWidth = mini2 ? 8 : 6;
      for (const s of race.spinnerSegs()) { ctx2.beginPath(); ctx2.moveTo(s.x1, s.y1); ctx2.lineTo(s.x2, s.y2); ctx2.stroke(); }
      // 결승선
      for (let x = 0; x < map.W; x += 12) { ctx2.fillStyle = (x / 12) % 2 ? '#fff' : '#222'; ctx2.fillRect(x, map.finishY, 12, 6); }
      for (const m of race.marbles) {
        if (m.done && m.y > map.finishY + 40) continue;
        const p = info[m.id];
        ctx2.fillStyle = p.color; ctx2.beginPath(); ctx2.arc(m.x, m.y, mini2 ? 14 : Sim.R, 0, 7); ctx2.fill();
        if (!mini2) {
          ctx2.strokeStyle = '#0008'; ctx2.lineWidth = 1.5; ctx2.stroke();
          ctx2.font = 'bold 11px system-ui'; ctx2.textAlign = 'center'; ctx2.fillStyle = '#fff';
          ctx2.fillText(p.name.slice(0, 4), m.x, m.y - Sim.R - 4);
        }
      }
      ctx2.restore();
    };
    return await new Promise((resolve) => {
      const frame = (now) => {
        if (PG.gone(stage)) return;
        const dt = Math.min(1 / 30, (now - last) / 1000); last = now;
        if (go && !race.done) {
          const b0 = race.bumps || 0;
          race.step(dt);
          if ((race.bumps || 0) > b0 && now - lastBoing > 90) { lastBoing = now; sound.beep(520 + Math.random() * 260, 0.07, 'triangle', 0.07); }
        }
        // 카메라: 아직 안 온 구슬 중 가장 앞선 구슬
        const live = race.marbles.filter((m) => !m.done);
        const focus = live.length ? Math.max(...live.map((m) => m.y)) : map.finishY;
        const W = cv.width / devicePixelRatio, H = cv.height / devicePixelRatio;
        const sc = Math.min(W / map.W, 2.2);
        const viewH = H / sc;
        const target = Math.max(0, Math.min(map.H - viewH, focus - viewH * 0.55));
        cam += (target - cam) * Math.min(1, dt * 4);
        g.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
        g.clearRect(0, 0, W, H);
        drawWorld(g, sc, (W - map.W * sc) / 2, -cam * sc, false);
        if (!narrow) {
          const mw = mini.width / devicePixelRatio, mh = mini.height / devicePixelRatio, ms = Math.min(mw / map.W, mh / map.H);
          mg.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
          mg.clearRect(0, 0, mw, mh);
          drawWorld(mg, ms, (mw - map.W * ms) / 2, 0, true);
          mg.strokeStyle = '#ffc94d'; mg.lineWidth = 1.5; mg.strokeRect(1, cam * ms, mw - 2, viewH * ms);
        }
        while (shownArr < race.order.length) {
          const p = info[race.order[shownArr]];
          shownArr++;
          arr.insertAdjacentHTML('beforeend', `<span class="chip pop" style="font-size:${narrow ? 13 : 16}px"><b>${shownArr}</b> ${PG.nameTag(p)}</span>`);
          shownArr === 1 ? sound.fanfare() : sound.good();
        }
        tmEl.textContent = go ? race.t.toFixed(1) + '초' : '';
        if (race.done) {
          setTimeout(async () => {
            const order = race.order.slice();
            if (isDraw) { resolve({ order }); return; }
            const labels = {};
            order.forEach((id, i) => { labels[id] = (i + 1) + '등'; });
            resolve({ order, labels, detail: `구슬 레이스 · ${Sim.MAPS.find((m) => m.id === mapId).name} 판${race.timeout ? ' (시간 초과: 더 내려간 순서)' : ''}` });
          }, 1500);
          return;
        }
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
      // 3·2·1 뒤 출발
      const ov = document.createElement('div');
      ov.className = 'overlay'; ov.style.position = 'absolute'; ov.style.background = 'transparent'; ov.style.pointerEvents = 'none';
      stage.appendChild(ov);
      (async () => {
        for (const n of ['3', '2', '1', '출발!']) {
          if (PG.gone(stage)) return;
          ov.innerHTML = `<div class="huge pop" style="text-shadow:0 4px 20px #000">${n}</div>`;
          sound.beep(n === '출발!' ? 880 : 600, 0.15, 'triangle', 0.12);
          await PG.sleep(700);
        }
        ov.remove(); go = true; last = performance.now();
      })();
    });
  },
});
