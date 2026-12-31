"""Run a fixed suite in isolated processes, recording results even on failure."""
from contextlib import contextmanager
from importlib.metadata import version
import json
import os
from pathlib import Path
import platform
import signal
import socket
import subprocess
import sys
import tempfile
import time
import traceback
from urllib.request import urlopen

TESTS = Path(__file__).resolve().parent
ROOT = TESTS.parent
CASES = ('editor', 'property', 'pins', 'pins-recovery', 'quick-controls', 'filter', 'create')
EVIDENCE = ROOT/'browser-evidence'


def scripts(names):
    paths = [TESTS/(name+'-browser.py') for name in names]
    if not paths or any(not p.is_file() or not p.stat().st_size for p in paths):
        raise ValueError('Empty suite or missing/empty browser script')
    return paths


@contextmanager
def process(command, **options):
    proc = subprocess.Popen(command, start_new_session=True, **options)
    try:
        yield proc
    finally:
        try:
            os.killpg(proc.pid, signal.SIGTERM)
            proc.wait(timeout=5)
        except ProcessLookupError:
            proc.wait()
        except subprocess.TimeoutExpired:
            os.killpg(proc.pid, signal.SIGKILL)
            proc.wait()


@contextmanager
def vite(folder):
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
    url = f'http://127.0.0.1:{port}/cp-web/'
    command = [ROOT/'node_modules/.bin/vite', '--host', '127.0.0.1', '--port', str(port), '--strictPort']
    with (folder/'server.log').open('w') as log, process(
            command, cwd=ROOT/'apps/web', stdout=log, stderr=subprocess.STDOUT) as server:
        deadline = time.monotonic()+45
        while server.poll() is None and time.monotonic() < deadline:
            try:
                with urlopen(url, timeout=2) as response:
                    if response.status == 200 and b'/@vite/client' in response.read():
                        break
            except OSError:
                time.sleep(.2)  # Backoff between HTTP readiness probes only.
        else:
            raise RuntimeError('Vite failed readiness, see server.log')
        yield url
        if server.poll() is not None:
            raise RuntimeError('Vite exited during tests')


def run_case(path, folder, url, result):
    case = folder/path.stem
    case.mkdir()
    start = time.monotonic()
    result['status'] = 'failed'
    try:
        with (case/'test.log').open('w') as log, process(
                [sys.executable, '-B', '-u', path], stdout=log, stderr=subprocess.STDOUT,
                env=dict(os.environ, APP_URL=url, CASE_DIR=str(case))) as child:
            if child.wait(timeout=180):
                raise RuntimeError(f'{path.name} failed')
        data = json.loads((case/'gpu.json').read_text())
        expected = [1] if path.stem in ('filter-browser', 'quick-controls-browser') else [1, 2]
        if [item['dpr'] for item in data] != expected:
            raise ValueError('Incomplete DPR evidence')
        result.update(status='passed', observations=data)
    except Exception:
        result['traceback'] = traceback.format_exc()
    finally:
        result['seconds'] = round(time.monotonic()-start, 3)
        print(path.name, result['status'], result['seconds'], flush=True)
        print((case/'test.log').read_text(), flush=True)


def main():
    if not __debug__ or sys.argv[1:] not in ([], ['--smoke']):
        raise SystemExit('Use Python without -O and optionally --smoke')
    smoke = bool(sys.argv[1:])
    if smoke:
        from static_server import serve
    paths = scripts(('smoke',) if smoke else CASES)
    EVIDENCE.mkdir(exist_ok=True)
    folder = Path(tempfile.mkdtemp(prefix='smoke-' if smoke else 'browser-', dir=EVIDENCE))
    results = {p.name: dict(status='pending') for p in paths}
    sha = subprocess.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip()
    env = os.environ
    report = dict(os=platform.freedesktop_os_release()["PRETTY_NAME"], kernel=platform.release(), image=env.get('ImageVersion'), python=platform.python_version(),
                  playwright=version('playwright'), head=env.get('CP_HEAD', sha),
                  base=env.get('CP_BASE', sha), tested=env.get('GITHUB_SHA', sha),
                  built=env.get('CP_SHA') if smoke else None, run=env.get('GITHUB_RUN_ID'),
                  attempt=env.get('GITHUB_RUN_ATTEMPT'), results=results)
    try:
        for line in (TESTS/'browser-requirements.txt').read_text().splitlines():
            name, pin = line.split('==')
            if version(name) != pin or report['python'] != '3.12.14':
                raise RuntimeError('Incorrect Python environment')
        with (serve(folder, report) if smoke else vite(folder)) as url:
            for path in paths:
                run_case(path, folder, url, results[path.name])
        if any(item['status'] != 'passed' for item in results.values()):
            raise RuntimeError('Browser acceptance failed')
    except BaseException:
        report['traceback'] = traceback.format_exc()
        raise
    finally:
        (folder/'report.json').write_text(json.dumps(report, indent=2))
        print(folder)


if __name__ == '__main__':
    main()
