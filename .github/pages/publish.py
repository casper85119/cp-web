"""Single writer. Recompute all targets on every event and on conflict."""
import json
import re
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import urllib.request

from provenance import (RID, ROOT, SITE, PendingCI, api, candidate, current, identity, listing,
                        target, trusted)
from site_files import MANIFEST, digest, prefix, require
from snapshot import (CONTEXT, assemble, baseline, confirmed, encode, fetch,
                      load, push, stage)

MARK = '<!-- cp-web-pages-v1 -->'
ERRORS = (ValueError, KeyError, TypeError, OSError, subprocess.CalledProcessError)


def watch(main, prs):
    return digest(encode([main, {n: [p['head']['sha'], p['head']['ref'], p['base']['sha'],
                                     bool(trusted(p))] for n, p in prs.items()}]))


def reconcile(main, prs, previous, closed):
    sites = previous.copy()
    closed = closed.difference(prs)
    accepted, failed = [], []
    for n in previous.keys() - prs.keys() - {'0'}:
        pr = api('pulls/'+n)
        if pr['state'] == 'closed':
            del sites[n]
            closed.add(n)
        else:
            require(pr['state'] == 'open')
    for n, pr in [('0', None), *prs.items()]:
        if pr and not trusted(pr):
            continue
        try:
            ref = target(main, pr)
            info, files = candidate(ref, previous[n][0] if n in previous else None)
            if files is not None:
                sites[n] = info, files
            accepted.append(n)
        except PendingCI as wait:
            print(f'Target {n} pending: {wait}')
        except ERRORS as error:
            print(f'::warning::Target {n} unavailable ({type(error).__name__}). Check CI and rerun all jobs.')
            failed.append(n)
    return sites, closed, accepted, failed


def check_refs(fingerprint, records, accepted, closed):
    main, prs = current()
    require(watch(main, prs) == fingerprint, 'refs changed, reconcile')
    for n in accepted:
        info = identity(target(main, prs[n] if n != '0' else None))
        require(all(records[n][k] == v for k, v in info.items()), 'CI identity changed')
    for n in closed:
        require(api('pulls/'+n)['state'] == 'closed', 'PR reopened')


def bot_comment(n):
    prefix(n)
    route = f'issues/{n}/comments'
    found = [c for c in listing(route) if c['user']['login'] == 'github-actions[bot]'
             and c['body'].startswith(MARK)]
    require(len(found) < 2, 'ambiguous bot comments')
    return found


def refs_line(pr, main):
    return (f"Current head `{pr['head']['sha']}` · base `{pr['base']['sha']}` · main `{main}`")


def invalidate(n):
    # Only the publisher creates comments or grants Ready.
    found = bot_comment(n)
    ready = f'**Preview #{n} · CI successful · Ready**'
    if not found or ready not in found[0]['body']:
        return
    pr = api('pulls/'+n)
    main = _current_main()
    body = found[0]['body']
    if trusted(pr) and pr['base']['sha'] == main and refs_line(pr, main) in body:
        return
    state = 'Closed · cleanup pending' if pr['state'] == 'closed' else 'Stale · pending reconciliation'
    body = body.replace(ready, f'**Preview #{n} · {state}**')
    body = re.sub(r'^Current head .*$', refs_line(pr, main)+'  ', body, flags=re.MULTILINE)
    # The publisher can finish while we read refs. Drop this decision if
    # the bot comment changed. GitHub does not make this read and PATCH atomic.
    latest = bot_comment(n)
    if not latest or any(latest[0].get(k) != found[0].get(k) for k in ('id', 'body', 'updated_at')):
        return
    api(f"issues/comments/{found[0]['id']}", 'PATCH', body=body)


def comment(n, pr, deployed, state, main):
    found = bot_comment(n)
    route = f'issues/{n}/comments'
    link = f"{ROOT}/actions/runs/{os.environ['GITHUB_RUN_ID']}"
    body = (f"{MARK}\n**Preview #{n} · {state}**\n\n{SITE}{prefix(n)}\n\n"
            f"{refs_line(pr, main)}  \n"
            f"Last HTTP-confirmed head `{deployed.get('head', 'none')}` · "
            f"tested base `{deployed.get('base', 'none')}`  \n"
            f"[Publisher]({link}) · [CI]({ROOT}/actions/workflows/ci.yml)\n\n"
            "Compare the full SHA in version.json and current PR refs before acceptance. "
            "Any change invalidates Ready immediately.")
    if found and state == 'Closed · removed' and '**Preview #'+n+' · Closed · removed**' in found[0]['body']:
        return
    if found:
        if found[0]['body'] != body:
            api(f"issues/comments/{found[0]['id']}", 'PATCH', body=body)
    else:
        api(route, 'POST', body=body)


