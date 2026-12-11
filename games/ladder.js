/* 사다리 — 아래 칸에 순위 점수. 한 사람씩 출발 줄을 고르고, 가로줄 하나를 긋거나·지우거나·그대로 둔다.
   추첨만 하기에서는 이름 순서대로 출발, 가로줄 추가 없이 바로 공개 */
PG.register({
  id: 'ladder', name: '사다리', cat: 'draw', kind: 'group', luck: 80, same: false, better: 'high',
  unit: '받은 점수', rankNote: '도착한 아래 칸의 점수를 그대로 받아요',
  rules: ['아래 칸에 순위 점수(10·7·5·3·2·1…)가 적혀 있어요. 가로줄은 가려져 있어요.', '한 사람씩(누적 꼴찌부터) <b>출발 줄</b>을 고르고, <b>➕ 가로줄 긋기 · ✂️ 지우기 · 👌 그대로</b> 중 하나를 해요.', '앞사람이 그은 줄은 보여요. 지우기는 그 줄이나, 숨은 줄이 있을지 모르는 자리를 골라요.', '모두 고르면 한 줄씩 내려가며 공개!'],
  netRules: ['아래 칸에 순위 점수(10·7·5·3·2·1…)가 적혀 있어요. 가로줄은 가려져 있어요.', '한 사람씩(누적 꼴찌부터) <b>자기 휴대폰에서</b> 출발 줄을 고르고, <b>➕ 가로줄 긋기 · ✂️ 지우기 · 👌 그대로</b> 중 하나를 해요.', '앞사람이 그은 줄은 보여요. 지우기는 그 줄이나, 숨은 줄이 있을지 모르는 자리를 골라요.', '모두 고르면 메인 화면에서 한 줄씩 공개!'],
  luckNote: '처음부터 그어져 있는 가려진 가로줄',
  fmt: (v) => (v === null || v === undefined ? '-' : v + '점'),
  async play(ctx) {
    const { stage, rng, sound, ui, players, mode } = ctx;
    const C = window.PartyCore, esc = PG.esc;
    const n = players.length, ROWS = 16; // 16줄: 출발 줄 고르기가 약간 유리할 만큼만 (바로 아래 칸 도착 약 25%, 고르게면 17%)
    // 가려진 가로줄은 짝수 칸(2·row), 사람이 긋는 줄은 그 사이 홀수 칸 → 서로 부딪히지 않아 '막힘'으로 정보가 새지 않음
    const ALL = ROWS * 2;
    const rungs = new Set([...C.makeLadder(n, ROWS, rng, 0.42)].map((k) => { const [r0, g0] = k.split(':').map(Number); return C.rungKey(r0 * 2, g0); }));
    const isDraw = mode === 'draw';
    const prizes = isDraw ? rng.shuffle(ctx.draw.labels) : rng.shuffle(C.RANK_POINTS.slice(0, n)).map((p) => p + '점');
    const prizeVal = isDraw ? null : prizes.map((s) => parseInt(s, 10));
    const start = {}; // pid → 출발 줄
    const added = []; // [{row, gap, pid}] 사람이 그은 줄 (홀수 행)
    const cuts = []; // [{row, gap, pid, blind}] 지운 자리
    const acts = {}; // pid → 한 일 (공개 때 보여 주기)
    const pById = (id) => players.find((q) => q.id === id);
    const addedView = () => added.map((a) => ({ row: a.row, gap: a.gap, color: pById(a.pid).color, name: pById(a.pid).name }));
    /* 고른 것 적용: 잘못된 값이면 false */
    const apply = (p, v) => {
      const col = +v.col;
      if (!(col >= 0 && col < n) || players.some((q) => start[q.id] === col)) return false;
      start[p.id] = col;
      const row = +v.row, gap = +v.gap;
      if (v.act === 'add' && row % 2 === 1 && C.canAddRung(new Set(added.map((x) => C.rungKey(x.row, x.gap))), n, row, gap)) {
        added.push({ row, gap, pid: p.id }); acts[p.id] = '➕ 그었어요';
      } else if (v.act === 'cut' && gap >= 0 && gap < n - 1 && row >= 0 && row < ALL) {
        const i = added.findIndex((x) => x.row === row && x.gap === gap);
        if (i >= 0) { const by = pById(added[i].pid); added.splice(i, 1); cuts.push({ row, gap, pid: p.id, blind: false }); acts[p.id] = `✂️ ${by.name}님 줄을 지웠어요`; }
        else if (row % 2 === 0) { cuts.push({ row, gap, pid: p.id, blind: true }); acts[p.id] = '✂️ 숨은 자리를 지웠어요'; }
        else acts[p.id] = '👌 그대로';
      } else acts[p.id] = '👌 그대로';
      return true;
    };

    const geom = () => {
      const w = Math.min(stage.clientWidth - 24, 140 * n + 40), h = Math.max(260, Math.min(stage.clientHeight - 230, 560));
      const pad = 40;
      const x = (c) => pad + c * (w - 2 * pad) / (n - 1);
      const y = (row) => 20 + (row + 0.5) * (h - 40) / ALL;
      return { w, h, x, y };
    };
    const svg = (opts) => {
      const { w, h, x, y } = geom();
      let s = `<svg width="${w}" height="${h}" style="display:block;margin:0 auto;touch-action:none">`;
      if (opts.fog) s += `<defs><pattern id="fog" width="26" height="26" patternUnits="userSpaceOnUse"><rect width="26" height="26" fill="#232a4f"/><text x="8" y="18" font-size="12" fill="#353e6e">?</text></pattern></defs><rect x="0" y="10" width="${w}" height="${h - 20}" rx="10" fill="url(#fog)"/>`;
      for (let c = 0; c < n; c++) s += `<line x1="${x(c)}" y1="0" x2="${x(c)}" y2="${h}" stroke="#58608f" stroke-width="5" stroke-linecap="round"/>`;
      const draw = (row, gap, color) => { s += `<line x1="${x(gap)}" y1="${y(row)}" x2="${x(gap + 1)}" y2="${y(row)}" stroke="${color}" stroke-width="5" stroke-linecap="round"/>`; };
      if (opts.all) rungs.forEach((k) => { const [row, gap] = k.split(':').map(Number); draw(row, gap, '#8a93c9'); });
      (opts.mine || []).forEach((a) => draw(a.row, a.gap, a.color));
      if (opts.cells) {
        const ch = Math.min(22, (h - 40) / ROWS - 4);
        for (let row = 1; row < ALL; row += 2) for (let gap = 0; gap < n - 1; gap++) {
          s += `<rect data-r="${row}" data-g="${gap}" x="${x(gap) + 7}" y="${y(row) - ch / 2}" width="${x(gap + 1) - x(gap) - 14}" height="${ch}" rx="7" fill="#ffffff" opacity=".07" style="cursor:pointer"/>`;
        }
      }
      (opts.cuts || []).forEach((c) => {
        const cx = (x(c.gap) + x(c.gap + 1)) / 2;
        s += `<line x1="${x(c.gap) + 6}" y1="${y(c.row)}" x2="${x(c.gap + 1) - 6}" y2="${y(c.row)}" stroke="#ff6b6b" stroke-width="3" stroke-dasharray="4 5" opacity="${c.hit ? 1 : .45}"/><text x="${cx}" y="${y(c.row) + 6}" font-size="16" text-anchor="middle" opacity="${c.hit ? 1 : .5}">✂️</text>`;
      });
      (opts.paths || []).forEach((p) => { s += p; });
      return s + '</svg>';
    };
    const header = (sel) => {
      const { w } = geom();
      return `<div style="width:${w}px;margin:0 auto;display:grid;grid-template-columns:repeat(${n},1fr);gap:4px;text-align:center">${[...Array(n)].map((_, c) => {
        const who = players.find((p) => start[p.id] === c);
        return `<button class="btn small" data-c="${c}" ${who || !sel ? 'disabled' : ''} style="padding:0 4px;${who ? `background:${who.color};color:#111;opacity:1` : ''}">${who ? esc(who.name) : '▼ 여기'}</button>`;
      }).join('')}</div>`;
    };
    const footer = () => {
      const { w } = geom();
      return `<div style="width:${w}px;margin:6px auto 0;display:grid;grid-template-columns:repeat(${n},1fr);gap:4px;text-align:center">${prizes.map((p) => `<div class="chip" style="justify-content:center;font-weight:800;color:var(--acc)">${esc(p)}</div>`).join('')}</div>`;
    };

    if (isDraw) {
      players.forEach((p, i) => { start[p.id] = i; });
    } else {
      // 1) 한 사람씩 고르기
      for (const p of players) {
        if (ctx.net) {
          // 📱 그 사람 휴대폰에서 몰래 고르기. 메인 화면은 기다림 (안 되면 여기서 대신)
          const net = ctx.net, idx = players.indexOf(p);
          const taken = {};
          players.forEach((q) => { if (start[q.id] !== undefined) taken[start[q.id]] = { name: q.name, color: q.color }; });
          const h = net.ask([p.id], { kind: 'ladder', n, rows: ALL, prizes, taken, added: addedView() },
            { after: '<div class="em">🪜</div><div class="big">골랐어요!</div><p class="sub" style="font-size:17px">모두 고르면 메인 화면에서 공개해요 📺</p>' });
          net.screen(players.slice(idx + 1).map((q) => q.id), `<div class="em">🙈</div><div class="big">${esc(p.name)}님이 고르는 중</div><p class="sub" style="font-size:17px">곧 내 차례가 와요</p>`);
          const viaPhone = await new Promise((resolve) => {
            stage.innerHTML = `<div class="center pop" style="padding:16px"><div class="sub" style="font-size:18px">사다리 · ${idx + 1} / ${players.length}</div>
              <div class="who" style="color:${p.color};margin:10px 0">${esc(p.name)}님</div>
              <div style="font-size:24px">📱 휴대폰으로 <b>출발 줄</b>을 고르고 <b>긋기·지우기·그대로</b> 중 하나를 몰래 고르는 중…</div>
              <div class="row c" style="margin-top:16px">${players.map((q) => `<span class="chip">${PG.nameTag(q)} ${start[q.id] !== undefined ? '✓' : q.id === p.id ? '🙈' : '⏳'}</span>`).join('')}</div>
              <div class="row c" style="margin-top:24px"><button class="btn ghost" id="here">휴대폰이 안 되면: 이 화면에서 고르기</button></div></div>`;
            stage.querySelector('#here').onclick = () => { h.cancel(); resolve(false); };
            h.promise.then((a) => {
              if (!(p.id in a)) return;
              if (!apply(p, a[p.id] || {})) return resolve(false);
              sound.good(); resolve(true);
            });
          });
          if (PG.gone(stage)) return null;
          if (viaPhone) continue;
        }
        await ui.handoff(stage, p, '사다리 · 출발 줄 고르고 긋기·지우기·그대로', '다른 사람은 화면을 보지 마세요 🙈');
        if (PG.gone(stage)) return null;
        await new Promise((resolve) => {
          const taken = {};
          players.forEach((q) => { if (start[q.id] !== undefined) taken[start[q.id]] = { name: q.name, color: q.color }; });
          PG.ladderPicker({ n, ALL, prizes, taken, added: addedView(), me: p, sound,
            size: () => ({ w: Math.min(stage.clientWidth - 24, 140 * n + 40), h: Math.max(260, Math.min(stage.clientHeight - 300, 520)), compact: false }),
            mount: (html) => {
              stage.innerHTML = `<div style="width:100%;padding:10px"><div class="center sub" style="font-size:18px;margin:24px 0 4px"><b style="color:${p.color}">${esc(p.name)}</b>님 차례</div>${html}</div>`;
              stage.style.justifyContent = 'flex-start';
              return stage;
            },
            onDone: (v) => { apply(p, v); stage.style.justifyContent = ''; resolve(); } });
        });
      }
      // 지우기 → 숨은 줄에서 빼기(맞혔는지 기록), 그은 줄 더하기
      cuts.forEach((c) => { if (c.blind) { c.hit = rungs.has(C.rungKey(c.row, c.gap)); rungs.delete(C.rungKey(c.row, c.gap)); } else c.hit = true; });
      added.forEach((a) => rungs.add(C.rungKey(a.row, a.gap)));
    }

    // 2) 공개
    if (PG.gone(stage)) return null;
    if (ctx.net) ctx.net.screen(players.map((p) => p.id), '<div class="em">🪜</div><div class="big">공개!</div><p class="sub" style="font-size:17px">메인 화면을 보세요 📺</p>');
    const results = {};
    const order = players.slice();
    const paths = [];
    const { x, y } = geom();
    const showPaths = () => {
      stage.innerHTML = `<div style="width:100%;padding:10px"><div class="center" style="font-size:22px;margin:30px 0 10px">🪜 공개!</div>
        ${header(false)}${svg({ all: true, paths, cuts })}${footer()}
        <div class="row c" id="res" style="margin-top:10px">${order.filter((p) => results[p.id] !== undefined).map((p) => `<span class="chip">${PG.nameTag(p)} → <b>${esc(prizes[results[p.id]])}</b></span>`).join('')}</div></div>`;
      stage.style.justifyContent = 'flex-start';
    };
    for (const p of order) {
      const { steps, end } = C.ladderPath(rungs, n, ALL, start[p.id]);
      const { h } = geom();
      const pts = steps.map((s) => `${x(s.col)},${s.row < 0 ? 0 : s.row >= ALL ? h : y(s.row)}`).join(' ');
      paths.push(`<polyline points="${pts}" fill="none" stroke="${p.color}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"><animate attributeName="stroke-dashoffset" from="100" to="0" dur="1.6s" fill="freeze"/></polyline>`);
      showPaths();
      sound.tick();
      await PG.sleep(1750);
      if (PG.gone(stage)) return null;
      // 이미 그려진 선은 다시 애니메이션하지 않게
      paths[paths.length - 1] = paths[paths.length - 1].replace('stroke-dashoffset="100"', 'stroke-dashoffset="0"').replace(/<animate[^>]*\/>/, '');
      results[p.id] = end;
      showPaths();
      sound.good();
      await PG.sleep(400);
    }
    const labels = {};
    players.forEach((p) => { labels[p.id] = prizes[results[p.id]]; });
    const actLine = isDraw ? '' : `<div class="sub" style="margin-top:14px;font-size:16px;line-height:1.9">${players.map((p) => {
      const c = cuts.find((x) => x.pid === p.id);
      return `${PG.nameTag(p)} ${esc(acts[p.id] || '👌 그대로')}${c && c.blind ? (c.hit ? ' → <b style="color:var(--good)">진짜 있었어요!</b>' : ' → 없던 자리') : ''}`;
    }).join('<br>')}</div>`;
    await ui.wait(stage, `<h2>사다리 결과</h2><div class="row c">${players.map((p) => `<span class="chip" style="font-size:20px">${PG.nameTag(p)} → <b>${esc(labels[p.id])}</b></span>`).join('')}</div>${actLine}`, isDraw ? '결과 보기' : '판 결과 보기');
    stage.style.justifyContent = '';
    if (isDraw) return { labels };
    const points = {};
    players.forEach((p) => { points[p.id] = prizeVal[results[p.id]]; });
    return { points, labels, detail: '사다리: 도착한 칸의 점수를 그대로 받아요.' };
  },
});
