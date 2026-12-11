/* 두더지 두드리기 — 20초, 구멍 9개. 금색 +3, 폭탄 −3, 점점 빨라짐 */
PG.register({
  id: 'mole', name: '두더지 두드리기', cat: 'speed', kind: 'turn', luck: 25, same: false, better: 'high',
  unit: '점수',
  rules: ['20초 동안 구멍에서 튀어나오는 두더지를 탭하면 +1.', '<b style="color:#ffc94d">금색 두더지 +3</b>, <b style="color:#ff6b6b">폭탄 −3</b> — 폭탄은 피하세요!', '시간이 갈수록 빨라져요.'],
  luckNote: '어디서 무엇이 튀어나올지 (사람마다 다름)',
  fmt: (v) => (v === null || v === undefined ? '-' : v + '점'),
  play(ctx) {
    const { stage, rng, sound } = ctx;
    const DUR = 20000;
    return new Promise((resolve) => {
      stage.innerHTML = `<div class="hud"><span>점수 <b id="sc">0</b></span><span>남은 시간 <b id="tm">20.0</b></span></div>
        <div id="grid" style="display:grid;grid-template-columns:repeat(3,1fr);gap:min(3vw,22px);width:min(92vw,62vh,560px);aspect-ratio:1/1;margin-top:30px"></div>
        <style>
          .hole{position:relative;border-radius:50%;background:radial-gradient(ellipse at 50% 70%,#0a0d1a 0 55%,#2a2f4f 56% 100%);overflow:hidden;touch-action:none}
          .mole{position:absolute;left:14%;right:14%;bottom:-80%;height:78%;border-radius:50% 50% 40% 40%;transition:bottom .12s ease-out;display:flex;align-items:center;justify-content:center;font-size:min(7vw,5vh,44px)}
          .mole.up{bottom:8%}
          .mole.n{background:#a0703c}.mole.g{background:#ffc94d;box-shadow:0 0 18px #ffc94d}.mole.b{background:#20232e;border:3px solid #ff6b6b}
          .mole .f{position:relative;width:60%;height:40%}
          .mole .f::before,.mole .f::after{content:'';position:absolute;top:0;width:18%;aspect-ratio:1;border-radius:50%;background:#1b1b1b}
          .mole .f::before{left:12%}.mole .f::after{right:12%}
          .mole .f i{position:absolute;left:38%;top:45%;width:24%;height:30%;border-radius:50%;background:#ff9fb0}
          .mole.hit{filter:brightness(1.6);transform:scale(.9)}
        </style>`;
      const grid = stage.querySelector('#grid'), sc = stage.querySelector('#sc'), tm = stage.querySelector('#tm');
      const holes = [];
      for (let i = 0; i < 9; i++) {
        const h = document.createElement('div'); h.className = 'hole';
        const m = document.createElement('div'); m.className = 'mole';
        h.appendChild(m); grid.appendChild(h);
        holes.push({ h, m, kind: null, until: 0 });
        h.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          const o = holes[i];
          if (!o.kind || done) return;
          const k = o.kind; o.kind = null;
          m.classList.add('hit');
          setTimeout(() => { m.classList.remove('up', 'hit'); }, 90);
          if (k === 'n') { score += 1; sound.tap(); } else if (k === 'g') { score += 3; sound.good(); } else { score -= 3; sound.bad(); grid.classList.remove('shake'); void grid.offsetWidth; grid.classList.add('shake'); }
          sc.textContent = score;
        });
      }
      let score = 0, done = false, nextSpawn = 400;
      const t0 = performance.now();
      const loop = () => {
        if (done) return;
        if (PG.gone(stage)) return;
        const t = performance.now() - t0;
        tm.textContent = Math.max(0, (DUR - t) / 1000).toFixed(1);
        const p = Math.min(1, t / DUR);
        for (const o of holes) if (o.kind && t > o.until) { o.kind = null; o.m.classList.remove('up'); }
        if (t > nextSpawn) {
          const free = holes.filter((o) => !o.kind);
          if (free.length) {
            const o = free[Math.floor(rng() * free.length)];
            const r = rng();
            o.kind = r < 0.12 ? 'g' : r < 0.27 ? 'b' : 'n';
            o.until = t + (1100 - 500 * p) * (o.kind === 'b' ? 1.2 : 1);
            o.m.className = 'mole ' + o.kind;
            o.m.innerHTML = o.kind === 'b' ? '💣' : '<div class="f"><i></i></div>';
            requestAnimationFrame(() => o.m.classList.add('up'));
          }
          nextSpawn = t + (850 - 430 * p) * (0.7 + rng() * 0.6);
        }
        if (t >= DUR) {
          done = true;
          holes.forEach((o) => o.m.classList.remove('up'));
          sound.good();
          setTimeout(() => resolve(score), 700);
          return;
        }
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    });
  },
});
