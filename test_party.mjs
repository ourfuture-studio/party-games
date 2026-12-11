// node test_party.mjs — 점수 규칙·사다리·구슬 레이스·퀴즈 자료 점검
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('./core.js');
const Sim = require('./marble-sim.js');
globalThis.window = {};
require('./quiz-data.js');
const Q = globalThis.window.QUIZ_DATA;

let pass = 0, fail = 0;
const t = (name, ok) => { ok ? pass++ : (fail++, console.log('실패:', name)); };
const norm = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().map((k) => [k, x[k]]) : x);
const eq = (a, b) => JSON.stringify(norm(a)) === JSON.stringify(norm(b));

// ── 순위 ──
t('높을수록 좋은 게임: 동점은 같은 순위, 다음은 건너뜀',
  eq(C.rankRaws({ a: 180, b: 150, c: 150, d: 90, e: 0, f: 0 }, 'high'), { a: 1, b: 2, c: 2, d: 4, e: 5, f: 5 }));
t('낮을수록 좋은 게임', eq(C.rankRaws({ a: 0.12, b: 1.5, c: 0.5 }, 'low'), { a: 1, b: 3, c: 2 }));
t('기록 없는 사람(null)은 맨 뒤 동점', eq(C.rankRaws({ a: 3, b: null, c: 5, d: null }, 'high'), { a: 2, b: 3, c: 1, d: 3 }));
t('순위 점수 10·7·5·3·2·1·0·0', eq([1, 2, 3, 4, 5, 6, 7, 8, 9].map(C.pointsForRank), [10, 7, 5, 3, 2, 1, 0, 0, 0]));

// ── 한 판 정리 ──
const turnG = { id: 'x', kind: 'turn', better: 'high' };
let r = C.scoreRound(turnG, { raws: { a: 180, b: 150, c: 150, d: 90, e: 0, f: 0 } }, {});
t('기획 예시(보물 상자) 점수 10,7,7,3,2,2', eq(r.points, { a: 10, b: 7, c: 7, d: 3, e: 2, f: 2 }));
r = C.scoreRound(turnG, { raws: { a: 10, b: 20, c: 5 } }, { bests: { a: 12, b: 15 } });
t('노력 보너스: 자기 최고를 넘은 사람만 +1 (첫 기록 c는 없음)', eq(r.bonus, { b: 1 }));
r = C.scoreRound({ kind: 'turn', better: 'low' }, { raws: { a: 1.1, b: 0.9 } }, { bests: { a: 1.0, b: 1.0 } });
t('낮을수록 좋은 게임의 노력 보너스', eq(r.bonus, { b: 1 }));
r = C.scoreRound({ kind: 'group', better: 'high' }, { raws: { a: 10, b: 20 } }, { bests: { a: 1, b: 1 } });
t('다 같이 게임은 노력 보너스 없음', eq(r.bonus, {}));
r = C.scoreRound({ kind: 'group' }, { order: ['c', 'a', 'b'] }, { double: true });
t('도착 순서 → 순위, 마지막 판 2배', eq(r.ranks, { c: 1, a: 2, b: 3 }) && eq(r.points, { c: 20, a: 14, b: 10 }));
r = C.scoreRound({ kind: 'group' }, { points: { a: 3, b: 10, c: 7 } }, {});
t('사다리: 칸 점수 그대로, 순위는 점수 순', eq(r.points, { a: 3, b: 10, c: 7 }) && eq(r.ranks, { b: 1, c: 2, a: 3 }));
t('최고 기록 갱신', eq(C.updateBests({ better: 'low' }, { a: 2 }, { a: 1.5, b: 3, c: null }), { a: 1.5, b: 3 }));

// ── 누적·동점 가르기 ──
const players = ['a', 'b', 'c'].map((id) => ({ id, name: id.toUpperCase() }));
const st = { players, rounds: [
  { gameId: 'g1', ranks: { a: 1, b: 2, c: 3 }, points: { a: 10, b: 7, c: 5 }, bonus: {} },
  { gameId: 'g2', ranks: { a: 3, b: 1, c: 2 }, points: { a: 5, b: 10, c: 7 }, bonus: {} },
] };
let s = C.standings(st);
t('누적 합이 크면 위 (B 17 > A 15 > C 12)', s.map((x) => x.id).join('') === 'bac' && s[0].total === 17 && s[1].total === 15);
st.rounds[1].points.a = 7; st.rounds[1].points.c = 5;
s = C.standings(st);
t('합·1위 횟수가 같으면 최근 판 순위', s.map((x) => x.id).join('') === 'bac' && s[0].total === 17 && s[1].total === 17);
st.rounds.push({ gameId: 'g3', ranks: { a: 1, b: 2, c: 3 }, points: { a: 10, b: 7, c: 5 }, bonus: { c: 1 } });
s = C.standings(st);
t('노력 보너스도 누적에 더해짐', s.find((x) => x.id === 'c').total === 5 + 5 + 5 + 1);
const mv = C.movement(st);
t('순위 변화 화살표: A가 2위→1위(+1)', mv.a === 1 && mv.b === -1);
const aw = C.awards(st, { g1: { luck: 80 }, g2: { luck: 20 }, g3: { luck: 10 } });
t('운왕 = 운 55% 이상 게임 점수 1위', aw.luck && eq(aw.luck.ids, ['a']));
t('실력왕 = 운 30% 이하 게임 점수 1위', aw.skill && aw.skill.names[0] === 'A' && aw.skill.value === 17);
t('노력상 = 보너스 가장 많은 사람', aw.effort && eq(aw.effort.ids, ['c']));
t('역전상은 순위를 끌어올린 사람', aw.comeback === null || aw.comeback.value >= 1);

