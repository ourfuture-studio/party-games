/* 퀴즈 공통(문제 묶음·고르기·문제 고치기) + 초성 퀴즈 */
(function () {
  const C = window.PartyCore, esc = PG.esc;
  const KEY = 'pg-quiz-custom-v1';
  const CAT = { movie: '영화', song: '노래', drama: '드라마·예능', meme: '쇼츠·밈·유행어' };
  const ERA = { '2000s': '2000년대', '2010s': '2010년대', '2020s': '2020년대' };
  const ASK = { movie: '개봉(공개)한 해는?', song: '발매된 해는?', drama: '처음 방송(공개)된 해는?', meme: '널리 유행한 해는?' };
  const load = () => { try { return Object.assign({ added: [], removed: [] }, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return { added: [], removed: [] }; } };
  const store = (c) => { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { /* 무시 */ } };

  const quiz = PG.quiz = { CAT, ERA, ASK };
  quiz.all = () => {
    const c = load();
    const rm = new Set(c.removed);
    return window.QUIZ_DATA.items.filter((q) => !rm.has(q.id)).concat(c.added);
  };
  quiz.pool = (f, needYear) => quiz.all().filter((q) => f.cats.has(q.cat)
    && (f.era === 'all' || (f.era === 'hot' ? q.hot : q.era === f.era))
    && (!needYear || typeof q.year === 'number'));

  /* 분야·시대 고르기 */
  quiz.filterUI = (stage, title, needYear, need) => new Promise((resolve) => {
    const f = { cats: new Set(Object.keys(CAT)), era: 'all' };
    const render = () => {
      const n = quiz.pool(f, needYear).length;
      stage.innerHTML = `<div class="page" style="max-width:640px;width:100%"><h2>${title}</h2>
        <div class="card"><h3>분야 (여러 개 고르기)</h3><div class="row" id="cats">${Object.keys(CAT).map((k) => `<button class="btn small ${f.cats.has(k) ? 'primary' : ''}" data-k="${k}">${CAT[k]}</button>`).join('')}</div>
        <h3 style="margin-top:16px">시대</h3><div class="seg" id="era">${[['all', '모두 섞기'], ['2000s', '2000년대'], ['2010s', '2010년대'], ['2020s', '2020년대'], ['hot', '최근(2025~2026) 화제']].map(([k, v]) => `<button data-e="${k}" class="${f.era === k ? 'on' : ''}">${v}</button>`).join('')}</div>
        <p class="sub" style="margin-top:12px">고른 문제 ${n}개 중 ${Math.min(n, need)}개가 나와요.${n < need ? ' <b style="color:var(--bad)">문제가 모자라요 — 분야나 시대를 넓혀 주세요.</b>' : ''}</p>
        <p class="sub">나이대가 섞인 모임이면 “모두 섞기”를 추천해요. 문제는 메뉴 → 퀴즈 문제 고치기에서 더할 수 있어요.</p></div>
        <div class="row" style="margin-top:14px"><button class="btn primary big" id="ok" ${n < Math.min(need, 3) ? 'disabled' : ''}>시작</button></div></div>`;
      stage.style.justifyContent = 'flex-start'; stage.style.overflow = 'auto';
      stage.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => { f.cats.has(b.dataset.k) ? f.cats.delete(b.dataset.k) : f.cats.add(b.dataset.k); render(); }; });
      stage.querySelectorAll('[data-e]').forEach((b) => { b.onclick = () => { f.era = b.dataset.e; render(); }; });
      stage.querySelector('#ok').onclick = () => { stage.style.justifyContent = ''; stage.style.overflow = ''; resolve(f); };
    };
    render();
  });

  /* 문제 고치기 (메뉴) */
  PG.openQuizEditor = () => {
    const ov = document.createElement('div');
    ov.className = 'overlay';
    document.body.appendChild(ov);
    let cat = 'all';
    const render = () => {
      const c = load();
      const list = quiz.all().filter((q) => cat === 'all' || q.cat === cat);
      ov.innerHTML = `<div class="modal" style="width:min(860px,96vw)"><div class="row" style="justify-content:space-between"><h3 style="margin:0">📝 퀴즈 문제 고치기 (${quiz.all().length}문제)</h3><button class="btn small" id="x">닫기</button></div>
        <p class="sub">제목·만든 사람·연도 같은 사실만 적어 주세요(가사는 넣지 않아요). 바꾼 내용은 이 기기에만 저장돼요. 기본 문제 확인일: ${window.QUIZ_DATA.checked}</p>
        <div class="card"><h3>문제 더하기</h3><div class="row">
          <select id="ac">${Object.keys(CAT).map((k) => `<option value="${k}">${CAT[k]}</option>`).join('')}</select>
          <select id="ae">${Object.keys(ERA).map((k) => `<option value="${k}" ${k === '2020s' ? 'selected' : ''}>${ERA[k]}</option>`).join('')}</select>
          <input id="at" placeholder="제목 (정답)" style="flex:2;min-width:160px">
          <input id="ab" placeholder="가수·감독·방송사 / 뜻 (힌트)" style="flex:2;min-width:160px">
          <input id="ay" type="number" placeholder="연도(모르면 비움)" style="width:150px">
          <label class="row sub"><input type="checkbox" id="ah"> 최근 화제</label>
          <button class="btn primary small" id="add">더하기</button></div></div>
        <div class="row" style="margin:12px 0"><div class="seg" id="fc">${[['all', '전체']].concat(Object.entries(CAT)).map(([k, v]) => `<button data-c="${k}" class="${cat === k ? 'on' : ''}">${v}</button>`).join('')}</div>
          <button class="btn small ghost" id="reset">기본 문제로 되돌리기</button></div>
        <div class="scroll-x"><table class="res"><tr><th>분야</th><th>시대</th><th>제목</th><th>힌트</th><th class="num">연도</th><th></th></tr>
          ${list.map((q) => `<tr><td class="sub">${CAT[q.cat]}</td><td class="sub">${ERA[q.era] || ''}${q.hot ? ' 🔥' : ''}</td><td><b>${esc(q.title)}</b></td><td class="sub" style="white-space:normal">${esc(q.by || '')}</td><td class="num">${q.year || '-'}</td><td><button class="btn small ghost" data-del="${q.id}">✕</button></td></tr>`).join('')}
        </table></div></div>`;
      ov.querySelector('#x').onclick = () => ov.remove();
      ov.querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => { cat = b.dataset.c; render(); }; });
      ov.querySelectorAll('[data-del]').forEach((b) => {
        b.onclick = () => {
          const id = b.dataset.del;
          if (id.startsWith('c')) c.added = c.added.filter((q) => q.id !== id); else c.removed.push(id);
          store(c); render();
        };
      });
      ov.querySelector('#add').onclick = () => {
        const title = ov.querySelector('#at').value.trim();
        if (!title) return PG.toast('제목을 적어 주세요');
        const y = ov.querySelector('#ay').value.trim();
        c.added.push({ id: 'c' + Date.now(), cat: ov.querySelector('#ac').value, era: ov.querySelector('#ae').value, title,
          by: ov.querySelector('#ab').value.trim(), year: y ? +y : null, hot: ov.querySelector('#ah').checked });
        store(c); PG.toast('더했어요'); render();
      };
      ov.querySelector('#reset').onclick = () => { if (confirm('더한 문제와 지운 문제를 모두 처음으로 되돌릴까요?')) { store({ added: [], removed: [] }); render(); } };
    };
    render();
  };

  // ══════════ 초성 퀴즈 ══════════
  PG.register({
    id: 'chosung', name: '초성 퀴즈', cat: 'guess', kind: 'group', luck: 25, same: true, better: 'high',
    unit: '맞힌 점수',
    rules: ['영화·노래·드라마·예능·쇼츠·밈·유행어 제목의 <b>초성</b>만 보여요 (영어 제목은 단어 첫 글자).', '10초마다 글자가 하나씩 풀리고 점수가 줄어요: <b>3점 → 2점 → 1점</b>. 20초부터 힌트.', '아는 사람이 먼저 외치면 진행자가 그 사람 이름을 눌러 정답/오답 처리. 틀리면 그 문제는 쉬어요. 10문제.'],
    netRules: ['영화·노래·드라마·예능·쇼츠·밈·유행어 제목의 <b>초성</b>만 보여요 (영어 제목은 단어 첫 글자).', '10초마다 글자가 하나씩 풀리고 점수가 줄어요: <b>3점 → 2점 → 1점</b>. 20초부터 힌트.', '알면 <b>휴대폰에 제목을 쳐서</b> 보내요. <b>먼저 맞힌 사람</b>이 점수를 가져가요. 띄어쓰기·기호는 안 봐요.', '틀려도 2초 뒤 다시 칠 수 있어요. 10문제.'],
    luckNote: '어떤 분야·시대 문제가 나오는지',
    fmt: (v) => (v === null || v === undefined ? '-' : v + '점'),
    async play(ctx) {
      const { stage, rng, sound, ui, players } = ctx;
      const f = await quiz.filterUI(stage, '🔤 초성 퀴즈', false, 10);
      const qs = rng.shuffle(quiz.pool(f, false)).slice(0, 10);
      const score = {};
      players.forEach((p) => { score[p.id] = 0; });
      for (let qi = 0; qi < qs.length; qi++) {
        const q = qs[qi];
        const parts = C.chosungParts(q.title);
        const hid = parts.map((p, i) => (p.hideable ? i : -1)).filter((i) => i >= 0);
        const revealOrder = rng.shuffle(hid);
        const winner = await new Promise((resolve) => {
          const locked = new Set();
          let paused = 0, pauseAt = 0, judging = false, over = false;
          const t0 = performance.now();
          const elapsed = () => ((judging ? pauseAt : performance.now()) - t0 - paused) / 1000;
          stage.innerHTML = `<div class="hud"><span>${qi + 1} / ${qs.length}</span><span><b id="tm"></b></span></div>
            <div class="center" style="width:100%;padding:0 12px">
              <div class="row c"><span class="tag group">${CAT[q.cat]}</span><span class="tag">${ERA[q.era] || ''}</span></div>
              <div id="cs" style="font-size:clamp(34px,8vw,88px);font-weight:800;letter-spacing:4px;margin:14px 0;word-break:keep-all"></div>
              <div id="hint" class="sub" style="font-size:20px;min-height:28px"></div>
              <div style="margin:8px 0 14px;font-size:20px">지금 맞히면 <b id="pt" style="color:var(--acc);font-size:30px">3</b>점</div>
              <div class="row c" id="pl">${players.map((p) => `<button class="btn big" data-p="${p.id}" style="border:3px solid ${p.color};min-width:120px">${esc(p.name)}<span class="sub" style="margin-left:6px">${score[p.id]}</span></button>`).join('')}</div>
              ${ctx.net ? '<div class="sub" style="margin-top:6px">📱 휴대폰으로 치면 저절로 채점돼요 · 말로 답했으면 이름을 눌러 진행자가 판정</div>' : ''}
              ${ctx.net ? '<div class="row c" id="wr" style="margin-top:12px;min-height:40px"></div><div class="sub" id="wrn" style="min-height:20px"></div>' : ''}
              <div class="row c" style="margin-top:14px"><button class="btn ghost" id="skip">정답 공개 · 넘기기</button></div>
            </div><div id="judge"></div>`;
          const cs = stage.querySelector('#cs'), pt = stage.querySelector('#pt'), hint = stage.querySelector('#hint'), tm = stage.querySelector('#tm');
          let lastStep = -1;
          const draw = () => {
            const t = elapsed(), step = Math.min(3, Math.floor(t / 10));
            const nRev = Math.min(step, Math.max(0, hid.length - 1));
            const shown = new Set(revealOrder.slice(0, nRev));
            cs.innerHTML = parts.map((p, i) => (p.full === ' ' ? '&nbsp;&nbsp;' : shown.has(i) ? `<span style="color:var(--acc)">${esc(p.full)}</span>` : esc(p.hint))).join('');
            pt.textContent = [3, 2, 1, 0][step];
            hint.textContent = step >= 2 && q.by ? '힌트: ' + q.by : '';
            tm.textContent = step >= 3 ? '시간 끝' : (10 - (t % 10)).toFixed(0) + '초 뒤 ' + (step < 2 ? '한 글자 공개' : '0점');
            if (step !== lastStep) { if (lastStep >= 0) sound.tick(); lastStep = step; }
            return step;
          };
          let finish = (who) => { over = true; resolve(who); };
          // 📱 휴대폰으로 타자: 먼저 맞힌 사람이 점수
          const net = ctx.net;
          let tq = null, offG = null;
          const wrong = [];
          const win = (p) => {
            if (over) return;
            const pts = [3, 2, 1, 0][Math.min(3, Math.floor(elapsed() / 10))];
            stage.querySelector('#judge').innerHTML = '';
            score[p.id] += pts; sound.good(); finish({ p, pts });
          };
          const drawWrong = () => {
            const wr = stage.querySelector('#wr'); if (!wr) return;
            wr.innerHTML = wrong.slice(0, 8).map((w, i) => `<button class="chip" data-w="${i}" title="맞는 답이면 눌러서 정답 처리">${PG.nameTag(w.p)} <s style="color:var(--sub)">${esc(w.v)}</s></button>`).join('');
            stage.querySelector('#wrn').textContent = wrong.length ? '✗ 틀린 답 · 맞는 답인데 틀렸다고 나왔으면 눌러서 정답 처리' : '';
            wr.querySelectorAll('[data-w]').forEach((b) => {
              b.onclick = () => { const w = wrong[+b.dataset.w]; if (w && confirm(`${w.p.name}님의 “${w.v}”를 정답으로 할까요?`)) win(w.p); };
            });
          };
          const openTyping = () => {
            if (!net) return;
            tq = net.ask(players.map((x) => x.id), { kind: 'type', title: `${qi + 1}번 문제 · ${CAT[q.cat]}`, cs: C.chosung(q.title) }, { after: false });
            offG = net.onInput((pid, msg) => {
              if (over || msg.t !== 'guess' || msg.id !== tq.id) return;
              const p = players.find((x) => x.id === pid); if (!p) return;
              if (C.answerMatch(msg.v, q.title)) return win(p);
              net.send([pid], { t: 'judge', id: tq.id, ok: false, v: String(msg.v).slice(0, 40) }, false);
              wrong.unshift({ p, v: String(msg.v).slice(0, 40) }); drawWrong(); sound.bad();
            });
          };
          const closeBuzzers = () => { if (tq) { tq.cancel(); tq = null; } if (offG) { offG(); offG = null; } };
          const finish0 = finish;
          finish = (who) => { closeBuzzers(); finish0(who); };
          openTyping();
          stage.querySelector('#skip').onclick = () => { if (!judging) finish(null); };
          stage.querySelectorAll('[data-p]').forEach((b) => {
            b.onclick = () => {
              if (judging || over || locked.has(b.dataset.p)) return;
              judging = true; pauseAt = performance.now();
              const p = players.find((x) => x.id === b.dataset.p);
              const pts = [3, 2, 1, 0][Math.min(3, Math.floor(elapsed() / 10))];
              const box = stage.querySelector('#judge');
              box.innerHTML = `<div class="overlay" style="position:absolute"><div class="modal center"><div style="font-size:24px"><b style="color:${p.color}">${esc(p.name)}</b>님의 답은?</div>
                <div class="sub" style="margin:8px 0">진행자만 보세요 · 정답: <b style="color:var(--acc)">${esc(q.title)}</b></div>
                <div class="row c" style="margin-top:12px"><button class="btn primary big" id="jo">정답 ✓ +${pts}</button><button class="btn warm big" id="jx">오답 ✗</button><button class="btn ghost" id="jc">취소</button></div></div></div>`;
              const resume = () => { paused += performance.now() - pauseAt; judging = false; box.innerHTML = ''; };
              box.querySelector('#jo').onclick = () => { if (over) return; box.innerHTML = ''; score[p.id] += pts; sound.good(); finish({ p, pts }); };
              box.querySelector('#jx').onclick = () => { if (!net) { locked.add(p.id); b.disabled = true; } sound.bad(); resume(); if (locked.size === players.length) finish(null); };
              box.querySelector('#jc').onclick = resume;
            };
          });
          const loop = () => {
            if (over || PG.gone(stage)) return;
            draw();
            requestAnimationFrame(loop);
          };
          requestAnimationFrame(loop);
        });
        if (PG.gone(stage)) return null;
        if (ctx.net) {
          const ids = players.map((x) => x.id);
          ctx.net.screen(ids, `<div class="sub" style="font-size:16px">${qi + 1}번 정답</div><div class="big" style="color:var(--acc);word-break:keep-all">${esc(q.title)}</div>
            <div style="font-size:20px;margin-top:8px">${winner ? `🎉 ${esc(winner.p.name)} +${winner.pts}점` : '아무도 못 맞혔어요'}</div>
            <div style="width:100%;max-width:340px;margin-top:12px">${PG.rankList(players.slice().sort((a, b) => score[b.id] - score[a.id]).map((x) => ({ p: x, rank: 1 + players.filter((y) => score[y.id] > score[x.id]).length, value: score[x.id] + '점' })), '🔤 초성 퀴즈 점수')}</div>`);
        }
        await ui.wait(stage, `<div class="sub" style="font-size:18px">${qi + 1}번 정답 · ${CAT[q.cat]}</div>
          <div style="font-size:clamp(32px,7vw,72px);font-weight:800;color:var(--acc);margin:10px 0;word-break:keep-all">${esc(q.title)}</div>
          <div class="sub" style="font-size:18px">${esc(q.by || '')}${q.year ? ' · ' + q.year : ''}</div>
          <div style="font-size:24px;margin-top:16px">${winner ? `🎉 <b style="color:${winner.p.color}">${esc(winner.p.name)}</b> +${winner.pts}점` : '아무도 못 맞혔어요'}</div>
          <div class="row c" style="margin-top:14px">${players.map((p) => `<span class="chip">${PG.nameTag(p)} <b>${score[p.id]}</b></span>`).join('')}</div>`, qi < qs.length - 1 ? '다음 문제' : '판 결과 보기');
      }
      return { raws: score, detail: `초성 퀴즈 ${qs.length}문제 · 맞힌 점수 합` };
    },
  });
})();
