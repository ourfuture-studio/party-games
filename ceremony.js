/* 시상식 연출 — ① 판별 돌아보기(판마다 1위, 1위 횟수 쌓기) ② 특별상 ③ 꼴찌부터 등수 발표 ④ 1등 폭죽
   PG.ceremony(host, data, opts) → Promise (끝나거나 건너뛰면)
   data: { rounds:[{no, game, winners:[{id,name,color}], pts}], awards:[{t, names, desc}], final:[{id,name,color,pos,total,wins}] }
   opts: { sound, onRank(r) — 그 사람 등수가 공개된 순간 } */
(function () {
  const esc = (s) => PG.esc(s);
  const wait = (ms, ctl) => new Promise((r) => { if (ctl.skip) return r(); const t = setTimeout(r, ms); ctl.timers.push(t); ctl.wake.push(r); });

  /* 폭죽 + 반짝이 + 색종이 (캔버스 한 장) */
  PG.fireworks = function (host, opts) {
    opts = opts || {};
    const cv = document.createElement('canvas');
    cv.className = 'fx';
    host.appendChild(cv);
    const g = cv.getContext('2d');
    const COLS = ['#E06A7C', '#ffc94d', '#5ad17a', '#4fd1c5', '#5c9dff', '#b78cff', '#ff8ad8', '#ffffff'];
    let W = 0, H = 0, parts = [], stopped = false, last = performance.now(), nextBurst = 0, until = performance.now() + (opts.ms || 6000);
    const size = () => { const r = host.getBoundingClientRect(); W = cv.width = r.width; H = cv.height = r.height; };
    size();
    const burst = (x, y) => {
      const c = COLS[Math.floor(Math.random() * COLS.length)], n = 60 + Math.random() * 40;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, v = 120 + Math.random() * 260;
        parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1.2 + Math.random() * 0.8, age: 0, c, k: 'spark', s: 2 + Math.random() * 2 });
      }
      if (opts.sound && Math.random() < 0.7) opts.sound.beep(180 + Math.random() * 120, 0.25, 'triangle', 0.05);
    };
    const confetti = (n) => {
      for (let i = 0; i < n; i++) parts.push({ x: Math.random() * W, y: -20 - Math.random() * H * 0.4, vx: (Math.random() - 0.5) * 60, vy: 60 + Math.random() * 90,
        life: 6, age: 0, c: COLS[i % COLS.length], k: 'paper', s: 6 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - 0.5) * 8 });
    };
    if (opts.confetti !== false) confetti(Math.min(160, W / 6));
    const loop = (now) => {
      if (stopped || !cv.isConnected) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (now < until && now > nextBurst) { burst(W * (0.15 + Math.random() * 0.7), H * (0.12 + Math.random() * 0.4)); nextBurst = now + 280 + Math.random() * 420; }
      g.clearRect(0, 0, W, H);
      parts = parts.filter((p) => (p.age += dt) < p.life && p.y < H + 40);
      for (const p of parts) {
        if (p.k === 'spark') { p.vx *= 0.985; p.vy = p.vy * 0.985 + 160 * dt; }
        else { p.vx += Math.sin(p.age * 3 + p.r) * 6 * dt; p.r += p.vr * dt; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        const al = p.k === 'spark' ? Math.max(0, 1 - p.age / p.life) : 1;
        g.globalAlpha = al;
        g.fillStyle = p.c;
        if (p.k === 'spark') {
          g.beginPath(); g.arc(p.x, p.y, p.s * (Math.random() < 0.15 ? 1.8 : 1), 0, 7); g.fill(); // 반짝
        } else {
          g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore();
        }
      }
      g.globalAlpha = 1;
      if (now < until || parts.length) requestAnimationFrame(loop); else cv.remove();
    };
    requestAnimationFrame(loop);
    window.addEventListener('resize', size);
    return { stop() { stopped = true; cv.remove(); }, more(ms) { until = performance.now() + ms; if (!cv.isConnected) return; confetti(60); } };
  };

  PG.ceremony = function (host, data, opts) {
    const sound = opts.sound;
    const ctl = { skip: false, timers: [], wake: [] };
    host.innerHTML = `<div class="cer"><button class="btn small ghost cer-skip" id="cskip">건너뛰기 ⏭</button><div class="cer-in" id="cin"></div></div>`;
    const cin = host.querySelector('#cin');
    const gone = () => !cin.isConnected;
    host.querySelector('#cskip').onclick = () => { ctl.skip = true; ctl.timers.forEach(clearTimeout); ctl.wake.forEach((r) => r()); };
    const show = (html, cls) => { cin.innerHTML = `<div class="cer-card ${cls || 'pop'}">${html}</div>`; };
    const drum = (ms) => { const t0 = performance.now(); const id = setInterval(() => { if (ctl.skip || gone() || performance.now() - t0 > ms) return clearInterval(id); sound.beep(90 + Math.random() * 30, 0.06, 'triangle', 0.08); }, 70); ctl.timers.push(id); };

    return (async () => {
      // 0) 시작
      show(`<div class="cer-sub">ourfuture studio</div><div class="cer-title">🏆 연말 한 판 시상식</div><div class="cer-sub2">${data.rounds.length}판 · ${data.final.length}명</div>`);
      const fx0 = PG.fireworks(host, { ms: 1800, confetti: false, sound });
      sound.fanfare();
      await wait(2600, ctl); if (gone()) return;
      fx0.stop();

      // 1) 판별 돌아보기: 판마다 1위 + 1위 횟수 쌓기
      if (!ctl.skip && data.rounds.length) {
        const wins = {}; data.final.forEach((p) => { wins[p.id] = 0; });
        const per = Math.max(900, Math.min(2000, 22000 / data.rounds.length));
        for (const r of data.rounds) {
          if (ctl.skip || gone()) break;
          r.winners.forEach((w) => { wins[w.id] = (wins[w.id] || 0) + 1; });
          show(`<div class="cer-sub">돌아보기 · ${r.no} / ${data.rounds.length}판</div>
            <div class="cer-game">${esc(r.game)}</div>
            <div class="cer-win">🥇 ${r.winners.map((w) => `<b style="color:${w.color}">${esc(w.name)}</b>`).join(', ')} <span class="cer-pts">+${r.pts}</span></div>
            <div class="cer-tally">${data.final.map((p) => `<div class="ct"><span class="dot" style="background:${p.color}"></span>${esc(p.name)}<span class="stars">${'⭐'.repeat(wins[p.id] || 0) || '<span class="muted">·</span>'}</span></div>`).join('')}</div>`, 'slide');
          sound.tick();
          await wait(per, ctl);
        }
      }
      if (gone()) return;

      // 2) 특별상
      if (!ctl.skip) {
        for (const a of data.awards) {
          if (ctl.skip || gone()) break;
          show(`<div class="cer-sub">특별상</div><div class="cer-title" style="font-size:clamp(34px,6vw,64px)">${a.t}</div>
            <div class="cer-sub2">${esc(a.desc)}</div><div class="cer-name" id="an">${a.names.length ? '❔' : '<span class="muted">이번엔 없어요</span>'}</div>`);
          if (a.names.length) {
            drum(900); await wait(1000, ctl);
            const an = cin.querySelector('#an'); if (an) { an.innerHTML = a.names.map((n) => `<span class="pop" style="display:inline-block">${esc(n.name)}</span>`).join(', '); an.querySelectorAll('span').forEach((s, i) => { s.style.color = a.names[i].color; }); }
            sound.good();
            await wait(1700, ctl);
          } else await wait(1200, ctl);
        }
      }
      if (gone()) return;

      // 3) 꼴찌부터 등수 발표
      const order = data.final.slice().sort((a, b) => b.pos - a.pos || a.name.localeCompare(b.name));
      const revealed = [];
      const board = () => `<div class="cer-board">${data.final.slice().sort((a, b) => a.pos - b.pos).map((p) => {
        const on = revealed.includes(p);
        return `<div class="cb ${on ? 'on' : ''} ${on && p.pos <= 3 ? 'top' + p.pos : ''}"><span class="cbp">${on ? (p.pos <= 3 ? ['🥇', '🥈', '🥉'][p.pos - 1] : p.pos + '위') : '?'}</span>
          <span class="cbn" style="${on ? `color:${p.color}` : ''}">${on ? esc(p.name) : '·····'}</span><span class="cbt">${on ? p.total + '점' : ''}</span></div>`;
      }).join('')}</div>`;
      if (!ctl.skip) {
        for (const p of order) {
          if (ctl.skip || gone()) break;
          const big = p.pos <= 3;
          const label = p.pos === 1 ? '대망의 1등은…' : p.pos <= 3 ? `${p.pos}등은…` : `${p.pos}위`;
          show(`<div class="cer-sub">최종 순위</div><div class="cer-title" style="font-size:clamp(30px,5vw,52px)">${label}</div><div class="cer-name" id="rn">${big ? '🥁' : ''}</div>${board()}`, '');
          if (big) { drum(p.pos === 1 ? 2400 : 1300); await wait(p.pos === 1 ? 2500 : 1400, ctl); }
          if (ctl.skip || gone()) break;
          revealed.push(p);
          show(`<div class="cer-sub">최종 순위</div><div class="cer-title" style="font-size:clamp(30px,5vw,52px)">${p.pos <= 3 ? ['🥇 1등', '🥈 2등', '🥉 3등'][p.pos - 1] : p.pos + '위'}</div>
            <div class="cer-name pop" style="color:${p.color}">${esc(p.name)} <span class="cer-pts">${p.total}점</span></div>${board()}`, '');
          if (opts.onRank) opts.onRank(p);
          if (p.pos === 1) { sound.fanfare(); PG.fireworks(host, { ms: 7000, sound }); await wait(4200, ctl); }
          else { big ? sound.good() : sound.tick(); await wait(big ? 1900 : 1100, ctl); }
        }
      }
      if (ctl.skip && opts.onRank) data.final.forEach((p) => { if (!revealed.includes(p)) opts.onRank(p); });
    })();
  };
})();
