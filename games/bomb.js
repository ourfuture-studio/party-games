/* 폭탄 돌리기 — 작은 과제(숫자 1·2·3 순서대로 탭)를 끝내야 다음 사람에게 넘김.
   폭탄은 15~40초 사이 아무 때나 터지고, 터진 사람이 빠진다. 늦게 빠질수록 높은 순위 */
PG.register({
  id: 'bomb', name: '폭탄 돌리기', cat: 'draw', kind: 'group', luck: 55, same: false, better: 'high',
  unit: '버틴 순서', rankNote: '늦게 빠질수록 높은 순위 (마지막까지 남으면 1위)',
  rules: ['폭탄을 든 사람은 화면의 <b>숫자 1 → 2 → 3</b>을 순서대로 탭해야 다음 사람에게 넘길 수 있어요.', '폭탄은 <b>15~40초 사이 아무 때나</b> 터져요. 터질 때 들고 있던 사람이 빠져요.', '한 명이 남을 때까지 계속! 화면(기기)을 옆 사람에게 빨리 넘기세요.'],
  netRules: ['폭탄을 든 사람의 <b>휴대폰에 숫자 1·2·3</b>이 떠요. 순서대로 누르면 다음 사람에게 넘어가요.', '폭탄은 <b>15~40초 사이 아무 때나</b> 터져요. 터질 때 들고 있던 사람이 빠져요.', '한 명이 남을 때까지 계속! 내 차례가 오면 휴대폰이 부르르 떨려요.'],
  luckNote: '폭탄이 터지는 때',
  fmt: (v) => (v === null || v === undefined ? '-' : v + '등'),
  async play(ctx) {
    const { stage, rng, sound, ui } = ctx;
    const esc = PG.esc;
    let alive = ctx.players.slice();
    const out = []; // 빠진 순서
    let holder = Math.floor(rng() * alive.length);
    let roundNo = 0;
    while (alive.length > 1) {
      roundNo++;
      await ui.wait(stage, `<div class="sub" style="font-size:18px">${roundNo}번째 폭탄 · 남은 ${alive.length}명</div>
        <div style="font-size:90px">💣</div>
        <div class="row c">${alive.map((p) => `<span class="chip">${PG.nameTag(p)}</span>`).join('')}</div>
        <div style="margin-top:12px;font-size:22px">처음 드는 사람: <b style="color:${alive[holder].color}">${esc(alive[holder].name)}</b></div>`, '불 붙이기 🔥');
      if (PG.gone(stage)) return null;
      const fuse = 15 + rng() * 25;
      let cleanup = () => {};
      const boomIdx = await new Promise((resolve) => {
        const t0 = performance.now();
        let need = 1, passing = false, lastTick = 0;
        let curAsk = null;
        const net = ctx.net;
        const pass = () => {
          if (curAsk) { curAsk.cancel(); curAsk = null; }
          passing = true; sound.good();
          holder = (holder + 1) % alive.length;
          stage.innerHTML = `<div class="center pop"><div class="sub" style="font-size:20px">넘겨요! 👉</div><div class="who" style="color:${alive[holder].color}">${esc(alive[holder].name)}</div></div>`;
          setTimeout(() => { passing = false; if (!PG.gone(stage) && !exploded) task(); }, 700);
        };
        cleanup = () => { if (curAsk) { curAsk.cancel(); curAsk = null; } };
        const task = () => {
          const p = alive[holder];
          need = 1;
          if (net) {
            const nx = alive[(holder + 1) % alive.length];
            curAsk = net.ask([p.id], { kind: 'bomb' }, { after: false, onAnswer: () => { if (!passing && !exploded && alive[holder] === p) pass(); } });
            net.screen(alive.filter((q) => q !== p).map((q) => q.id), `<div class="em">💣</div><div class="big"><span style="color:${p.color}">${esc(p.name)}</span>님이 들고 있어요!</div><p class="sub" style="font-size:18px">다음은 <b style="color:${nx.color}">${esc(nx.name)}</b>님 ${nx.id === p.id ? '' : '— 준비하세요!'}</p>`);
          }
          const pos = [];
          while (pos.length < 3) {
            const c = { x: 8 + Math.random() * 76, y: 26 + Math.random() * 56 };
            if (pos.every((q) => Math.hypot(q.x - c.x, (q.y - c.y) * 0.8) > 18)) pos.push(c);
          }
          stage.innerHTML = net
            ? `<div class="hud"><span>💣 폭탄 돌리기</span><span>남은 ${alive.length}명</span></div>
              <div class="center pop"><div style="font-size:110px;line-height:1" class="shake">💣</div>
                <div class="who" style="color:${p.color};margin:8px 0">${esc(p.name)}</div>
                <div style="font-size:24px">📱 휴대폰에서 <b>1 → 2 → 3</b> 눌러서 넘기세요!</div>
                <div class="row c" style="margin-top:12px">${alive.map((q) => `<span class="chip" style="${q === p ? `border-color:${q.color};border-width:2px` : ''}">${PG.nameTag(q)}</span>`).join('')}</div>
                <div class="row c" style="margin-top:22px;opacity:.75"><span class="sub">휴대폰이 안 되면 여기서:</span>${[1, 2, 3].map((n) => `<button class="btn small" data-n="${n}">${n}</button>`).join('')}</div></div>`
            : `<div class="hud"><span style="font-size:22px"><span style="font-size:30px">💣</span> <b style="color:${p.color};font-size:28px">${esc(p.name)}</b></span><span>남은 ${alive.length}명</span></div>
            ${pos.map((c, i) => `<button data-n="${i + 1}" style="position:absolute;left:${c.x}%;top:${c.y}%;width:min(17vw,110px);aspect-ratio:1;border-radius:50%;background:${p.color};color:#111;font-size:min(9vw,52px);font-weight:800;box-shadow:0 6px 20px #0008">${i + 1}</button>`).join('')}`;
          stage.querySelectorAll('[data-n]').forEach((b) => {
            b.onpointerdown = (e) => {
              e.preventDefault();
              if (passing) return;
              if (+b.dataset.n === need) {
                b.style.visibility = 'hidden'; sound.tap(); need++;
                if (need > 3) pass();
              } else { sound.bad(); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); }
            };
          });
        };
        let exploded = false;
        task();
        const loop = () => {
          if (PG.gone(stage)) return;
          const t = (performance.now() - t0) / 1000;
          if (t - lastTick > 0.5) { lastTick = t; sound.tick(); }
          if (t >= fuse) { exploded = true; cleanup(); resolve(holder); return; }
          requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
      });
      if (PG.gone(stage)) return null;
      const loser = alive[boomIdx];
      sound.boom();
      if (ctx.net) {
        ctx.net.screen([loser.id], '<div class="em">💥</div><div class="big" style="color:var(--bad)">펑! 탈락…</div><p class="sub" style="font-size:17px">남은 사람을 응원해요 📣</p>');
        ctx.net.screen(alive.filter((q) => q !== loser).map((q) => q.id), `<div class="em">💥</div><div class="big"><span style="color:${loser.color}">${esc(loser.name)}</span> 탈락!</div><p class="sub" style="font-size:17px">살았다! 다음 폭탄을 기다려요</p>`);
      }
      stage.innerHTML = `<div class="center pop" style="background:radial-gradient(circle,#7a1f1f,transparent 70%);padding:40px;border-radius:50%"><div style="font-size:120px">💥</div>
        <div class="who" style="color:${loser.color}">${esc(loser.name)} 탈락!</div></div>`;
      stage.classList.add('shake');
      await PG.sleep(1800);
      stage.classList.remove('shake');
      out.push(loser.id);
      alive.splice(boomIdx, 1);
      holder = boomIdx % alive.length; // 다음 폭탄은 터진 사람 다음 사람부터
    }
    const order = [alive[0].id].concat(out.slice().reverse());
    const nameOf = (id) => ctx.players.find((p) => p.id === id).name;
    await ui.wait(stage, `<div style="font-size:70px">🏆</div><div class="who" style="color:${alive[0].color}">${esc(alive[0].name)} 생존!</div>
      <p class="sub" style="font-size:16px">탈락 순서: ${out.map((id) => esc(nameOf(id))).join(' → ')}</p>`, '판 결과 보기');
    const labels = {};
    order.forEach((id, i) => { labels[id] = i === 0 ? '끝까지 생존' : `${out.indexOf(id) + 1}번째 탈락`; });
    return { order, labels, detail: '탈락 순서: ' + out.map((id) => esc(nameOf(id))).join(' → ') };
  },
});