def notify(prs, sites, closed, accepted, state, main):
    for n in (set(prs) | set(sites) | closed) - {'0'}:
        if n in closed and n not in prs and state != 'Ready' and n not in sites:
            continue
        pr = prs.get(n) or api('pulls/'+n)
        if not trusted(pr) and n not in sites and n not in closed:
            continue
        record = sites[n][0] if n in sites else {}
        if pr['state'] == 'closed':
            label = 'Closed · removed' if state == 'Ready' and n in closed else 'Closed · cleanup '+state
        elif n in accepted and trusted(pr) and record.get('head') == pr['head']['sha'] and record.get('base') == main:
            label = 'CI successful · '+state
        else:
            outcome = state if state != 'Ready' else ('last version retained' if record else 'no preview')
            label = 'Stale · CI pending, failed, unavailable or ineligible · '+outcome
        comment(n, pr, record, label, main)


def output(**items):
    with open(os.environ['GITHUB_OUTPUT'], 'a') as stream:
        for k, v in items.items():
            print(k+'='+str(v), file=stream)


def pending_cleanup(tip, last, previous, prs):
    # An unconfirmed snapshot contributes only PR numbers. Never promote its
    # content or assume a cleanup succeeded before deployment and HTTP checks.
    if not tip or tip == last:
        return set()
    desired = load(tip)[0]
    pending = (set(desired['sites']) | set(desired['closed'])) - set(previous) - {'0'}
    return {n for n in pending - prs.keys() if api('pulls/'+n)['state'] == 'closed'}


def prepare():
    tip = fetch()
    previous, closed, last = baseline(tip)
    main, prs = current()
    notify(prs, previous, closed, [], 'Pending', main)
    closed = closed | pending_cleanup(tip, last, previous, prs)
    sites, closed, accepted, failed = reconcile(main, prs, previous, closed)
    fingerprint = watch(main, prs)
    if '0' not in sites:
        require(not last and not failed, 'no verified production and target failure')
        check_refs(fingerprint, {}, [], closed)
        output(deploy='wait', accepted='[]', failed='[]', refs=fingerprint)
        return
    unchanged = sites == previous and last and set(load(last)[0]['closed']) == closed
    parent = load(last)[0]['previous'] if unchanged else last
    files = assemble(sites, closed, parent)
    directory = Path(tempfile.mkdtemp(dir=os.environ['RUNNER_TEMP']))/'site'
    sha = stage(directory, files, tip)
    check_refs(fingerprint, {n: r for n, (r, _) in sites.items()}, accepted, closed)
    push(sha, tip)
    output(snapshot=sha, folder=directory, refs=fingerprint, accepted=json.dumps(accepted),
           failed=json.dumps(failed), deploy='no' if sha == last else 'yes')


def guard():
    sha = fetch()
    require(sha and sha == os.environ['SNAPSHOT'])
    manifest, sites = load(sha)
    accepted = json.loads(os.environ['ACCEPTED'])
    check_refs(os.environ['REFS'], manifest['sites'], accepted, manifest['closed'])
    return sha, manifest, sites, accepted


def http_check(manifest):
    expected = {MANIFEST: manifest}
    for n, record in manifest['sites'].items():
        expected[prefix(n)+'version.json'] = dict(pr=n, sha=record['head'])
    for path, value in expected.items():
        url = SITE+path+'?snapshot='+os.environ['SNAPSHOT']
        with urllib.request.urlopen(url, timeout=10) as response:
            require(response.status == 200 and response.url == url)
            require(json.loads(response.read(2**22)) == value, 'CDN version pending')


