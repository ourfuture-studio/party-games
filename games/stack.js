/* 블록 쌓기 — 좌우로 움직이는 블록을 탭해서 떨어뜨림. 어긋난 만큼 잘려 나감 */
PG.register({
  id: 'stack', name: '블록 쌓기', cat: 'sense', kind: 'turn', luck: 20, same: true, better: 'high',
  unit: '쌓은 층수',
  rules: ['좌우로 움직이는 블록을 탭(또는 스페이스바)해서 아래 블록 위에 떨어뜨려요.', '<b>어긋난 만큼 잘려 나가고</b> 블록이 좁아져요. 다 잘리면 끝.', '거의 딱 맞추면 잘리지 않아요. 층이 올라갈수록 빨라져요.'],
  luckNote: '블록이 나오는 방향과 속도 (같은 판은 모두 같음)',
  fmt: (v) => (v === null || v === undefined ? '-' : v + '층'),
  play(ctx) {
    const { stage, rng, sound } = ctx;
    return new Promise((resolve) => {
      stage.innerHTML = `<div class="hud"><span>층 <b id="fl">0</b></span><span>탭 / 스페이스</span></div><canvas id="cv" style="touch-action:none"></canvas>`;
      const cv = stage.querySelector('#cv'), g = cv.getContext('2d'), fl = stage.querySelector('#fl');
      const W = 400, H = 640, BH = 26, BASEW = 220;
      const fit = () => {
        const s = Math.min(stage.clientWidth / W, (stage.clientHeight - 40) / H);
        cv.width = W * devicePixelRatio; cv.height = H * devicePixelRatio;
        cv.style.width = W * s + 'px'; cv.style.height = H * s + 'px';
      };
      fit();
      const blocks = [{ x: (W - BASEW) / 2, w: BASEW }];
      // 층마다 방향·속도 (씨앗값)
      const dirs = [...Array(80)].map(() => (rng() < 0.5 ? -1 : 1));
      const jit = [...Array(80)].map(() => 0.9 + rng() * 0.25);
      let cur = null, floors = 0, over = false, cam = 0, last = performance.now(), chips = [];
      const spawn = () => {
        const top = blocks[blocks.length - 1], d = dirs[floors % 80];
        cur = { x: d > 0 ? -top.w : W, w: top.w, v: d * (150 + floors * 9) * jit[floors % 80] };
      };
      spawn();
      const drop = () => {
        if (over || !cur) return;
        const top = blocks[blocks.length - 1];
        let x = cur.x, w = cur.w;
        if (Math.abs(x - top.x) < 4) x = top.x; // 거의 맞으면 딱 맞춤
        const l = Math.max(x, top.x), r = Math.min(x + w, top.x + top.w);
        if (r - l <= 0) {
          over = true; chips.push({ x, w, y: blocks.length, vy: 0 }); cur = null; sound.bad();
          setTimeout(() => { off(); resolve(floors); }, 1100);
          return;
        }
        if (x !== l || w !== r - l) chips.push({ x: x < top.x ? x : r, w: w - (r - l), y: blocks.length, vy: 0 });
        blocks.push({ x: l, w: r - l });
        floors++; fl.textContent = floors;
        x === top.x ? sound.good() : sound.tap();
        if (floors >= 60) { over = true; cur = null; sound.fanfare(); setTimeout(() => { off(); resolve(floors); }, 900); return; }
        spawn();
      };
      const off = PG.listenTap(stage, drop);
      const color = (i) => `hsl(${(i * 23) % 360},70%,62%)`;
      const loop = (now) => {
        if (PG.gone(stage)) { off(); return; }
        const dt = Math.min(0.05, (now - last) / 1000); last = now;
        if (cur) {
          cur.x += cur.v * dt;
          if (cur.x < -cur.w * 0.2 && cur.v < 0) cur.v = -cur.v;
          if (cur.x + cur.w > W + cur.w * 0.2 && cur.v > 0) cur.v = -cur.v;
        }
        const target = Math.max(0, blocks.length - 14) * BH;
        cam += (target - cam) * Math.min(1, dt * 6);
        g.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
        g.clearRect(0, 0, W, H);
        const yOf = (i) => H - 30 - (i + 1) * BH + cam;
        blocks.forEach((b, i) => { g.fillStyle = color(i); g.fillRect(b.x, yOf(i), b.w, BH - 2); });
        if (cur) { g.fillStyle = color(blocks.length); g.fillRect(cur.x, yOf(blocks.length), cur.w, BH - 2); }
        chips.forEach((c) => { c.vy += 900 * dt; c.dy = (c.dy || 0) + c.vy * dt; g.globalAlpha = .6; g.fillStyle = color(c.y); g.fillRect(c.x, yOf(c.y) + c.dy, c.w, BH - 2); g.globalAlpha = 1; });
        chips = chips.filter((c) => c.dy < H);
        if (!over || chips.length) requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    });
  },
});
