# Helper for tools/people.html: serves the downloaded people to the browser and saves what the page makes.
#   python3 tools/people_server.py FOLDER_WITH_FBX_AND_TGA        (listens on this computer only, port 5195)
import http.server, os, sys
SRC = os.path.abspath(sys.argv[1]); OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public', 'assets')
ALLOW = ('models/people/', 'images/people/')
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=SRC, **k)
    def end_headers(self): self.send_header('Access-Control-Allow-Origin', 'http://localhost:5199'); self.send_header('Access-Control-Allow-Headers', '*'); super().end_headers()
    def do_OPTIONS(self): self.send_response(204); self.end_headers()
    def do_POST(self):
        p = os.path.normpath(self.path.lstrip('/')); ok = p.startswith(ALLOW) and '..' not in p
        data = self.rfile.read(int(self.headers['Content-Length']))
        if ok: os.makedirs(os.path.dirname(os.path.join(OUT, p)), exist_ok=True); open(os.path.join(OUT, p), 'wb').write(data)
        self.send_response(200 if ok else 403); self.end_headers()
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(('127.0.0.1', 5195), H).serve_forever()
