/* 높을까 낮을까 — 1~13 숫자 카드. 맞힐 때마다 점수 2배, 틀리면 0, 언제든 확정 */
PG.register({
  id: 'highlow', name: '높을까 낮을까', cat: 'bold', kind: 'turn', luck: 60, same: false, better: 'high', noCountdown: true,
  unit: '확정한 점수',
  rules: ['1~13 숫자 카드가 나와요 (같은 숫자 카드는 4장씩).', '다음 카드가 <b>높을지 낮을지</b> 맞히면 10 → 20 → 40 → 80… 점수가 커져요.', '틀리면 <b>0점</b>. 같은 숫자가 나오면 통과. 언제든 “여기까지”로 확정.'],
  luckNote: '카드 순서 (어느 쪽이 유리한지 판단하는 건 실력)',
  fmt: (v) => (v === null || v === undefined ? '-' : v + '점'),
  play(ctx) {
    const { stage, rng, sound } = ctx;
    const deck = rng.shuffle([].concat(...[1, 2, 3, 4].map(() => [...Array(13)].map((_, i) => i + 1))));
    let idx = 0, pot = 0, streak = 0, over = false;
    return new Promise((resolve) => {
      stage.innerHTML = `<div class="hud"><span>${PG.esc(ctx.player.name)}</span><span>연속 <b id="st">0</b>번</span></div>
        <div class="row c" style="align-items:center;gap:22px">
          <div id="prev" style="width:min(18vw,110px);aspect-ratio:2/3;border-radius:14px;background:var(--bg2);border:1px solid var(--line);display:flex;align-items:center;justify-content:center;font-size:min(8vw,48px);color:var(--sub)"></div>
          <div id="card" style="width:min(36vw,210px);aspect-ratio:2/3;border-radius:20px;background:#f5f1e8;color:#1d2340;display:flex;align-items:center;justify-content:center;font-size:min(20vw,120px);font-weight:800;box-shadow:0 10px 30px #0008"></div>
        </div>
        <div class="center" style="margin:16px 0"><span class="sub">지금 점수 </span><b id="pot" style="font-size:34px;color:var(--acc)">0</b> <span class="sub" id="nx">· 다음에 맞히면 10점</span></div>
        <div class="row c"><button class="btn big" id="hi" style="background:#1f4a33;color:#fff">▲ 높다</button><button class="btn big" id="lo" style="background:#4a1f2a;color:#fff">▼ 낮다</button></div>
        <div class="row c" style="margin-top:12px"><button class="btn primary big" id="stop">💰 여기까지</button></div>
        <div class="sub" id="msg" style="margin-top:10px;font-size:18px;min-height:26px"></div>`;
      const $ = (s) => stage.querySelector(s);
      const card = $('#card'), prev = $('#prev');
      card.textContent = deck[0];
      const nextVal = () => (pot === 0 ? 10 : pot * 2);
      const show = () => { $('#pot').textContent = pot; $('#st').textContent = streak; $('#nx').textContent = `· 다음에 맞히면 ${nextVal()}점`; };
      const end = (v, msg) => {
        over = true; ['#hi', '#lo', '#stop'].forEach((s) => { $(s).disabled = true; });
        $('#msg').innerHTML = msg; $('#pot').textContent = v;
        setTimeout(() => resolve(v), 1600);
      };
      const guess = (up) => {
        if (over) return;
        const cur = deck[idx], nx = deck[++idx];
        prev.textContent = cur; card.textContent = nx; card.classList.remove('pop'); void card.offsetWidth; card.classList.add('pop');
        if (nx === cur) { $('#msg').textContent = '같은 숫자! 통과'; sound.tick(); return; }
        if ((nx > cur) === up) {
          pot = nextVal(); streak++; sound.good(); $('#msg').textContent = '맞았어요!'; show();
          if (streak >= 10 || idx >= deck.length - 1) { sound.fanfare(); end(pot, '최대까지 갔어요! 자동 확정'); }
        } else { sound.bad(); stage.classList.add('shake'); end(0, `틀렸어요… ${pot}점이 사라졌어요`); }
      };
      $('#hi').onclick = () => guess(true);
      $('#lo').onclick = () => guess(false);
      $('#stop').onclick = () => { if (!over) { sound.fanfare(); end(pot, '확정!'); } };
      show();
    });
  },
});
