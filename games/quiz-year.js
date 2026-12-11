/* 몇 년도? — 영화 개봉·노래 발매·첫 방송·유행한 해 맞히기. 5문제, 차이의 합이 작은 순 */
PG.register({
  id: 'year', name: '몇 년도?', cat: 'guess', kind: 'group', luck: 40, same: true, better: 'low',
  unit: '차이의 합',
  rules: ['영화가 개봉한 해, 노래가 나온 해, 드라마가 처음 방송된 해, 유행어가 퍼진 해를 맞혀요.', '동시에 외치거나(진행자 입력), 돌려 가며 몰래 입력해요.', '5문제, <b>정답과 차이(년)의 합</b>이 작을수록 1위.'],
  netRules: ['영화가 개봉한 해, 노래가 나온 해, 드라마가 처음 방송된 해, 유행어가 퍼진 해를 맞혀요.', '📱 각자 <b>휴대폰 키패드</b>로 연도를 적어 보내요.', '5문제, <b>정답과 차이(년)의 합</b>이 작을수록 1위.'],
  luckNote: '어떤 문제가 나오는지',
  fmt: (v) => (v === null || v === undefined ? '-' : v + '년 차이'),
  async play(ctx) {
    const { stage, rng, sound, ui, players } = ctx;
    const quiz = PG.quiz, esc = PG.esc; // 힌트에 연도가 들어 있으면(예: ‘2025 흥행작’) 문제 화면에서는 숨김
    const f = await quiz.filterUI(stage, '📅 몇 년도?', true, 5);
    const qs = rng.shuffle(quiz.pool(f, true)).slice(0, 5);
    const mode = await ui.pickInputMode(stage, '📅 몇 년도?');
    const total = {}, lines = [];
    players.forEach((p) => { total[p.id] = 0; });
    for (let i = 0; i < qs.length; i++) {
      const q = qs[i];
      const ask = `${i + 1}번: ‘${esc(q.title)}’ ${quiz.ASK[q.cat]}`;
      await ui.wait(stage, `<div class="sub" style="font-size:18px">${i + 1} / ${qs.length} · ${quiz.CAT[q.cat]}</div>
        <div style="font-size:clamp(30px,6.5vw,66px);font-weight:800;margin:12px 0;word-break:keep-all">‘${esc(q.title)}’</div>
        <div class="sub" style="font-size:20px">${esc(/\d{4}/.test(q.by || '') ? '' : (q.by || ''))}</div>
        <div style="font-size:28px;margin-top:14px;color:var(--acc)">${quiz.ASK[q.cat]}</div>`, mode === 'net' ? '📱 휴대폰으로 답하기' : mode === 'host' ? '하나 둘 셋! 외치고 입력하기' : '돌려 가며 입력하기');
      if (PG.gone(stage)) return null;
      const g = await ui.collectNumbers(stage, players, ask, mode, 2100);
      if (PG.gone(stage)) return null;
      players.forEach((p) => { total[p.id] = total[p.id] === null || g[p.id] === null ? null : total[p.id] + Math.abs(g[p.id] - q.year); });
      lines.push(`${q.title} ${q.year}`);
      sound.good();
      await ui.wait(stage, `<div class="sub" style="font-size:18px">${esc(q.title)}</div><div class="huge" style="color:var(--acc)">${q.year}년</div>
        <div class="row c">${players.map((p) => `<span class="chip">${PG.nameTag(p)} ${g[p.id] === null ? '-' : g[p.id]} <b>${g[p.id] === null ? '' : (g[p.id] === q.year ? '딱!' : Math.abs(g[p.id] - q.year) + '년 차이')}</b></span>`).join('')}</div>`, i < qs.length - 1 ? '다음 문제' : '판 결과 보기');
    }
    return { raws: total, detail: '정답: ' + lines.map(esc).join(' · ') };
  },
});