// ── 씨앗값 ──
const r1 = C.rng(42), r2 = C.rng(42);
t('같은 씨앗값 → 같은 난수', [r1(), r1(), r1()].join() === [r2(), r2(), r2()].join());
t('섞기는 순서만 바꿈', C.rng(7).shuffle([1, 2, 3, 4, 5]).sort().join() === '1,2,3,4,5');

// ── 초성 ──
t('한글 초성', C.chosung('벚꽃 엔딩') === 'ㅂㄲ ㅇㄷ');
t('영어는 단어 첫 글자만', C.chosung('Hype Boy') === 'H___ B__');
t('숫자·기호는 그대로', C.chosung('응답하라 1988') === 'ㅇㄷㅎㄹ 1988' && C.chosung('APT.') === 'A__.');
t('타자 답: 띄어쓰기·기호·대소문자 무시', C.answerMatch('벚꽃엔딩', '벚꽃 엔딩') && C.answerMatch('apt', 'APT.') && C.answerMatch('어벤져스 엔드게임', '어벤져스: 엔드게임'));
t('타자 답: 괄호는 있어도 없어도', C.answerMatch('암살자', '암살자(들)') && C.answerMatch('암살자들', '암살자(들)'));
t('타자 답: 틀리면 아님', !C.answerMatch('벚꽃', '벚꽃 엔딩') && !C.answerMatch('  ', '벚꽃 엔딩'));

// ── 사다리 ──
let ladderOk = true;
for (let seed = 1; seed <= 200; seed++) {
  for (const n of [2, 3, 6, 8]) {
    const rungs = C.makeLadder(n, 10, C.rng(seed));
    for (const k of rungs) { const [row, gap] = k.split(':').map(Number); if (rungs.has(C.rungKey(row, gap + 1))) ladderOk = false; }
    const ends = [...Array(n).keys()].map((s0) => C.ladderPath(rungs, n, 10, s0).end);
    if (new Set(ends).size !== n) ladderOk = false;
  }
}
t('사다리: 가로줄이 이어 붙지 않고, 모든 출발이 서로 다른 칸에 도착(200판×4)', ladderOk);
const rs = new Set(['0:1']);
t('가로줄 추가 막힘 판정', !C.canAddRung(rs, 4, 0, 0) && !C.canAddRung(rs, 4, 0, 1) && !C.canAddRung(rs, 4, 0, 2) && C.canAddRung(rs, 4, 1, 0) && !C.canAddRung(rs, 4, 0, 3));

// ── 구슬 레이스 ──
const starts = [0, 2, 3, 5, 6, 7].map((slot, i) => ({ id: 'p' + i, slot }));
let simOk = true, timeouts = 0, maxT = 0;
for (const m of Sim.MAPS) {
  const a = Sim.simulate({ seed: 99, mapId: m.id, starts }), b = Sim.simulate({ seed: 99, mapId: m.id, starts });
  if (!eq(a.order, b.order)) simOk = false;
  for (let seed = 1; seed <= 40; seed++) {
    const x = Sim.simulate({ seed, mapId: m.id, starts });
    if (x.timeout) timeouts++;
    if (x.order.length !== 6 || new Set(x.order).size !== 6) simOk = false;
    maxT = Math.max(maxT, x.time);
  }
}
t('구슬 레이스: 같은 씨앗 → 같은 결과, 6명 모두 한 번씩 도착', simOk);
t(`구슬 레이스: 3판×40번 모두 시간 안에 끝남 (가장 길게 ${maxT.toFixed(1)}초)`, timeouts === 0 && maxT < 40);

// ── 퀴즈 자료 ──
const items = Q.items;
t(`퀴즈 문제 ${items.length}개 (150개 이상)`, items.length >= 150);
t('분야 4개 모두 있음', ['movie', 'song', 'drama', 'meme'].every((c) => items.some((q) => q.cat === c)));
t('연도는 숫자(1990~2026) 또는 null', items.every((q) => q.year === null || (Number.isInteger(q.year) && q.year >= 1990 && q.year <= 2026)));
t('시대와 연도가 맞음', items.every((q) => q.year === null || q.era === (q.year < 2010 ? '2000s' : q.year < 2020 ? '2010s' : '2020s')));
t('제목 겹치지 않음', new Set(items.map((q) => q.cat + q.title)).size === items.length);
t('최근 화제(hot) 20개 이상', items.filter((q) => q.hot).length >= 20);
t('몇 년도?에 쓸 문제(연도 있음) 100개 이상', items.filter((q) => typeof q.year === 'number').length >= 100);

console.log(`\n통과 ${pass} / 실패 ${fail}`);
process.exit(fail ? 1 : 0);
