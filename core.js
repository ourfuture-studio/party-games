/* 연말 한 판 — 화면과 상관없는 계산 부분 (점수·순위·누적·시상·초성·사다리·씨앗값)
   브라우저에서는 window.PartyCore, Node 시험에서는 require('./core.js')로 쓴다. */
(function (root) {
  'use strict';

  // ── 씨앗값으로 같은 난수 (같은 판 = 같은 문제) ──
  function rng(seed) {
    let a = seed >>> 0;
    const next = function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    next.int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)); // lo~hi 포함
    next.pick = (arr) => arr[Math.floor(next() * arr.length)];
    next.shuffle = (arr) => {
      const a2 = arr.slice();
      for (let i = a2.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [a2[i], a2[j]] = [a2[j], a2[i]]; }
      return a2;
    };
    return next;
  }
  function newSeed() { return Math.floor(Math.random() * 2 ** 31); }

  // ── 순위 점수 ──
  const RANK_POINTS = [10, 7, 5, 3, 2, 1, 0, 0];
  const pointsForRank = (rank) => RANK_POINTS[rank - 1] || 0;

  /* 원점수 → 순위. 동점은 같은 순위, 다음 순위는 건너뜀(1,2,2,4).
     raws: {pid: number|null}, better: 'high'|'low'. null(기록 없음)은 맨 뒤 동점. */
  function rankRaws(raws, better) {
    const ids = Object.keys(raws);
    const val = (id) => {
      const v = raws[id];
      if (v === null || v === undefined || Number.isNaN(v)) return null;
      return better === 'low' ? -v : v;
    };
    const ranks = {};
    for (const id of ids) {
      const v = val(id);
      let rank = 1;
      for (const other of ids) {
        const o = val(other);
        if (o === null) continue;
        if (v === null || o > v) rank++;
      }
      ranks[id] = v === null ? ids.filter((x) => val(x) !== null).length + 1 : rank;
    }
    return ranks;
  }

  /* 도착·탈락 순서(앞이 잘한 사람) → 순위 */
  function ranksFromOrder(order) {
    const r = {};
    order.forEach((id, i) => { r[id] = i + 1; });
    return r;
  }

  /* 한 판 정리. game: {id, kind, better}, res: {raws} | {order} | {points}
     bests: {pid: 지금까지 최고 원점수} (이 게임) — 노력 보너스 계산용 */
  function scoreRound(game, res, opts) {
    opts = opts || {};
    const mult = opts.double ? 2 : 1;
    let ranks, points = {};
    if (res.points) {
      // 사다리: 아래 칸 점수를 그대로. 순위는 점수 높은 순
      ranks = rankRaws(res.points, 'high');
      for (const id in res.points) points[id] = res.points[id] * mult;
    } else if (res.order) {
      ranks = ranksFromOrder(res.order);
      for (const id in ranks) points[id] = pointsForRank(ranks[id]) * mult;
    } else {
      ranks = rankRaws(res.raws, game.better);
      for (const id in ranks) points[id] = pointsForRank(ranks[id]) * mult;
    }
    const bonus = {};
    if (game.kind === 'turn' && res.raws) {
      const bests = opts.bests || {};
      for (const id in res.raws) {
        const v = res.raws[id], b = bests[id];
        if (v === null || v === undefined || b === null || b === undefined) continue;
        if (game.better === 'low' ? v < b : v > b) bonus[id] = 1;
      }
    }
    return { ranks, points, bonus };
  }

  /* 새 최고 기록 묶음 */
  function updateBests(game, bests, raws) {
    const out = Object.assign({}, bests);
    for (const id in raws) {
      const v = raws[id];
      if (v === null || v === undefined) continue;
      if (out[id] === undefined || (game.better === 'low' ? v < out[id] : v > out[id])) out[id] = v;
    }
    return out;
  }

  // ── 누적 ──
  /* state: {players:[{id,name}], rounds:[{gameId, ranks, points, bonus}]}
     upto: 앞에서 몇 판까지 셀지 (없으면 전부) */
  function standings(state, upto) {
    const rounds = state.rounds.slice(0, upto === undefined ? state.rounds.length : upto);
    const rows = state.players.map((p) => ({ id: p.id, name: p.name, total: 0, wins: 0, bonus: 0 }));
    const byId = {};
    rows.forEach((r) => { byId[r.id] = r; });
    for (const rd of rounds) {
      for (const id in rd.points) if (byId[id]) byId[id].total += rd.points[id];
      for (const id in rd.bonus || {}) if (byId[id]) { byId[id].total += rd.bonus[id]; byId[id].bonus += rd.bonus[id]; }
      for (const id in rd.ranks) if (byId[id] && rd.ranks[id] === 1) byId[id].wins++;
    }
    const cmp = (a, b) => {
      if (b.total !== a.total) return b.total - a.total;
      if (b.wins !== a.wins) return b.wins - a.wins;
      for (let i = rounds.length - 1; i >= 0; i--) {
        const ra = rounds[i].ranks[a.id] || 99, rb = rounds[i].ranks[b.id] || 99;
        if (ra !== rb) return ra - rb;
      }
      return 0;
    };
    rows.sort(cmp);
    // 같은 순위 표시: 완전히 같을 때만 동순위
    rows.forEach((r, i) => { r.pos = i > 0 && cmp(rows[i - 1], r) === 0 ? rows[i - 1].pos : i + 1; });
    return rows;
  }

  /* 판 전후 누적 순위 변화: {pid: +2(올라감) / -1(내려감)} */
  function movement(state) {
    const n = state.rounds.length;
    if (n < 2) return {};
    const before = {}, after = {};
    standings(state, n - 1).forEach((r) => { before[r.id] = r.pos; });
    standings(state, n).forEach((r) => { after[r.id] = r.pos; });
    const m = {};
    for (const id in after) m[id] = before[id] - after[id];
    return m;
  }

  /* 시상. gamesById: {id: {luck}} — 운 55% 이상 게임 = 운왕, 30% 이하 = 실력왕 */
  function awards(state, gamesById) {
    const final = standings(state);
    const nameOf = {};
    state.players.forEach((p) => { nameOf[p.id] = p.name; });
    const sumBy = (filter) => {
      const s = {};
      state.players.forEach((p) => { s[p.id] = 0; });
      for (const rd of state.rounds) {
        const g = gamesById[rd.gameId];
        if (!g || !filter(g)) continue;
        for (const id in rd.points) s[id] += rd.points[id];
      }
      return s;
    };
    const top = (score, min) => {
      let best = -Infinity, who = [];
      for (const id in score) {
        if (score[id] > best) { best = score[id]; who = [id]; } else if (score[id] === best) who.push(id);
      }
      if (best <= (min || 0) || who.length === state.players.length) return null;
      return { ids: who, names: who.map((i) => nameOf[i]), value: best };
    };
    const luck = top(sumBy((g) => g.luck >= 55));
    const skill = top(sumBy((g) => g.luck <= 30));
    const bonusCount = {};
    state.players.forEach((p) => { bonusCount[p.id] = 0; });
    state.rounds.forEach((rd) => { for (const id in rd.bonus || {}) bonusCount[id] += rd.bonus[id]; });
    const effort = top(bonusCount);
    // 역전상: 판이 끝날 때마다 잰 순위 중 가장 낮았던 자리 − 마지막 자리
    let comeback = null;
    if (state.rounds.length >= 2) {
      const worst = {};
      for (let k = 1; k <= state.rounds.length; k++) {
        standings(state, k).forEach((r) => { worst[r.id] = Math.max(worst[r.id] || 0, r.pos); });
      }
      const gain = {};
      final.forEach((r) => { gain[r.id] = worst[r.id] - r.pos; });
      comeback = top(gain);
    }
    return { final, luck, skill, effort, comeback };
  }

  // ── 초성 ──
  const CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
  const isHangul = (ch) => { const c = ch.charCodeAt(0); return c >= 0xAC00 && c <= 0xD7A3; };
  const isLatin = (ch) => /[A-Za-z]/.test(ch);
  /* 글자마다 [보여 줄 글자, 가릴 수 있는 글자인지]. 한글은 초성, 영어는 단어 첫 글자만 남기고 _ */
  function chosungParts(title) {
    const chars = Array.from(title);
    return chars.map((ch, i) => {
      if (isHangul(ch)) return { hint: CHO[Math.floor((ch.charCodeAt(0) - 0xAC00) / 588)], full: ch, hideable: true };
      if (isLatin(ch)) {
        const first = i === 0 || !isLatin(chars[i - 1]);
        return { hint: first ? ch.toUpperCase() : '_', full: ch, hideable: true };
      }
      return { hint: ch, full: ch, hideable: false };
    });
  }
  function chosung(title) { return chosungParts(title).map((p) => p.hint).join(''); }
  /* 타자로 친 답 채점: 띄어쓰기·기호·대소문자는 보지 않음. 괄호 안 글자는 있어도 없어도 정답 */
  const normAns = (s) => String(s || '').normalize('NFC').toLowerCase().replace(/[^0-9a-z가-힣]/g, '');
  function answerMatch(guess, title) {
    const g = normAns(guess);
    if (!g) return false;
    return [title, String(title).replace(/\([^)]*\)/g, '')].some((t) => normAns(t) === g);
  }

  // ── 사다리 ──
  /* rungs: Set of "row:gap" (gap = 왼쪽 줄 번호, 그 줄과 오른쪽 줄을 잇는다) */
  const rk = (row, gap) => row + ':' + gap;
  function makeLadder(n, rows, r, density) {
    const rungs = new Set();
    for (let row = 0; row < rows; row++) {
      for (let gap = 0; gap < n - 1; gap++) {
        if (rungs.has(rk(row, gap - 1))) continue;
        if (r() < (density || 0.38)) rungs.add(rk(row, gap));
      }
    }
    return rungs;
  }
  function canAddRung(rungs, n, row, gap) {
    if (gap < 0 || gap >= n - 1) return false;
    return !rungs.has(rk(row, gap)) && !rungs.has(rk(row, gap - 1)) && !rungs.has(rk(row, gap + 1));
  }
  /* 출발 줄 → [지나간 (줄, 행) 목록, 도착 줄] */
  function ladderPath(rungs, n, rows, start) {
    let c = start;
    const steps = [{ col: c, row: -1 }];
    for (let row = 0; row < rows; row++) {
      steps.push({ col: c, row });
      if (rungs.has(rk(row, c - 1))) c = c - 1;
      else if (rungs.has(rk(row, c))) c = c + 1;
      steps.push({ col: c, row });
    }
    steps.push({ col: c, row: rows });
    return { steps, end: c };
  }

  const api = { rng, newSeed, RANK_POINTS, pointsForRank, rankRaws, ranksFromOrder, scoreRound, updateBests,
    standings, movement, awards, chosung, chosungParts, answerMatch, makeLadder, canAddRung, ladderPath, rungKey: rk };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PartyCore = api;
})(typeof self !== 'undefined' ? self : this);
