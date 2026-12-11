/* 딱 10초 — 숫자가 가려진 뒤 마음속으로 세어 10초에 멈추기 */
PG.register({
  id: 'ten', name: '딱 10초', cat: 'speed', kind: 'turn', luck: 20, same: true, better: 'low',
  unit: '10초와의 차이',
  rules: ['시계가 0부터 올라가요. 2~4초 뒤에 숫자가 가려져요.', '마음속으로 세다가 <b>딱 10초</b>라고 생각할 때 화면을 탭(또는 스페이스바).', '10초와 가장 가까운 사람이 1위.'],
  luckNote: '숫자가 가려지는 때가 판마다 달라요 (같은 판은 모두 같음)',
  fmt: (v) => (v === null || v === undefined ? '-' : (v / 1000).toFixed(2) + '초 차이'),
  play(ctx) {
    const { stage, rng, sound } = ctx;
    const hideAt = 2 + rng() * 2;
    return new Promise((resolve) => {
      stage.innerHTML = `<div class="hud"><span>딱 10초에 멈추세요</span><span>탭 / 스페이스</span></div>
        <div class="huge" id="t">0.00</div><div class="sub" id="m" style="font-size:18px;margin-top:8px">&nbsp;</div>`;
      const t = stage.querySelector('#t'), m = stage.querySelector('#m');
      const t0 = performance.now();
      let done = false;
      const stop = () => {
        if (done) return; done = true; off();
        const el = (performance.now() - t0) / 1000;
        const diff = Math.round(Math.abs(el - 10) * 1000);
        t.textContent = el.toFixed(2); t.style.color = diff < 300 ? 'var(--good)' : diff < 1000 ? 'var(--acc)' : 'var(--bad)';
        m.textContent = diff < 100 ? '거의 완벽!' : (el < 10 ? '조금 빨랐어요' : '조금 늦었어요');
        diff < 300 ? sound.good() : sound.tap();
        setTimeout(() => resolve(diff), 1300);
      };
      const off = PG.listenTap(stage, stop);
      const loop = () => {
        if (done) return;
        if (PG.gone(stage)) { off(); return; }
        const el = (performance.now() - t0) / 1000;
        if (el >= 20) return stop();
        if (el < hideAt) t.textContent = el.toFixed(2);
        else if (t.textContent !== '?.??') { t.textContent = '?.??'; m.textContent = '이제 마음속으로…'; }
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    });
  },
});
