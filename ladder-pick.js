/* 사다리 고르기 화면 — 메인 화면(대신 고르기)과 휴대폰이 같이 씀
   ① 출발 줄 → ② 할 일: ➕ 긋기 / ✂️ 지우기 / 👌 그대로 → ③ 자리 → 확인
   o: { n, ALL, prizes, taken{col:{name,color}}, added[{row,gap,color,name}], me{name,color},
        sound, size() → {w,h,compact}, mount(html) → el, onDone({col, act, row, gap}) } */
(function () {
  const esc = PG.esc;
  PG.ladderPicker = function (o) {
    const C = window.PartyCore;
    const { n, ALL, prizes, taken, added, me, sound } = o;
    const ROWS = ALL / 2;
    const addedSet = new Set(added.map((a) => C.rungKey(a.row, a.gap)));
    let col = null, act = null, spot = null, msg = '';

    const draw = () => {
      const { w, h, compact } = o.size();
      const pad = compact ? 22 : 40;
      const x = (c) => pad + c * (w - 2 * pad) / (n - 1), y = (row) => 10 + (row + 0.5) * (h - 20) / ALL;
      const ch = Math.min(compact ? 20 : 22, (h - 20) / ROWS - 4);
      const fs = compact ? 11 : 12;
      let s = `<svg width="${w}" height="${h}" style="display:block;margin:0 auto;touch-action:none"><defs><pattern id="fog" width="22" height="22" patternUnits="userSpaceOnUse"><rect width="22" height="22" fill="#232a4f"/><text x="7" y="16" font-size="${fs}" fill="#353e6e">?</text></pattern></defs><rect x="0" y="4" width="${w}" height="${h - 8}" rx="10" fill="url(#fog)"/>`;
      for (let c = 0; c < n; c++) s += `<line x1="${x(c)}" y1="0" x2="${x(c)}" y2="${h}" stroke="${c === col ? me.color : '#58608f'}" stroke-width="${c === col ? 7 : 5}" stroke-linecap="round"/>`;
      const seg = (row, gap, color, extra) => `<line x1="${x(gap)}" y1="${y(row)}" x2="${x(gap + 1)}" y2="${y(row)}" stroke="${color}" stroke-width="6" stroke-linecap="round" ${extra || ''}/>`;
      const cell = (row, gap, attrs) => `<rect data-r="${row}" data-g="${gap}" x="${x(gap) + 5}" y="${y(row) - ch / 2}" width="${x(gap + 1) - x(gap) - 10}" height="${ch}" rx="6" ${attrs} style="cursor:pointer"/>`;
      // 앞사람들이 그은 줄 (모두에게 보임)
      added.forEach((a) => {
        const cut = act === 'cut' && spot && spot.row === a.row && spot.gap === a.gap;
        s += seg(a.row, a.gap, a.color, cut ? 'opacity=".2" stroke-dasharray="4 6"' : '');
      });
      if (act === 'add' && !spot) {
        for (let row = 1; row < ALL; row += 2) for (let gap = 0; gap < n - 1; gap++) if (!addedSet.has(C.rungKey(row, gap))) s += cell(row, gap, 'fill="#ffffff" opacity=".09"');
      }
      if (act === 'cut' && !spot) {
        // 숨은 줄 자리(짝수 행): 있을지 없을지 모름
        for (let row = 0; row < ALL; row += 2) for (let gap = 0; gap < n - 1; gap++) s += cell(row, gap, 'fill="#ff6b6b" fill-opacity=".06" stroke="#ff9f9f" stroke-opacity=".45" stroke-dasharray="3 4"');
        // 앞사람이 그은 줄: 넓게 누를 수 있게
        added.forEach((a) => { s += cell(a.row, a.gap, 'fill="#ff6b6b" fill-opacity=".25" stroke="#ff6b6b" stroke-width="2"'); });
      }
      if (spot && act === 'add') s += seg(spot.row, spot.gap, me.color);
      if (spot && act === 'cut') {
        const cx = (x(spot.gap) + x(spot.gap + 1)) / 2;
        s += `<rect x="${x(spot.gap) + 5}" y="${y(spot.row) - ch / 2}" width="${x(spot.gap + 1) - x(spot.gap) - 10}" height="${ch}" rx="6" fill="none" stroke="#ff6b6b" stroke-width="3"/><text x="${cx}" y="${y(spot.row) + 6}" font-size="${compact ? 16 : 18}" text-anchor="middle">✂️</text>`;
      }
      s += '</svg>';
      const head = `<div style="width:${w}px;margin:0 auto;display:grid;grid-template-columns:repeat(${n},1fr);gap:3px">${[...Array(n)].map((_, c) => {
        const t = taken[c];
        return `<button class="btn small" data-c="${c}" ${t || col !== null ? 'disabled' : ''} style="padding:0 2px;font-size:${compact ? 12 : 14}px;${t ? `background:${t.color};color:#111;opacity:1` : c === col ? `background:${me.color};color:#111;opacity:1` : ''}">${t ? esc(t.name) : c === col ? esc(me.name) : '▼'}</button>`;
      }).join('')}</div>`;
      const foot = `<div style="width:${w}px;margin:4px auto 0;display:grid;grid-template-columns:repeat(${n},1fr);gap:3px">${prizes.map((p) => `<div class="chip" style="justify-content:center;padding:4px 2px;font-size:${compact ? 12 : 15}px;font-weight:800;color:var(--acc)">${esc(p)}</div>`).join('')}</div>`;

      const ready = act === 'keep' || spot;
      const title = col === null ? '① 출발 줄을 고르세요 ▼'
        : act === null ? '② 이번 차례에 무엇을 할까요?'
          : ready ? (act === 'keep' ? '👌 그대로 둘까요?' : act === 'add' ? '➕ 이 자리에 그을까요?' : '✂️ 이 자리를 지울까요?')
            : act === 'add' ? '③ 가로줄 그을 자리를 누르세요' : '③ 지울 자리를 누르세요';
      const tip = act === 'cut' && !spot ? '<b>색 줄</b> = 앞사람이 그은 줄 · <b>점선 칸</b> = 숨은 줄이 있을지도 몰라요' : msg;
      const acts = col !== null && act === null
        ? `<div class="row c" style="margin-top:10px">
            <button class="btn" data-a="add">➕ 가로줄 긋기</button>
            <button class="btn" data-a="cut">✂️ 가로줄 지우기</button>
            <button class="btn" data-a="keep">👌 그대로 두기</button></div>
           <div class="sub" style="margin-top:6px">긋기: 새 길을 만들어요 · 지우기: 앞사람이 그은 줄이나 숨은 줄 하나를 없애요 · 그대로: 아무것도 안 해요</div>` : '';
      const btns = ready ? '<button class="btn primary big" id="ok">확인 ✔</button>' : '';
      const back = col !== null ? '<button class="btn ghost" id="redo">처음부터</button>' : '';
      const el = o.mount(`<div style="font-size:${compact ? 19 : 22}px;font-weight:800;margin-bottom:8px;text-align:center">${title}</div>
        ${head}${svg_(s)}${foot}${acts}<div class="sub center" style="min-height:22px;margin-top:6px">${tip || ''}</div>
        <div class="row c">${btns}${back}</div>`);
      el.querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => { col = +b.dataset.c; msg = ''; sound.tap(); draw(); }; });
      el.querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => { act = b.dataset.a; spot = null; msg = ''; sound.tap(); draw(); }; });
      el.querySelectorAll('rect[data-r]').forEach((rc) => {
        rc.onpointerdown = (e) => {
          e.preventDefault();
          const row = +rc.dataset.r, gap = +rc.dataset.g;
          if (act === 'add' && !C.canAddRung(addedSet, n, row, gap)) { sound.bad(); msg = '앞사람이 그은 줄과 바로 붙어 있어요. 다른 곳을 눌러 주세요.'; draw(); return; }
          spot = { row, gap }; msg = act === 'cut' && row % 2 === 0 ? '숨은 줄이 있으면 지워지고, 없으면 아무 일도 없어요 🤞' : ''; sound.good(); draw();
        };
      });
      const ok = el.querySelector('#ok');
      if (ok) ok.onclick = () => o.onDone({ col, act, row: spot ? spot.row : null, gap: spot ? spot.gap : null });
      const redo = el.querySelector('#redo');
      if (redo) redo.onclick = () => { col = null; act = null; spot = null; msg = ''; draw(); };
    };
    const svg_ = (s) => s;
    draw();
  };
})();
