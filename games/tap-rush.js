/* 5초 연타 — 5초 동안 최대한 많이. 중간 1초 '황금 구간'은 2배 */
PG.register({
  id: 'tap', name: '5초 연타', cat: 'sense', kind: 'turn', luck: 15, same: false, better: 'high',
  unit: '점수',
  rules: ['5초 동안 화면을 <b>최대한 많이</b> 탭 (스페이스바도 돼요).', '중간에 1초짜리 <b style="color:#ffc94d">황금 구간</b>이 오면 그때 탭은 2배!', '두 손가락 번갈아 치기 추천.'],
  luckNote: '황금 구간이 오는 때 (지칠 때 오면 손해)',
  fmt: (v) => (v === null || v === undefined ? '-' : v + '점'),
  play(ctx) {
    const { stage, rng, sound } = ctx;
    const DUR = 5000, gs = 1000 + rng() * 2500, ge = gs + 1000;
    return new Promise((resolve) => {
      stage.innerHTML = `<div class="hud"><span>남은 시간 <b id="tm">5.0</b></span><span id="gl"></span></div>
        <div class="center"><div class="huge" id="n">0</div><div class="sub" style="font-size:18px">탭! 탭! 탭!</div></div>`;
      const n = stage.querySelector('#n'), tm = stage.querySelector('#tm'), gl = stage.querySelector('#gl');
      let score = 0, over = false;
      const t0 = performance.now();
      const off = PG.listenTap(stage, () => {
        if (over) return;
        const t = performance.now() - t0;
        const gold = t >= gs && t < ge;
        score += gold ? 2 : 1;
        n.textContent = score;
        if (score % 5 === 0) sound.tick();
      });
      const loop = () => {
        if (PG.gone(stage)) { off(); return; }
        const t = performance.now() - t0;
        tm.textContent = Math.max(0, (DUR - t) / 1000).toFixed(1);
        const gold = t >= gs && t < ge;
        stage.style.background = gold ? 'radial-gradient(circle,#5a4510,var(--bg) 70%)' : '';
        gl.innerHTML = gold ? '<b style="color:#ffc94d">✨ 황금 구간 2배!</b>' : '';
        if (t >= DUR) {
          over = true; off(); stage.style.background = ''; sound.good();
          setTimeout(() => resolve(score), 600);
          return;
        }
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    });
  },
});
