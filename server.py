"""연말 한 판 — 휴대폰 접속용 작은 서버 (파이썬 기본 모듈만 사용)

실행:  python server.py        (포트 바꾸기: python server.py 8096)
  - 이 폴더의 파일을 보여 주고(메인 화면 index.html, 휴대폰 화면 player.html)
  - 휴대폰 ↔ 메인 화면 사이 메시지를 방(4자리 번호)별로 이어 준다.
통신은 "짧게 묻기(폴링)" 방식 — 나중에 Cloudflare Worker + D1(ChatGPT Sites)로 옮겨도 같은 API를 쓰도록.
게임 진행·점수 계산은 모두 메인 화면(브라우저)이 한다. 서버는 참가자 명단과 메시지 전달만 맡는다.

API (모두 JSON)
  GET  /api/info                               → {ips, port, rooms(메인 화면이 켜진 방)}
  POST /api/room/create {hid, room?}            → {room}           메인 화면이 방 만들기(같은 번호로 되살리기)
  POST /api/join {room, name, token?, pid?}     → {pid, token, name, color}
  GET  /api/poll?room=&since=&token=|hid=&wait=1 → {msgs:[...], last, players?}
  POST /api/input {room, token, msg}            → 플레이어 → 메인 화면 (서버 시각 ts 붙임)
  POST /api/host/send {room, hid, to, msg, sticky}
  POST /api/host/sync {room, hid, players}      서버를 껐다 켰을 때 명단 되살리기
  POST /api/host/kick {room, hid, pid} · /api/host/reset {room, hid}
"""
import json
import os
import random
import secrets
import socket
import sys
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8095
ROOT = os.path.dirname(os.path.abspath(__file__))
COLORS = ['#ff6b6b', '#ffc94d', '#5ad17a', '#4fd1c5', '#5c9dff', '#b78cff', '#ff8ad8', '#ff9f43']
MAX_PLAYERS = 8
LOG_KEEP = 400
ONLINE_SEC = 6

cv = threading.Condition()
rooms = {}  # code -> room


def new_room(code, hid):
    return {'code': code, 'hid': hid, 'players': {}, 'tokens': {}, 'seen': {}, 'sticky': {},
            'log': [], 'seq': 0, 'n': 0, 'host_seen': 0}


def lan_ips():
    ips = set()
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ips.add(info[4][0])
    except OSError:
        pass
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(('10.255.255.255', 1))
        ips.add(s.getsockname()[0])
        s.close()
    except OSError:
        pass
    ips = [ip for ip in ips if not ip.startswith('127.') and not ip.startswith('169.254.')]
    # 핫스팟(192.168.137.x)·집 와이파이(192.168.x)를 앞에
    ips.sort(key=lambda ip: (0 if ip.startswith('192.168.137.') else 1 if ip.startswith('192.168.') else 2 if ip.startswith('10.') else 3, ip))
    return ips


def roster(room):
    now = time.time()
    return [{'pid': p['pid'], 'name': p['name'], 'color': p['color'],
             'online': now - room['seen'].get(p['pid'], 0) < ONLINE_SEC} for p in room['players'].values()]


def post(room, to, msg):
    """to: 'host' | 'all' | [pid...]"""
    room['seq'] += 1
    room['log'].append({'seq': room['seq'], 'to': to, 'msg': msg})
    if len(room['log']) > LOG_KEEP:
        del room['log'][:len(room['log']) - LOG_KEEP]
    cv.notify_all()


def free_color(room):
    used = {p['color'] for p in room['players'].values()}
    for c in COLORS:
        if c not in used:
            return c
    return COLORS[len(room['players']) % len(COLORS)]


