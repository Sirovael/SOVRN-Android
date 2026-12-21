#!/usr/bin/env python3
"""SOVRN live preview.

Serves the app's web UI (app/src/main/assets) to a desktop browser inside a
phone frame, so work on an update can be watched as it happens:

  * the phone view reloads by itself whenever a file in assets/ changes;
  * a side panel shows what is being worked on (tools/preview/status.json,
    written with tools/step.sh) and which files changed last.

The native Android side is faked by native.js: web requests go through this
server (/__http) so search, lyrics and imports work as they do on the phone.
Audio does not play here: streams come from the Kotlin resolver on the phone.

Only listens on 127.0.0.1.
"""
import base64, json, os, sys, time, urllib.request, urllib.error
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
ASSETS = os.path.join(ROOT, 'app', 'src', 'main', 'assets')
STATUS = os.path.join(HERE, 'status.json')
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8790
WATCH = [ASSETS, os.path.join(ROOT, 'app', 'src', 'main', 'java')]


def scan():
    """Newest change time over the watched folders, plus the last changed files."""
    files = []
    for top in WATCH:
        for d, _, names in os.walk(top):
            for n in names:
                p = os.path.join(d, n)
                try:
                    files.append((os.stat(p).st_mtime, os.path.relpath(p, ROOT)))
                except OSError:
                    pass
    files.sort(reverse=True)
    asset_t = max((t for t, p in files if p.startswith('app/src/main/assets')), default=0)
    return asset_t, [{'file': p, 'at': t} for t, p in files[:8]]


class H(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ASSETS, **k)

    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def send(self, code, body, ctype):
        if isinstance(body, str):
            body = body.encode()
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = self.path.split('?')[0]
        if path in ('/', '/__preview'):
            with open(os.path.join(HERE, 'frame.html'), 'rb') as f:
                return self.send(200, f.read(), 'text/html; charset=utf-8')
        if path == '/__native.js':
            with open(os.path.join(HERE, 'native.js'), 'rb') as f:
                return self.send(200, f.read(), 'text/javascript')
        if path == '/__state':
            try:
                with open(STATUS) as f:
                    st = json.load(f)
            except (OSError, ValueError):
                st = {}
            t, recent = scan()
            return self.send(200, json.dumps({'status': st, 'assets': t, 'recent': recent}), 'application/json')
        if path == '/index.html':
            # The app page, with the fake Native bridge loaded before shim.js.
            with open(os.path.join(ASSETS, 'index.html'), encoding='utf-8') as f:
                html = f.read()
            html = html.replace('<script src="shim.js">', '<script src="/__native.js"></script><script src="shim.js">', 1)
            return self.send(200, html, 'text/html; charset=utf-8')
        return super().do_GET()

    def do_POST(self):
        if self.path != '/__http':
            return self.send(404, 'not found', 'text/plain')
        n = int(self.headers.get('Content-Length') or 0)
        q = json.loads(self.rfile.read(n) or b'{}')
        url = q.get('url', '')
        if not url.startswith(('http://', 'https://')):
            return self.send(400, 'bad url', 'text/plain')
        body = q.get('body') or None
        req = urllib.request.Request(url, data=body.encode() if body else None, method=q.get('method') or 'GET')
        for k, v in (q.get('headers') or {}).items():
            req.add_header(k, v)
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                st, data, ct = r.status, r.read(), r.headers.get('Content-Type', '')
        except urllib.error.HTTPError as e:
            st, data, ct = e.code, e.read(), e.headers.get('Content-Type', '')
        except Exception:
            st, data, ct = 0, b'', ''
        out = {'status': st, 'b64': base64.b64encode(data).decode(), 'ct': ct}
        return self.send(200, json.dumps(out), 'application/json')


if __name__ == '__main__':
    srv = ThreadingHTTPServer(('127.0.0.1', PORT), H)
    print(f'SOVRN preview: http://127.0.0.1:{PORT}/', flush=True)
    srv.serve_forever()
