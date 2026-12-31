"""Resolve candidates from GitHub, never from the triggering payload or ZIP."""
import json
import os
import re
import subprocess
from urllib.parse import urlencode

from site_files import LIMIT, require, unpack, validate_site

REPO = 'casper85119/cp-web'
RID = 1509586505
CI = 470963538
PATH = '.github/workflows/ci.yml'
ROOT = f'https://github.com/{REPO}'
SITE = 'https://casper85119.github.io/cp-web/'


def api(path, method='GET', **fields):
    args = ['gh', 'api', f'repos/{REPO}/{path}', '--method', method]
    if fields:
        args += ['--input', '-']
    return json.loads(subprocess.check_output(args, input=json.dumps(fields).encode() if fields else None))


def listing(path):
    for page in range(1, 21):
        rows = api(f"{path}{'&' if '?' in path else '?'}per_page=100&page={page}")
        yield from rows
        if len(rows) < 100:
            return
    raise ValueError('pagination exceeded')


def authorized_branch(branch):
    mode = os.environ.get('PAGES_AUTH_MODE', '')
    if mode in ('', 'allowlist'):
        return (re.fullmatch(r'task-[a-z0-9]+(?:-[a-z0-9]+)*', branch) is not None
                and branch in os.environ.get('ALLOWED', '').split())
    if mode == 'task-pattern':
        return re.fullmatch(
            r'task-(?:[0-9]{3}[a-z]?|infra-[0-9]{3})-[a-z0-9]+(?:-[a-z0-9]+)*',
            branch) is not None
    print('::warning::Invalid PAGES_AUTH_MODE. Preview authorization denied.')
    return False


def trusted(pr):
    head, base = pr['head'], pr['base']
    branch = head['ref']
    return (pr['state'] == 'open' and base['ref'] == 'main'
            and all((ref.get('repo') or {}).get('id') == RID for ref in (head, base))
            and authorized_branch(branch))


def current():
    main = api('git/ref/heads/main')['object']['sha']
    require(main == os.environ['GITHUB_SHA'], 'main changed, reconcile from current main')
    return main, {str(pr['number']): pr for pr in listing('pulls?state=open')}


def target(main, pr=None):
    if not pr:
        return dict(pr='0', branch='main', head=main, base=main)
    require(trusted(pr) and pr['base']['sha'] == main)
    return dict(pr=str(pr['number']), branch=pr['head']['ref'], head=pr['head']['sha'], base=main)


def matches(run, ref):
    if not (run['repository']['id'] == run['head_repository']['id'] == RID
            and run['workflow_id'] == CI and run['path'] == PATH
            and run['head_branch'] == ref['branch'] and run['head_sha'] == ref['head']):
        return False
    if ref['pr'] == '0':
        return run['event'] in ('push', 'workflow_dispatch') and not run['pull_requests']
    if run['event'] != 'pull_request' or len(run['pull_requests']) != 1:
        return False
    pr = run['pull_requests'][0]
    return (str(pr['number']) == ref['pr'] and pr['head']['sha'] == ref['head']
            and pr['base']['sha'] == ref['base'] and pr['base']['ref'] == 'main'
            and pr['head']['repo']['id'] == pr['base']['repo']['id'] == RID)


class PendingCI(ValueError):
    """Normal wait only during candidate selection, never during a guard."""


def latest(ref):
    query = urlencode(dict(branch=ref['branch'], head_sha=ref['head'], per_page=100))
    result = api(f'actions/workflows/{CI}/runs?{query}')
    history = result['workflow_runs']
    require(isinstance(history, list) and type(result['total_count']) is int
            and result['total_count'] == len(history) <= 100, 'incomplete CI history')
    runs = []
    for run in history:
        require(all(type(run[k]) is int and run[k] > 0 for k in ('id', 'run_number', 'run_attempt'))
                and run['workflow_id'] == CI and run['path'] == PATH
                and run['repository']['id'] == RID and run['head_repository']['id'] == RID
                and run['head_branch'] == ref['branch'] and run['head_sha'] == ref['head']
                and isinstance(run['pull_requests'], list), 'invalid CI identity')
        if run['event'] == 'pull_request':
            require(len(run['pull_requests']) == 1, 'ambiguous PR identity')
            pr = run['pull_requests'][0]
            require(type(pr['number']) is int and pr['number'] > 0
                    and pr['head']['sha'] == ref['head'] and pr['base']['ref'] == 'main'
                    and re.fullmatch('[a-f0-9]{40}', pr['base']['sha'])
                    and pr['head']['repo']['id'] == pr['base']['repo']['id'] == RID)
        else:
            require(run['event'] in ('push', 'workflow_dispatch') and not run['pull_requests'])
        if matches(run, ref):
            runs.append(run)
    require(all(len({r[k] for r in history}) == len(history) for k in ('id', 'run_number')),
            'ambiguous CI history')
    if not runs:
        raise PendingCI('no matching CI')
    run = max(runs, key=lambda r: r['run_number'])
    if run['status'] in ('queued', 'in_progress', 'waiting', 'requested', 'pending') and run['conclusion'] is None:
        raise PendingCI('CI not completed')
    require(run['status'] == 'completed' and run['conclusion'] == 'success', 'CI failed or invalid')
    return run


