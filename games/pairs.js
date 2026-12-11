/* 짝 맞추기 — 카드 12장(6쌍). 기록 = 걸린 시간 + 틀린 시도 × 2초 */
PG.register({
  id: 'pairs', name: '짝 맞추기', cat: 'memory', kind: 'turn', luck: 30, same: false, better: 'low',
  unit: '기록',
  rules: ['뒤집힌 카드 12장 중 <b>같은 그림 두 장</b>을 찾아요.', '두 장씩 뒤집고, 다르면 다시 덮여요.', '기록 = 걸린 시간 + <b>틀린 시도 × 2초</b>. 작을수록 1위.'],
  luckNote: '카드 배치와 처음 뒤집을 때 운 (사람마다 다름)',
  fmt: (v) => (v === null || v === undefined ? '-' : v.toFixed(1) + '초'),
  play(ctx) {
    const { stage, rng, sound } = ctx;
    const SYM = [['●', '#ff6b6b'], ['■', '#5c9dff'], ['▲', '#5ad17a'], ['★', '#ffc94d'], ['♥', '#ff8ad8'], ['◆', '#b78cff']];
    const cards = rng.shuffle([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
    return new Promise((resolve) => {
      stage.innerHTML = `<div class="hud"><span>찾은 짝 <b id="fd">0</b>/6 · 틀린 시도 <b id="ms">0</b></span><span><b id="tm">0.0</b>초</span></div>
        <div id="g" style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;width:min(94vw,560px,80vh);margin-top:30px"></div>`;
      const g = stage.querySelector('#g'), tm = stage.querySelector('#tm');
      let open = [], found = 0, miss = 0, lock = false, over = false;
      const t0 = performance.now();
      const els = cards.map((k, i) => {
        const b = document.createElement('button');
        b.className = 'btn'; b.style.cssText = 'aspect-ratio:3/4;height:auto;font-size:min(11vw,8vh,60px);border-radius:14px;padding:0;background:#2e3768;color:#ECECE8';
        b.textContent = '?';
        b.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          if (lock || over || open.includes(i) || b.dataset.done) return;
          b.textContent = SYM[k][0]; b.style.color = SYM[k][1]; b.style.background = 'var(--bg2)';
          sound.tick(); open.push(i);
          if (open.length === 2) {
            const [a, c] = open;
            if (cards[a] === cards[c]) {
              els[a].dataset.done = els[c].dataset.done = '1';
              els[a].style.opacity = els[c].style.opacity = .55;
              open = []; found++; sound.good();
              stage.querySelector('#fd').textContent = found;
              if (found === 6) {
                over = true;
                const v = Math.round(((performance.now() - t0) / 1000 + miss * 2) * 10) / 10;
                tm.textContent = v.toFixed(1);
                setTimeout(() => resolve(v), 700);
              }
            } else {
              miss++; lock = true; stage.querySelector('#ms').textContent = miss;
              setTimeout(() => {
                [a, c].forEach((j) => { els[j].textContent = '?'; els[j].style.color = '#ECECE8'; els[j].style.background = '#2e3768'; });
                open = []; lock = false;
              }, 650);
            }
          }
        });
        g.appendChild(b);
        return b;
      });
      const loop = () => {
        if (over || PG.gone(stage)) return;
        tm.textContent = ((performance.now() - t0) / 1000 + miss * 2).toFixed(1);
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    });
  },
});
