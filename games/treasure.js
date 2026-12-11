/* 보물 상자 — 12개 중 3개 꽝. 열 때마다 10~50점, 꽝이면 0점. 언제 멈출지가 관건 */
PG.register({
  id: 'treasure', name: '보물 상자', cat: 'bold', kind: 'turn', luck: 70, same: false, better: 'high', noCountdown: true,
  unit: '확정한 점수',
  rules: ['상자 12개 중 <b>3개는 꽝</b>이에요.', '상자를 열 때마다 10~50점이 쌓여요. 꽝을 열면 이번 판 <b>0점</b>.', '언제든 <b>“여기까지”</b>를 누르면 점수가 확정돼요.'],
  luckNote: '꽝 위치와 상자마다 점수 (사람마다 다름)',
  fmt: (v) => (v === null || v === undefined ? '-' : v + '점'),
  play(ctx) {
    const { stage, rng, sound } = ctx;
    const bombs = new Set(rng.shuffle([...Array(12).keys()]).slice(0, 3));
    const vals = [...Array(12)].map(() => rng.int(1, 5) * 10);
    return new Promise((resolve) => {
      stage.innerHTML = `<div class="hud"><span>${PG.esc(ctx.player.name)}</span><span>남은 꽝 <b>3</b> / 남은 상자 <b id="left">12</b></span></div>
        <div class="center" style="margin-top:34px"><div class="sub">지금 점수</div><div class="huge" id="pot" style="font-size:clamp(48px,10vw,96px)">0</div></div>
        <div id="g" style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;width:min(94vw,560px);margin:10px 0 18px"></div>
        <button class="btn primary big" id="stop">💰 여기까지 (0점 확정)</button>`;
      const g = stage.querySelector('#g'), pot = stage.querySelector('#pot'), stopB = stage.querySelector('#stop'), left = stage.querySelector('#left');
      let sum = 0, opened = 0, over = false;
      const boxes = [];
      for (let i = 0; i < 12; i++) {
        const b = document.createElement('button');
        b.className = 'btn'; b.style.cssText = 'height:min(15vh,96px);font-size:min(9vw,44px);border-radius:16px';
        b.textContent = '🎁';
        b.onclick = () => open(i);
        g.appendChild(b); boxes.push(b);
      }
      const finish = (v, msg) => {
        over = true;
        boxes.forEach((b, i) => { b.disabled = true; if (b.textContent === '🎁') { b.textContent = bombs.has(i) ? '💥' : vals[i]; b.style.opacity = .45; } });
        stopB.disabled = true;
        pot.textContent = v; pot.insertAdjacentHTML('afterend', `<div class="sub" style="font-size:18px">${msg}</div>`);
        setTimeout(() => resolve(v), 1600);
      };
      const open = (i) => {
        if (over || boxes[i].disabled) return;
        boxes[i].disabled = true;
        if (bombs.has(i)) {
          boxes[i].textContent = '💥'; boxes[i].style.background = '#5a1f2a'; boxes[i].style.color = '#fff'; boxes[i].style.opacity = 1;
          sound.boom(); stage.classList.add('shake');
          return finish(0, `꽝! 쌓은 ${sum}점이 사라졌어요`);
        }
        sum += vals[i]; opened++;
        boxes[i].textContent = '+' + vals[i]; boxes[i].style.background = '#1f4a33'; boxes[i].style.color = '#fff'; boxes[i].style.opacity = 1;
        pot.textContent = sum; sound.good();
        left.textContent = 12 - opened;
        stopB.textContent = `💰 여기까지 (${sum}점 확정)`;
        if (opened === 9) finish(sum, '꽝 빼고 다 열었어요! 대단해요');
      };
      stopB.onclick = () => { if (!over) { sound.fanfare(); finish(sum, '확정!'); } };
    });
  },
});
