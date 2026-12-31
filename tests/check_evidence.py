"""Verify the current job's output before allowing its success marker."""
import json
import sys

from browser_runner import CASES, EVIDENCE, scripts


def check_install(folder):
    outcomes = (folder/'outcomes.log').read_text().splitlines()
    if outcomes != [name+'=success' for name in ('node', 'npm', 'python', 'pip', 'chromium')]:
        raise ValueError('Incomplete setup')
    if not (folder/'context.log').stat().st_size:
        raise ValueError('Missing runner context')
    for stage in ('npm', 'pip', 'chromium'):
        if not (folder/(stage+'.log')).read_text().endswith(f'stage={stage} exit=0\n'):
            raise ValueError('Missing install evidence: '+stage)


def check(folder, smoke):
    report = json.loads((folder/'report.json').read_text())
    paths = scripts(('smoke',) if smoke else CASES)
    if 'traceback' in report or set(report['results']) != {p.name for p in paths}:
        raise ValueError('Incomplete report')
    if not (folder/'server.log').is_file():
        raise ValueError('Missing server log')
    for path in paths:
        result = report['results'][path.name]
        case = folder/path.stem
        data = json.loads((case/'gpu.json').read_text())
        if (result['status'] != 'passed' or not result['seconds'] > 0
                or not data or data != result['observations'] or not (case/'test.log').stat().st_size):
            raise ValueError('Missing case evidence: '+path.name)
    if smoke:
        from static_server import DIST, read_tree, summary
        for dpr in (1, 2):
            if not (folder/'smoke-browser'/f'dpr-{dpr}.png').stat().st_size:
                raise ValueError('Missing smoke screenshot')
        if not report['before'] == report['after'] == summary(read_tree(DIST)):
            raise ValueError('dist changed after smoke')


if __name__ == '__main__':
    kind, = sys.argv[1:]
    if kind not in ('browser', 'smoke'):
        raise ValueError(kind)
    check_install(EVIDENCE/'install')
    folder, = EVIDENCE.glob(kind+'-*')
    check(folder, kind == 'smoke')
