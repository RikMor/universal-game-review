#!/usr/bin/env python3
"""Servidor local do Universal Game Review.
Serve os ficheiros estáticos e, se o navegador bloquear a Deadlock API (CORS),
reencaminha os pedidos em /proxy/dl/... e /proxy/assets/... para a API.

Uso:  python3 serve.py [porta]      (por omissão 8000)
"""
import sys, urllib.request, urllib.error
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

TARGETS = {
    "/proxy/dl/": "https://api.deadlock-api.com/",
    "/proxy/assets/": "https://assets.deadlock-api.com/",
}

class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        for prefix, base in TARGETS.items():
            if self.path.startswith(prefix):
                return self.proxy(base + self.path[len(prefix):])
        return super().do_GET()

    def proxy(self, url):
        req = urllib.request.Request(url, headers={"User-Agent": "universal-game-review/1.0", "Accept": "application/json"})
        if "/live/" in url:
            return self.stream(req)
        try:
            with urllib.request.urlopen(req, timeout=25) as r:
                body, status = r.read(), r.status
        except urllib.error.HTTPError as e:
            body, status = e.read(), e.code
        except Exception as e:
            body, status = ('{"error":"%s"}' % str(e).replace('"', "'")).encode(), 502
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("X-GA-Proxy", "1")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def stream(self, req):
        """Reencaminha uma resposta longa (SSE) aos poucos, sem a guardar toda."""
        try:
            r = urllib.request.urlopen(req, timeout=60)
        except urllib.error.HTTPError as e:
            body = e.read()
            self.send_response(e.code); self.send_header("X-GA-Proxy", "1")
            self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body); return
        except Exception as e:
            body = ('{"error":"%s"}' % str(e).replace('"', "'")).encode()
            self.send_response(502); self.send_header("X-GA-Proxy", "1")
            self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body); return
        self.send_response(200)
        self.send_header("Content-Type", r.headers.get("Content-Type", "text/event-stream"))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-GA-Proxy", "1")
        self.end_headers()
        try:
            while True:
                chunk = r.read1(4096) if hasattr(r, "read1") else r.read(4096)
                if not chunk:
                    break
                self.wfile.write(chunk); self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError):
            pass
        finally:
            r.close()

if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    print(f"http://localhost:{port}/  (análise: http://localhost:{port}/analytics.html)")
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
