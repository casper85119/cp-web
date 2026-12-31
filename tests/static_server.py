"""Serve only validated files at the selected Pages path, without transformations."""
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
import os
from pathlib import Path
import sys
from threading import Thread

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'.github/pages'))
from site_files import digest, prefix, read_tree, require, validate_site

DIST = Path('apps/web/dist')


def summary(files):
    hashes = {name: digest(data) for name, data in files.items()}
    return digest(json.dumps(hashes, sort_keys=True, separators=(',', ':')).encode())


@contextmanager
def serve(folder, report):
    pr, sha = os.environ['CP_PR'], os.environ['CP_SHA']
    base = '/cp-web/'+prefix(pr)
    files = read_tree(DIST)
    validate_site(files, pr, sha)
    report.update(pr=pr, path=base, before=summary(files))

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, fmt, *args):
            print(fmt % args, file=log, flush=True)

        def do_GET(self):
            name = self.path[len(base):] or 'index.html'
            if not self.path.startswith(base) or name not in files:
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header('Content-Type', mimetypes.guess_type(name)[0] or 'application/octet-stream')
            self.send_header('Content-Length', str(len(files[name])))
            self.end_headers()
            self.wfile.write(files[name])

    with (folder/'server.log').open('w') as log, ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f'http://127.0.0.1:{server.server_port}{base}'
        finally:
            server.shutdown()
            thread.join()
            report['after'] = summary(read_tree(DIST))
            print(pr, sha, base, report['before'], report['after'])
            require(report['before'] == report['after'], 'dist changed during smoke')
