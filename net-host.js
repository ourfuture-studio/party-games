/* 메인 운영 화면 ↔ 서버 ↔ 휴대폰. 메인 화면이 게임을 진행하고, 휴대폰에는 '화면'과 '질문'을 보낸다.
   PG.net.on 이 true 일 때만 쓰임 (한 화면 돌려쓰기에서는 꺼짐) */
(function () {
  'use strict';
  const PG = window.PG, http = PG.http, esc = PG.esc;
  const LS_HID = 'pg-hid', LS_ROOM = 'pg-room';

  let hid = localStorage.getItem(LS_HID);
  if (!hid) { hid = 'h' + Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem(LS_HID, hid); }

  const inputFns = new Set(), rosterFns = new Set();
  let poll = null, askN = 0;

  const NET = PG.net = {
    on: false, room: null, ips: [], port: location.port, roster: [], hostSync: () => [],

    /* 서버가 있는지 */
    async probe() {
      if (!/^https?:$/.test(location.protocol)) return null;
      const d = await http.get('api/info');
      return d.ok ? d : null;
    },
    async start(info) {
      NET.ips = (info && info.ips) || [];
      const r = await http.post('api/room/create', { hid, room: localStorage.getItem(LS_ROOM) || '' });
      if (!r.ok) return false;
      NET.room = r.room; localStorage.setItem(LS_ROOM, r.room);
      NET.on = true;
      await NET.sync();
      if (poll) poll.stop();
      poll = http.poller({ room: NET.room, hid }, onData, onError);
      return true;
    },
    stop() { if (poll) poll.stop(); poll = null; NET.on = false; },
    /* 서버를 껐다 켰을 때: 메인 화면이 아는 명단을 다시 올림 */
    async sync() {
      const list = NET.hostSync();
      if (list.length) await http.post('api/host/sync', { room: NET.room, hid, players: list });
    },
    /* 휴대폰 주소 (QR) */
    joinUrl() {
      const isLocal = /^(localhost|127\.|\[::1\])/.test(location.hostname);
      const host = isLocal && NET.ips.length ? NET.ips[0] + (location.port ? ':' + location.port : '') : location.host;
      const path = location.pathname.replace(/[^/]*$/, '');
      return `${location.protocol}//${host}${path}player.html?r=${NET.room}`;
    },
    shortUrl() { return NET.joinUrl().replace(/^https?:\/\//, '').replace(/\?.*$/, ''); },
    qr(px) { try { return window.QR.svg(NET.joinUrl(), px); } catch (e) { return ''; } },

    send(to, msg, sticky) {
      if (!NET.on) return Promise.resolve();
      return http.post('api/host/send', { room: NET.room, hid, to: to || 'all', msg, sticky: sticky !== false });
    },
    /* 휴대폰에 화면 하나 보여 주기 (html) */
    screen(to, html) { return NET.send(to, { t: 'screen', html }); },
    kick(pid) { return http.post('api/host/kick', { room: NET.room, hid, pid }); },
    resetPlayers() { return http.post('api/host/reset', { room: NET.room, hid }); },

    onInput(fn) { inputFns.add(fn); return () => inputFns.delete(fn); },
    onRoster(fn) { rosterFns.add(fn); return () => rosterFns.delete(fn); },
    isOnline(pid) { const p = NET.roster.find((q) => q.pid === pid); return !!(p && p.online); },

    /* 여러 사람에게 같은 질문. spec: {kind, ...}. 모두 답하면(또는 cancel) answers 로 끝남
       opts.onAnswer(pid, v, ts), opts.after: 답한 사람 휴대폰에 남길 html */
    ask(pids, spec, opts) {
      opts = opts || {};
      const id = 'a' + (++askN) + '-' + Date.now().toString(36);
      const answers = {}, times = {};
      let done, finished = false;
      const promise = new Promise((r) => { done = r; });
      const finish = () => { if (finished) return; finished = true; off(); done(answers); };
      const off = NET.onInput((pid, msg, ts) => {
        if (finished || msg.t !== 'answer' || msg.id !== id || !pids.includes(pid) || pid in answers) return;
        answers[pid] = msg.v; times[pid] = ts;
        if (opts.after !== false) NET.screen([pid], opts.after || NET.sentHtml());
        if (opts.onAnswer) opts.onAnswer(pid, msg.v, ts);
        if (pids.every((p) => p in answers)) finish();
      });
      NET.send(pids, Object.assign({ t: 'ask', id }, spec));
      if (!pids.length) finish();
      return { id, promise, answers, times, cancel: finish };
    },
    sentHtml(extra) {
      return `<div class="em">✅</div><div class="big">보냈어요</div><p class="sub" style="font-size:17px">${extra || '메인 화면을 보세요 📺'}</p>`;
    },
    /* 답한 사람 ✓ 표시 줄 */
    chips(players, answers, show) {
      return `<div class="anschips">${players.map((p) => {
        const ok = answers && p.id in answers;
        return `<span class="chip ${ok ? 'ok' : ''}">${PG.nameTag(p)} ${ok ? (show ? `<b>${show(answers[p.id])}</b>` : '✓') : (NET.isOnline(p.id) ? '⏳' : '📵')}</span>`;
      }).join('')}</div>`;
    },
  };

  function onData(d) {
    if (d.players) {
      const changed = JSON.stringify(d.players) !== JSON.stringify(NET.roster);
      NET.roster = d.players;
      if (changed) rosterFns.forEach((fn) => { try { fn(NET.roster); } catch (e) { console.error(e); } });
    }
    for (const m of d.msgs) {
      if (m.t === 'input') inputFns.forEach((fn) => { try { fn(m.pid, m.msg || {}, m.ts); } catch (e) { console.error(e); } });
    }
  }
  async function onError(err) {
    if (err === 'no-room' || err === 'not-host') {
      // 서버가 다시 켜짐 → 같은 번호로 방 되살리기
      const r = await http.post('api/room/create', { hid, room: NET.room });
      if (r.ok) {
        if (r.room !== NET.room) { NET.room = r.room; localStorage.setItem(LS_ROOM, r.room); poll.stop(); poll = http.poller({ room: NET.room, hid }, onData, onError); await NET.sync(); return false; }
        await NET.sync();
        return { since: 0 };
      }
    }
    return true;
  }
  NET.esc = esc;
})();
