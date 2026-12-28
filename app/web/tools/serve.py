"""Serve the packaged PWA and an uncached local editing preview."""
import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

DIST = Path(__file__).resolve().parents[1] / "dist"


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIST), **kwargs)

    def send_head(self):
        # A previously installed worker matches the original resource paths,
        # even with a query string. Keep every preview resource under /dev/.
        path = urlsplit(self.path).path
        if path == "/dev":
            self.send_response(302)
            self.send_header("Location", "/dev/")
            self.end_headers()
            return None
        if path.startswith("/dev/"):
            if path == "/dev/src/pwa.js":
                self.send_response(200)
                self.send_header("Content-Type", "text/javascript")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return None
            self.path = self.path[len("/dev"):]
            del self.headers["If-Modified-Since"]
        return super().send_head()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=47917)
    port = parser.parse_args().port
    if not (DIST / "index.html").is_file():
        parser.error("先に npm run build を実行してください。")
    with ThreadingHTTPServer(("127.0.0.1", port), Handler) as server:
        print(f"Vleet  http://127.0.0.1:{port}/dev/", flush=True)
        server.serve_forever()