def report():
    try:
        if os.environ.get('DEPLOY') == 'wait':
            require(os.environ['RESULT'] == 'skipped' and not os.environ['SNAPSHOT']
                    and os.environ['ACCEPTED'] == os.environ['FAILED'] == '[]')
            check_refs(os.environ['REFS'], {}, [], [])
            return
        require(os.environ['RESULT'] == 'success' or
                (os.environ['RESULT'] == 'skipped' and os.environ['DEPLOY'] == 'no'
                 and confirmed(os.environ['SNAPSHOT'])),
                'deployment failed or uncertain')
        sha, manifest, sites, accepted = guard()
        for delay in (0, 5, 15, 30):
            time.sleep(delay)
            try:
                http_check(manifest)
                break
            except ERRORS:
                if delay == 30:
                    raise
        guard()
        if not confirmed(sha):
            api('statuses/'+sha, 'POST', state='success', context=CONTEXT,
                target_url=f"{ROOT}/actions/runs/{os.environ['GITHUB_RUN_ID']}")
        main, prs = current()
        require(watch(main, prs) == os.environ['REFS'])
        notify(prs, sites, set(manifest['closed']), accepted, 'Ready', main)
        # Close the race where the independent invalidator ran just before our PATCH.
        for n in accepted:
            if n != '0':
                invalidate(n)
    except ERRORS:
        main, prs = current_unpinned()
        prior, closed, _ = baseline(fetch())
        notify(prs, prior, closed, [], 'Deployment failed or HTTP pending · reconcile', main)
        raise
    require(not json.loads(os.environ['FAILED']), 'unavailable targets, check CI and reconcile')


def _current_main():
    return api('git/ref/heads/main')['object']['sha']


def current_unpinned():
    main = _current_main()
    return main, {str(p['number']): p for p in listing('pulls?state=open')}


def run():
    if sys.argv[1] == 'invalidate':
        number = os.environ['PR_NUMBER']
        if number == '0':
            for pr in listing('pulls?state=open&base=main'):
                invalidate(str(pr['number']))
        else:
            invalidate(number)
    elif sys.argv[1] == 'prepare':
        for retry in range(2):
            try:
                prepare()
                return
            except (ValueError, subprocess.CalledProcessError):
                if retry:
                    main, prs = current_unpinned()
                    prior, closed, _ = baseline(fetch())
                    notify(prs, prior, closed, [], 'Preparation failed · reconcile', main)
                    raise
    elif sys.argv[1] == 'guard':
        guard()
        rid = os.environ['GITHUB_RUN_ID']
        # The run may describe a PR head. Only the pinned main checkout executes.
        checkout = subprocess.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip()
        require(checkout == os.environ['GITHUB_SHA'], 'unexpected publisher checkout')
        run = api(f'actions/runs/{rid}')
        event = os.environ['GITHUB_EVENT_NAME']
        head = run['head_sha']
        require(run['id'] == int(rid) and run['run_attempt'] == int(os.environ['GITHUB_RUN_ATTEMPT'])
                and run['workflow_id'] == 466461493 and run['path'] == '.github/workflows/deploy.yml'
                and run['repository']['id'] == int(os.environ['GITHUB_REPOSITORY_ID']) == RID
                and run['event'] == event and re.fullmatch('[a-f0-9]{40}', head),
                'invalid publisher run')
        head_repo = run['head_repository']['id']
        if event == 'pull_request_target':
            require(type(head_repo) is int and head_repo > 0)
        else:
            require(event in ('workflow_run', 'schedule', 'workflow_dispatch')
                    and head_repo == RID and head == os.environ['GITHUB_SHA'])
        name = f"pages-{rid}-{os.environ['GITHUB_RUN_ATTEMPT']}"
        result = api(f'actions/runs/{rid}/artifacts?name={name}')
        artifact, = result['artifacts']
        require(result['total_count'] == 1 and artifact['name'] == name
                and str(artifact['id']) == os.environ['ARTIFACT'] and artifact['expired'] is False
                and artifact['workflow_run']['id'] == int(rid)
                and artifact['workflow_run']['head_sha'] == head
                and artifact['workflow_run']['head_repository_id'] == head_repo
                and artifact['workflow_run']['repository_id'] == RID
                and re.fullmatch('sha256:[a-f0-9]{64}', artifact['digest']))
        print('Pages artifact', artifact['id'], artifact['digest'], os.environ['SNAPSHOT'])
    elif sys.argv[1] == 'report':
        report()


if __name__ == '__main__':
    run()
