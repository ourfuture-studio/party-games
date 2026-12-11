/* 몇 명일까? — 코드로 그린 사람 무리가 5초 보였다 사라짐. 3문제, 정답과 차이의 합이 작은 순 */
PG.register({
  id: 'crowd', name: '몇 명일까?', cat: 'guess', kind: 'group', luck: 40, same: true, better: 'low',
  unit: '차이의 합',
  rules: ['사람 그림이 <b>5초</b> 동안 보였다 사라져요. 몇 명이었는지 맞혀요.', '동시에 외치거나(진행자 입력), 돌려 가며 몰래 입력해요.', '3문제, <b>정답과 차이의 합</b>이 작을수록 1위.'],
  netRules: ['사람 그림이 메인 화면에 <b>5초</b> 동안 보였다 사라져요. 몇 명이었는지 맞혀요.', '📱 각자 <b>휴대폰 키패드</b>로 몰래 적어 보내요.', '3문제, <b>정답과 차이의 합</b>이 작을수록 1위.'],
  luckNote: '사람 수와 흩어진 모양',
  fmt: (v) => (v === null || v === undefined ? '-' : v + '명 차이'),
  async play(ctx) {
    const { stage, rng, sound, ui, players } = ctx;
    const esc = PG.esc;
    const mode = await ui.pickInputMode(stage, '👥 몇 명일까?');
    const ranges = [[9, 22], [18, 38], [30, 65]];
    const total = {}, answers = [];
    players.forEach((p) => { total[p.id] = 0; });
    const COLS = ['#ff6b6b', '#ffc94d', '#5ad17a', '#4fd1c5', '#5c9dff', '#b78cff', '#ff8ad8', '#ff9f43', '#e6e6e6', '#8d6e63'];
    const makeScene = (N) => {
      const ppl = [];
      for (let i = 0; i < N; i++) {
        const y = rng();
        ppl.push({ x: 0.04 + rng() * 0.92, y, c: COLS[Math.floor(rng() * COLS.length)], s: 0.55 + y * 0.75, hair: rng() < 0.5 });
      }
      return ppl.sort((a, b) => a.y - b.y);
    };
    const draw = (cv, ppl) => {
      const w = cv.clientWidth, h = cv.clientHeight;
      cv.width = w * devicePixelRatio; cv.height = h * devicePixelRatio;
      const g = cv.getContext('2d');
      g.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
      g.fillStyle = '#243058'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#2d3a6b'; g.fillRect(0, h * 0.18, w, h);
      const unit = Math.min(w, h * 1.6) / 22;
      for (const p of ppl) {
        const cx = p.x * w, base = h * 0.22 + p.y * h * 0.74, s = unit * p.s;
        g.fillStyle = p.c;
        g.beginPath(); g.ellipse(cx, base - s * 0.9, s * 0.75, s * 1.0, 0, Math.PI, 0); g.lineTo(cx + s * 0.75, base); g.lineTo(cx - s * 0.75, base); g.fill();
        g.fillStyle = '#f2c9a0'; g.beginPath(); g.arc(cx, base - s * 2.25, s * 0.55, 0, Math.PI * 2); g.fill();
        if (p.hair) { g.fillStyle = '#2b1d14'; g.beginPath(); g.arc(cx, base - s * 2.35, s * 0.56, Math.PI, 0); g.fill(); }
      }
    };
    for (let q = 0; q < 3; q++) {
      const N = rng.int(ranges[q][0], ranges[q][1]);
      const ppl = makeScene(N);
      await ui.wait(stage, `<div class="sub" style="font-size:18px">${q + 1}번 문제 / 3</div><h2>사람 그림이 5초 보여요. 잘 보세요!</h2>`, '보여 주기 👀');
      if (PG.gone(stage)) return null;
      stage.innerHTML = `<div class="hud"><span>${q + 1}번 문제</span><span><b id="tm">5.0</b>초</span></div><canvas id="cv" style="width:min(96vw,1000px);height:min(70vh,620px);border-radius:16px;margin-top:26px"></canvas>
        <div style="width:min(96vw,1000px);height:8px;background:var(--bg2);border-radius:9px;margin-top:10px;overflow:hidden"><div id="bar" style="height:100%;background:var(--acc);width:100%"></div></div>`;
      draw(stage.querySelector('#cv'), ppl);
      const t0 = performance.now();
      await new Promise((resolve) => {
        const loop = () => {
          if (PG.gone(stage)) return;
          const t = (performance.now() - t0) / 1000;
          stage.querySelector('#tm').textContent = Math.max(0, 5 - t).toFixed(1);
          stage.querySelector('#bar').style.width = Math.max(0, 100 - t * 20) + '%';
          if (t >= 5) return resolve();
          requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
      });
      if (PG.gone(stage)) return null;
      sound.tick();
      const guesses = await ui.collectNumbers(stage, players, `${q + 1}번 문제: 몇 명이었나요?`, mode, 999);
      if (PG.gone(stage)) return null;
      players.forEach((p) => { total[p.id] = total[p.id] === null || guesses[p.id] === null ? null : total[p.id] + Math.abs(guesses[p.id] - N); });
      answers.push(N);
      sound.good();
      stage.innerHTML = '';
      const shown = ui.wait(stage, `<div class="sub" style="font-size:18px">${q + 1}번 정답</div><div class="huge" style="color:var(--acc)">${N}명</div>
        <canvas id="cv2" style="width:min(80vw,640px);height:min(34vh,300px);border-radius:14px;margin:8px 0"></canvas>
        <div class="row c">${players.map((p) => `<span class="chip">${PG.nameTag(p)} ${guesses[p.id] === null ? '-' : guesses[p.id]} <b>${guesses[p.id] === null ? '' : '(' + (guesses[p.id] - N >= 0 ? '+' : '') + (guesses[p.id] - N) + ')'}</b></span>`).join('')}</div>`, q < 2 ? '다음 문제' : '판 결과 보기');
      draw(stage.querySelector('#cv2'), ppl); // 정답 화면에 같은 그림 다시
      await shown;
    }
    return { raws: total, detail: '정답: ' + answers.map((a) => a + '명').join(', ') + ' · 기록은 세 문제 차이의 합' };
  },
});