def for_me(entry, who):
    to = entry['to']
    if who == 'host':
        return to == 'host'
    return to == 'all' or (isinstance(to, list) and who in to)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def log_message(self, fmt, *args):  # 오류만 찍기
        if len(args) > 1 and str(args[1])[:1] in '45':
            sys.stderr.write('%s %s\n' % (self.address_string(), fmt % args))

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def json_out(self, obj, code=200):
        body = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        try:
            self.wfile.write(body)
        except OSError:
            pass

    def body(self):
        n = int(self.headers.get('Content-Length') or 0)
        if not n:
            return {}
        try:
            return json.loads(self.rfile.read(n).decode('utf-8'))
        except ValueError:
            return {}

    # ── GET ──
    def do_GET(self):
        u = urlparse(self.path)
        if u.path == '/api/info':
            with cv:
                live = [c for c, r in rooms.items() if time.time() - r['host_seen'] < ONLINE_SEC]
            return self.json_out({'ok': True, 'ips': lan_ips(), 'port': PORT, 'rooms': live})
        if u.path == '/api/poll':
            return self.poll({k: v[0] for k, v in parse_qs(u.query).items()})
        if u.path == '/':
            self.path = '/index.html'
        return super().do_GET()

    def poll(self, q):
        deadline = time.time() + (8 if q.get('wait') else 0)
        since = int(q.get('since') or 0)
        with cv:
            room = rooms.get(q.get('room', ''))
            if not room:
                return self.json_out({'ok': False, 'error': 'no-room'}, 404)
            if q.get('hid'):
                if q['hid'] != room['hid']:
                    return self.json_out({'ok': False, 'error': 'not-host'}, 403)
                who = 'host'
            else:
                who = room['tokens'].get(q.get('token', ''))
                if not who:
                    return self.json_out({'ok': False, 'error': 'unknown'}, 404)
            while True:
                now = time.time()
                if who == 'host':
                    room['host_seen'] = now
                else:
                    room['seen'][who] = now
                # 처음 들어온 플레이어(since=0)는 지난 기록 대신 '지금 화면' 하나만
                if who != 'host' and since == 0:
                    st = room['sticky'].get(who) or {'t': 'lobby'}
                    return self.json_out({'ok': True, 'msgs': [st], 'last': room['seq']})
                msgs = [e['msg'] for e in room['log'] if e['seq'] > since and for_me(e, who)]
                if msgs or now >= deadline:
                    out = {'ok': True, 'msgs': msgs, 'last': room['seq']}
                    if who == 'host':
                        out['players'] = roster(room)
                    else:
                        out['hostOnline'] = now - room['host_seen'] < ONLINE_SEC
                    return self.json_out(out)
                cv.wait(min(2, deadline - now))

    # ── POST ──
    def do_POST(self):
        u = urlparse(self.path)
        b = self.body()
        with cv:
            if u.path == '/api/room/create':
                return self.api_create(b)
            room = rooms.get(str(b.get('room') or ''))
            if not room:
                return self.json_out({'ok': False, 'error': 'no-room'}, 404)
            if u.path.startswith('/api/host/') and b.get('hid') != room['hid']:
                return self.json_out({'ok': False, 'error': 'not-host'}, 403)
            fn = {
                '/api/join': self.api_join,
                '/api/input': self.api_input,
                '/api/host/send': self.api_send,
                '/api/host/sync': self.api_sync,
                '/api/host/kick': self.api_kick,
                '/api/host/reset': self.api_reset,
            }.get(u.path)
            if not fn:
                return self.json_out({'ok': False, 'error': 'no-api'}, 404)
            return fn(room, b)

    def api_create(self, b):
        hid = str(b.get('hid') or '')
        if len(hid) < 8:
            return self.json_out({'ok': False, 'error': 'no-hid'})
        want = str(b.get('room') or '')
        if want in rooms and rooms[want]['hid'] == hid:
            return self.json_out({'ok': True, 'room': want})
        if want.isdigit() and len(want) == 4 and want not in rooms:
            code = want  # 서버를 껐다 켜도 같은 번호로
        else:
            code = None
            for _ in range(200):
                c = '%04d' % random.randint(1000, 9999)
                if c not in rooms:
                    code = c
                    break
            if not code:
                return self.json_out({'ok': False, 'error': 'full'})
        rooms[code] = new_room(code, hid)
        return self.json_out({'ok': True, 'room': code})

    def api_join(self, room, b):
        name = str(b.get('name') or '').strip()[:8]
        token = str(b.get('token') or '')
        pid0 = str(b.get('pid') or '')
        P = room['players']
        if token in room['tokens'] and room['tokens'][token] in P:  # 같은 기기로 다시
            p = P[room['tokens'][token]]
            return self.json_out({'ok': True, 'pid': p['pid'], 'token': token, 'name': p['name'], 'color': p['color']})
        back = pid0 if pid0 in P and P[pid0]['name'] == name else next((k for k, q in P.items() if q['name'] == name), None)
        if back and not P[back].get('token'):  # 서버 재시작 뒤 같은 이름으로 되찾기
            p = P[back]
            pid0 = back
            p['token'] = token or secrets.token_hex(8)
            room['tokens'][p['token']] = pid0
            return self.json_out({'ok': True, 'pid': pid0, 'token': p['token'], 'name': p['name'], 'color': p['color']})
        if not name:
            return self.json_out({'ok': False, 'error': '닉네임을 적어 주세요'})
        if any(p['name'] == name for p in P.values()):
            return self.json_out({'ok': False, 'error': '같은 닉네임이 이미 있어요'})
        if len(P) >= MAX_PLAYERS:
            return self.json_out({'ok': False, 'error': '자리가 다 찼어요 (최대 %d명)' % MAX_PLAYERS})
        room['n'] += 1
        pid = 'n%d%s' % (room['n'], secrets.token_hex(2))
        token = secrets.token_hex(8)
        P[pid] = {'pid': pid, 'name': name, 'color': free_color(room), 'token': token}
        room['tokens'][token] = pid
        room['seen'][pid] = time.time()
        post(room, 'host', {'t': 'join', 'pid': pid})
        return self.json_out({'ok': True, 'pid': pid, 'token': token, 'name': name, 'color': P[pid]['color']})

    def api_input(self, room, b):
        pid = room['tokens'].get(str(b.get('token') or ''))
        if not pid:
            return self.json_out({'ok': False, 'error': 'unknown'}, 404)
        post(room, 'host', {'t': 'input', 'pid': pid, 'msg': b.get('msg') or {}, 'ts': time.time()})
        return self.json_out({'ok': True})

    def api_send(self, room, b):
        msg = b.get('msg') or {}
        to = b.get('to')
        pids = list(room['players']) if to in (None, 'all') else [p for p in to if p in room['players']]
        if b.get('sticky', True):
            for pid in pids:
                room['sticky'][pid] = msg
        post(room, pids, msg)
        return self.json_out({'ok': True, 'n': len(pids)})

    def api_sync(self, room, b):
        for q in b.get('players') or []:
            pid = q.get('id') or q.get('pid')
            if pid and pid not in room['players']:
                room['players'][pid] = {'pid': pid, 'name': str(q.get('name', '?'))[:8], 'color': q.get('color') or free_color(room), 'token': None}
        return self.json_out({'ok': True, 'players': roster(room)})

    def api_kick(self, room, b):
        pid = b.get('pid')
        p = room['players'].pop(pid, None)
        if p:
            room['tokens'].pop(p.get('token'), None)
            room['sticky'].pop(pid, None)
            post(room, [pid], {'t': 'kicked'})
        return self.json_out({'ok': True, 'players': roster(room)})

    def api_reset(self, room, b):
        post(room, list(room['players']), {'t': 'kicked'})
        room['players'].clear()
        room['tokens'].clear()
        room['sticky'].clear()
        return self.json_out({'ok': True, 'players': []})


def main():
    srv = ThreadingHTTPServer(('0.0.0.0', PORT), Handler)
    srv.daemon_threads = True
    ips = lan_ips()
    print('=' * 56)
    print(' 연말 한 판 서버가 켜졌어요 (끄기: Ctrl+C)')
    print(' 이 PC(TV)에서 메인 화면:  http://localhost:%d/' % PORT)
    for ip in ips:
        print(' 휴대폰에서 접속:          http://%s:%d/' % (ip, PORT))
    if not ips:
        print(' 와이파이 주소를 못 찾았어요. 와이파이나 모바일 핫스팟을 켜 주세요.')
    print(' 휴대폰이 안 들어오면: Windows 방화벽에서 Python "개인 네트워크" 허용')
    print('=' * 56)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
