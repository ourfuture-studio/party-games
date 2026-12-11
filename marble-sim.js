/* 구슬 레이스 물리 — 라이브러리 없이 '원(구슬)과 원(못)·선분(벽·경사·회전 막대)'의 충돌만 계산한다.
   같은 씨앗값·같은 판·같은 출발 칸이면 결과가 언제나 같다. window.MarbleSim / require('./marble-sim.js') */
(function (root) {
  'use strict';
  const Core = (typeof module !== 'undefined' && module.exports) ? require('./core.js') : root.PartyCore;

  const W = 360, R = 8, G = 900, E_WALL = 0.5, E_PEG = 0.72, E_BALL = 0.75, VMAX = 820, DT = 1 / 240;
  const BUMP_V = 430; // 범퍼에 맞으면 적어도 이 속도로 튕겨 나감
  const SLOTS = 8;
  const slotX = (i) => 30 + i * (W - 60) / (SLOTS - 1);

  const MAPS = [
    { id: 'pins', name: '못 숲', desc: '못이 촘촘한 숲을 튕기며 내려가요' },
    { id: 'spin', name: '회전문', desc: '지그재그 미끄럼틀과 빙글빙글 막대' },
    { id: 'funnel', name: '깔때기', desc: '좁은 깔때기를 차례로 빠져나가요' },
  ];

  function seg(x1, y1, x2, y2) { return { x1, y1, x2, y2 }; }
  // 작은 못끼리 틈이 구슬보다 넉넉하게 (끼임 방지)
  const farFrom = (pegs, p) => pegs.every((q) => q.bump || Math.hypot(q.x - p.x, q.y - p.y) > q.r + p.r + 2 * R + 10);

  function buildMap(mapId, r) {
    const pegs = [], segs = [], spinners = [];
    let H;
    if (mapId === 'pins') {
      H = 1500;
      const bumpers = [330, 520, 700, 880, 1050, 1200].map((by, i) => ({ x: (i % 2 ? 230 : 95) + r() * 40, y: by + (r() - 0.5) * 30, r: 15, bump: true }));
      for (let row = 0, y = 130; y < 1290; row++, y += 44) {
        const off = row % 2 ? 20 : 0;
        for (let x = 40 + off; x <= W - 40; x += 40) {
          if (r() < 0.12) continue; // 몇 개는 빠져 있음
          const p = { x: x + (r() - 0.5) * 6, y: y + (r() - 0.5) * 6, r: 4 };
          // 큰 범퍼와 틈이 좁으면 구슬이 끼므로 빼기
          if (bumpers.some((b) => Math.hypot(b.x - p.x, b.y - p.y) < b.r + p.r + 2 * R + 6)) continue;
          pegs.push(p);
        }
      }
      pegs.push(...bumpers);
      // 벽을 따라 그냥 떨어지지 않게 벽에 작은 턱
      for (let y = 150; y < 1290; y += 88) segs.push(seg(0, y, 30, y + 16), seg(W, y + 44, W - 30, y + 60));
      segs.push(seg(0, 1330, W / 2 - 22, 1410), seg(W, 1330, W / 2 + 22, 1410));
    } else if (mapId === 'spin') {
      H = 1750;
      let y = 170, toRight = r() < 0.5;
      for (let k = 0; k < 7; k++) {
        if (toRight) segs.push(seg(0, y, W - 58, y + 55)); else segs.push(seg(W, y, 58, y + 55));
        // 경사 아래 빈 쪽에 회전 막대
        spinners.push({ x: toRight ? W - 105 : 105, y: y + 120, len: 84, w: (r() < 0.5 ? -1 : 1) * (2 + r() * 1.5), a0: r() * Math.PI });
        const bp = { x: toRight ? 110 + r() * 30 : W - 140 + r() * 30, y: y + 122, r: 15, bump: true };
        pegs.push(bp);
        for (let i = 0; i < 4; i++) {
          const p = { x: 60 + r() * (W - 120), y: y + 95 + r() * 30, r: 4 };
          if (Math.hypot(bp.x - p.x, bp.y - p.y) > bp.r + p.r + 2 * R + 6 && farFrom(pegs, p)) pegs.push(p);
        }
        y += 190; toRight = !toRight;
      }
      segs.push(seg(0, y + 20, W / 2 - 22, y + 90), seg(W, y + 20, W / 2 + 22, y + 90));
      H = y + 150;
    } else {
      H = 1650;
      let y = 160;
      for (let k = 0; k < 5; k++) {
        const gx = 90 + r() * (W - 180);
        segs.push(seg(0, y, gx - 22, y + 80), seg(W, y, gx + 22, y + 80));
        spinners.push({ x: gx, y: y + 135, len: 70, w: (r() < 0.5 ? -1 : 1) * (2.5 + r() * 1.5), a0: r() * Math.PI });
        const bps = [gx - 85, gx + 85].filter((bx) => bx > 40 && bx < W - 40).map((bx) => ({ x: bx, y: y + 205 + r() * 20, r: 15, bump: true }));
        pegs.push(...bps);
        for (let i = 0; i < 7; i++) {
          const p = { x: 25 + r() * (W - 50), y: y + 175 + r() * 70, r: 4 };
          if (bps.every((b) => Math.hypot(b.x - p.x, b.y - p.y) > b.r + p.r + 2 * R + 6) && farFrom(pegs, p)) pegs.push(p);
        }
        y += 270;
      }
      segs.push(seg(0, y, W / 2 - 22, y + 70), seg(W, y, W / 2 + 22, y + 70));
      H = y + 130;
    }
    segs.push(seg(0, -200, 0, H + 50), seg(W, -200, W, H + 50)); // 양옆 벽
    return { id: mapId, W, H, pegs, segs, spinners, finishY: H - 30 };
  }

  function spinnerSeg(s, t) {
    const a = s.a0 + s.w * t, dx = Math.cos(a) * s.len / 2, dy = Math.sin(a) * s.len / 2;
    return { x1: s.x - dx, y1: s.y - dy, x2: s.x + dx, y2: s.y + dy, s };
  }

  function hitSegment(m, sg) {
    const ex = sg.x2 - sg.x1, ey = sg.y2 - sg.y1;
    const len2 = ex * ex + ey * ey || 1;
    let t = ((m.x - sg.x1) * ex + (m.y - sg.y1) * ey) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = sg.x1 + ex * t, cy = sg.y1 + ey * t;
    let dx = m.x - cx, dy = m.y - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 >= R * R) return;
    let d = Math.sqrt(d2);
    if (d < 1e-6) { dx = -ey; dy = ex; d = Math.sqrt(len2); }
    const nx = dx / d, ny = dy / d;
    m.x = cx + nx * R; m.y = cy + ny * R;
    // 회전 막대면 닿은 곳의 표면 속도
    let sx = 0, sy = 0;
    if (sg.s) { sx = -sg.s.w * (cy - sg.s.y); sy = sg.s.w * (cx - sg.s.x); }
    let rvx = m.vx - sx, rvy = m.vy - sy;
    const vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      rvx -= (1 + E_WALL) * vn * nx; rvy -= (1 + E_WALL) * vn * ny;
      const tx = -ny, ty = nx, vt = rvx * tx + rvy * ty;
      rvx -= vt * 0.004 * tx; rvy -= vt * 0.004 * ty;
      m.vx = rvx + sx; m.vy = rvy + sy;
    }
  }

  function hitPeg(m, p, race, r) {
    let dx = m.x - p.x, dy = m.y - p.y;
    const rr = R + p.r, d2 = dx * dx + dy * dy;
    if (d2 >= rr * rr) return;
    let d = Math.sqrt(d2);
    if (d < 1e-6) { dx = 0; dy = -1; d = 1; }
    const nx = dx / d, ny = dy / d;
    m.x = p.x + nx * rr; m.y = p.y + ny * rr;
    const vn = m.vx * nx + m.vy * ny;
    if (p.bump) {
      // 범퍼: 바깥쪽으로 세게 튕겨 냄
      const out = Math.max(Math.abs(vn) * 1.15, BUMP_V);
      m.vx += (out - vn) * nx; m.vy += (out - vn) * ny;
      m.vx += (r() - 0.5) * 60;
      p.hitT = race.t; race.bumps = (race.bumps || 0) + 1;
    } else if (vn < 0) {
      m.vx -= (1 + E_PEG) * vn * nx; m.vy -= (1 + E_PEG) * vn * ny;
      // 못에 맞을 때 살짝 옆으로 (씨앗값 난수라 결과는 같다)
      m.vx += (r() - 0.5) * 50;
    }
  }

  /* starts: [{id, slot}] (slot 0~7). 반환된 race.step(초)로 진행, race.done이면 race.order(앞이 먼저 도착) */
  function createRace(opts) {
    const r = Core.rng(opts.seed);
    const map = buildMap(opts.mapId, r);
    const marbles = opts.starts.map((s, i) => ({
      id: s.id, x: slotX(s.slot) + (r() - 0.5) * 4, y: 24 - (i % 2) * 6,
      vx: (r() - 0.5) * 40, vy: 0, done: false, slow: 0,
    }));
    const race = { map, marbles, order: [], t: 0, done: false, limit: opts.limit || 150 };

    function sub() {
      const t = race.t;
      const live = marbles.filter((m) => !m.done);
      const spinSegs = map.spinners.map((s) => spinnerSeg(s, t));
      for (const m of live) {
        m.vy += G * DT;
        const sp = Math.hypot(m.vx, m.vy);
        if (sp > VMAX) { m.vx *= VMAX / sp; m.vy *= VMAX / sp; }
        m.x += m.vx * DT; m.y += m.vy * DT;
      }
      for (const m of live) {
        for (const p of map.pegs) if (Math.abs(p.y - m.y) < 30) hitPeg(m, p, race, r);
        for (const sg of map.segs) hitSegment(m, sg);
        for (const sg of spinSegs) if (Math.abs(sg.s.y - m.y) < sg.s.len) hitSegment(m, sg);
      }
      for (let i = 0; i < live.length; i++) {
        for (let j = i + 1; j < live.length; j++) {
          const a = live[i], b = live[j];
          const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
          if (d2 >= 4 * R * R || d2 < 1e-9) continue;
          const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, over = (2 * R - d) / 2;
          a.x -= nx * over; a.y -= ny * over; b.x += nx * over; b.y += ny * over;
          const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (vn < 0) {
            const jn = -(1 + E_BALL) * vn / 2;
            a.vx -= jn * nx; a.vy -= jn * ny; b.vx += jn * nx; b.vy += jn * ny;
          }
        }
      }
      for (const m of live) {
        // 멈춰 버리면 살짝 흔들기 (씨앗값 난수라 결과는 같다)
        if (Math.hypot(m.vx, m.vy) < 18) m.slow += DT; else m.slow = 0;
        if (m.slow > 1.2) { m.kicks = (m.kicks || 0) + 1; const k = Math.min(3, m.kicks); m.vx += (r() < 0.5 ? -1 : 1) * (120 + 80 * k); m.vy -= 160 + 60 * k; m.slow = 0; }
        if (m.y > map.finishY) { m.done = true; m.finishT = race.t; race.order.push(m.id); }
      }
      race.t += DT;
    }

    race.step = function (seconds) {
      const n = Math.round(seconds / DT);
      for (let i = 0; i < n && !race.done; i++) {
        sub();
        if (race.order.length === marbles.length) race.done = true;
        else if (race.t > race.limit) {
          // 시간 초과: 아직 못 온 구슬은 더 내려간 순서로
          marbles.filter((m) => !m.done).sort((a, b) => b.y - a.y).forEach((m) => { m.done = true; race.order.push(m.id); });
          race.timeout = true; race.done = true;
        }
      }
      return race;
    };
    race.spinnerSegs = () => map.spinners.map((s) => spinnerSeg(s, race.t));
    return race;
  }

  function simulate(opts) {
    const race = createRace(opts);
    while (!race.done) race.step(1);
    return { order: race.order.slice(), time: race.t, timeout: !!race.timeout };
  }

  const api = { MAPS, SLOTS, W, R, slotX, buildMap, createRace, simulate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MarbleSim = api;
})(typeof self !== 'undefined' ? self : this);
