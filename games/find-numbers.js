/* 숫자 찾기 1→25 — 같은 판은 모두 같은 배치. 틀리게 누르면 +1초 */
PG.register({
  id: 'find25', name: '숫자 찾기 1→25', cat: 'memory', kind: 'turn', luck: 10, same: true, better: 'low',
  unit: '걸린 시간',
  rules: ['5×5 칸에 흩어진 숫자를 <b>1부터 25까지</b> 순서대로 탭.', '틀린 숫자를 누르면 <b>+1초</b>.', '같은 판은 모두 같은 배치예요.'],
  luckNote: '숫자 배치 (같은 판은 모두 같아서 거의 없음)',
  fmt: (v) => (v === null || v === undefined ? '-' : v.toFixed(2) + '초'),
  play(ctx) {
    const { stage, rng, sound } = ctx;
    const nums = rng.shuffle([...Array(25)].map((_, i) => i + 1));
    return new Promise((resolve) => {
      stage.innerHTML = `<div class="hud"><span>다음 숫자 <b id="nx">1</b></span><span><b id="tm">0.00</b>초 <span id="pen"></span></span></div>
        <div id="g" style="display:grid;grid-template-columns:repeat(5,1fr);gap:8px;width:min(94vw,66vh,600px);aspect-ratio:1/1;margin-top:28px"></div>`;
      const g = stage.querySelector('#g'), tm = stage.querySelector('#tm'), nxEl = stage.querySelector('#nx'), pen = stage.querySelector('#pen');
      let next = 1, penalty = 0, over = false;
      const t0 = performance.now();
      nums.forEach((n) => {
        const b = document.createElement('button');
        b.className = 'btn'; b.textContent = n;
        b.style.cssText = `height:auto;font-size:min(7vw,5.5vh,40px);border-radius:14px;padding:0;color:hsl(${(n * 47) % 360},80%,78%)`;
        b.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          if (over || b.disabled) return;
          if (n === next) {
            b.disabled = true; b.style.visibility = 'hidden'; sound.tap(); next++;
            nxEl.textContent = next <= 25 ? next : '끝';
            if (next > 25) {
              over = true;
              const v = Math.round(((performance.now() - t0) / 1000 + penalty) * 100) / 100;
              tm.textContent = v.toFixed(2); sound.good();
              setTimeout(() => resolve(v), 700);
            }
          } else {
            penalty += 1; pen.textContent = `(벌칙 +${penalty})`; sound.bad();
            b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake');
          }
        });
        g.appendChild(b);
      });
      const loop = () => {
        if (over || PG.gone(stage)) return;
        tm.textContent = ((performance.now() - t0) / 1000 + penalty).toFixed(2);
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    });
  },
});