def identity(ref):
    run = latest(ref)
    rid, attempt = run['id'], run['run_attempt']
    route = f'actions/runs/{rid}'
    jobs = api(f'{route}/attempts/{attempt}/jobs?per_page=100')
    rows = jobs['jobs']
    require(type(jobs['total_count']) is int and isinstance(rows, list)
            and jobs['total_count'] == len(rows) == 3)
    expected = {'verify': ('Tested',), 'browser': ('Browser tested',),
                'static': ('Built', 'Smoke tested')}
    require({job['name'] for job in rows} == set(expected), 'rerun all CI jobs')
    markers = {}
    for job in rows:
        require(job['status'] == 'completed' and job['conclusion'] == 'success'
                and type(job['run_id']) is int and job['run_id'] == rid
                and type(job['run_attempt']) is int and job['run_attempt'] == attempt
                and job['head_sha'] == ref['head'] and isinstance(job['steps'], list))
        for step in job['steps']:
            name = step['name']
            require(isinstance(name, str))
            for label in ('Tested', 'Browser tested', 'Built', 'Smoke tested'):
                if name == label or name.startswith(label+' '):
                    require(label in expected[job['name']] and label not in markers
                            and step['status'] == 'completed' and step['conclusion'] == 'success'
                            and re.fullmatch(label+' [a-f0-9]{40}', name))
                    markers[label] = name.split()[-1]
    require(len(markers) == 4, 'missing CI marker')
    tested = markers['Tested']
    require(markers['Browser tested'] == tested
            and markers['Smoke tested'] == markers['Built'] == ref['head'])
    if ref['pr'] == '0':
        require(tested == ref['head'])
    else:
        require([p['sha'] for p in api('git/commits/'+tested)['parents']] == [ref['base'], ref['head']])
        # Only integrated branches running the reviewed CI definition.
        require(api(f"compare/{ref['base']}...{ref['head']}?per_page=1")['behind_by'] == 0)
        for sha in (tested, ref['head']):
            require(api(f'contents/{PATH}?ref={sha}')['sha'] ==
                    subprocess.check_output(['git', 'hash-object', PATH], text=True).strip())
    return dict(**ref, tested=tested, built=ref['head'], run=rid, attempt=attempt,
                sequence=run['run_number'])


def candidate(ref, previous):
    info = identity(ref)
    if previous:
        require((info['sequence'], info['attempt']) >= (previous['sequence'], previous['attempt']))
        if all(previous.get(k) == v for k, v in info.items()):
            return previous, None
    rid = info['run']
    name = f"static-{rid}-{info['attempt']}"
    result = api(f'actions/runs/{rid}/artifacts?name={name}')
    require(result['total_count'] == 1, 'missing or ambiguous artifact, rerun all CI jobs')
    artifact, = result['artifacts']
    source = artifact['workflow_run']
    require(artifact['expired'] is False and artifact['name'] == name and source['id'] == rid
            and source['repository_id'] == source['head_repository_id'] == RID
            and source['head_sha'] == ref['head'] and 0 < artifact['size_in_bytes'] <= LIMIT)
    aid = int(artifact['id'])
    data = download(aid)
    files = unpack(data, artifact['digest'])
    validate_site(files, ref['pr'], ref['head'])
    return dict(**info, artifact=aid, digest=artifact['digest']), files


def download(aid):
    with subprocess.Popen(['gh', 'api', f'repos/{REPO}/actions/artifacts/{aid}/zip'],
                          stdout=subprocess.PIPE) as proc:
        data = proc.stdout.read(LIMIT+1)
        if len(data) > LIMIT:
            proc.kill()
        require(proc.wait() == 0)
    return data
