import io
import os
from pathlib import Path
import stat
import subprocess
import tempfile
import unittest
from unittest.mock import patch
import zipfile

import provenance as ci
import publish as pub
import snapshot
from site_files import (LIMIT, digest, prefix, read_tree, unpack, validate_names,
                        validate_site, write_tree)

MAIN = 'a'*40
HEAD = 'b'*40
MERGE = 'c'*40
BRANCH = 'task-012-hit-testing-selection'


def successful_jobs(rid, head, tested):
    return [dict(run_id=rid, run_attempt=1, head_sha=head, name=name, status='completed',
                 conclusion='success', steps=[dict(name=step, status='completed', conclusion='success')
                                              for step in steps])
            for name, steps in [('verify', ['Tested '+tested]), ('browser', ['Browser tested '+tested]),
                                ('static', ['Built '+head, 'Smoke tested '+head])]]


def pull(n=20):
    return dict(number=n, state='open', head=dict(sha=HEAD, ref=BRANCH, repo=dict(id=ci.RID)),
                base=dict(sha=MAIN, ref='main', repo=dict(id=ci.RID)))


def site(n, sha=HEAD):
    base = '/cp-web/'+prefix(n)+'assets/'
    return (dict(pr=n, head=sha, base=MAIN, sequence=3, attempt=1),
            {'version.json': snapshot.encode(dict(pr=n, sha=sha)),
             'index.html': f'<script src="{base}x.js"></script><link href="{base}x.css">'.encode(),
             'assets/x.js': b'never execute', 'assets/x.css': b'body{}'})


def archive(entries, mode=stat.S_IFREG):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w') as out:
        for name, data in entries:
            info = zipfile.ZipInfo(name)
            info.external_attr = mode << 16
            out.writestr(info, data)
    return buf.getvalue()


class Files(unittest.TestCase):
    def test_archive(self):
        files = site('20')[1]
        data = archive(files.items())
        self.assertEqual(unpack(data, digest(data)), files)
        with self.assertRaises(ValueError):
            unpack(data, 'wrong')
        for name in ['../x', '/etc/passwd', 'a//b', 'a/./b', 'C:/x', 'a\\b', '.git/config',
                     'previews/pr-1', 'Publication.json', 'CNAME']:
            data = archive([(name, b'')])
            with self.assertRaises(ValueError, msg=name):
                unpack(data, digest(data))
        for mode in (stat.S_IFLNK, stat.S_IFIFO, stat.S_IFCHR, stat.S_IFDIR):
            data = archive([('x', b'foo')], mode)
            with self.assertRaises(ValueError):
                unpack(data, digest(data))

    def test_conflicts(self):
        for names in (['x','x'], ['x','X'], ['x/y','x'], ['x','x/y'], ['A/b','a/c']):
            with self.assertRaises(ValueError):
                validate_names((n, 1) for n in names)
        with self.assertRaises(ValueError):
            validate_names([('x', LIMIT+1)])
        with self.assertRaises(ValueError):
            validate_names((str(i), 0) for i in range(1001))
        with self.assertRaises(ValueError):
            prefix('01')
        with self.assertRaises(ValueError):
            validate_site(site('20')[1], '2', HEAD)

    def test_links(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)/'site'
            write_tree(path, site('20')[1])
            (path/'alias').symlink_to(path/'index.html')
            with self.assertRaises(ValueError):
                read_tree(path)
            (path/'alias').unlink()
            os.link(path/'index.html', path/'hard')
            with self.assertRaises(ValueError):
                read_tree(path)

    def test_git_round_trip(self):
        with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ):
            cwd = Path.cwd()
            self.addCleanup(os.chdir, cwd)
            os.chdir(tmp)
            subprocess.check_call(['git','init','-q'])
            old = {'0': site('0', MAIN), '2': site('2'), '20': site('20')}
            files = snapshot.assemble(old, set(), '')
            sha = snapshot.stage(Path(tmp)/'one', files, '')
            self.assertEqual(snapshot.load(sha)[1], old)
            updated = dict(old, **{'0': site('0', HEAD)})
            new = snapshot.assemble(updated, set(), sha)
            for k in files:
                if k.startswith('previews/'):
                    self.assertEqual(files[k], new[k])
            updated['20'] = site('20', MERGE)
            second = snapshot.stage(Path(tmp)/'two', snapshot.assemble(updated,set(),sha), sha)
            self.assertEqual(snapshot.load(second)[1], updated)
            with patch('snapshot.confirmed', side_effect=lambda s: s == sha):
                self.assertEqual(snapshot.baseline(second)[0], old)
            self.assertEqual(snapshot.load(sha)[1], old)
            with self.assertRaises(ValueError):
                snapshot.assemble({'2':site('2')}, set(), '')


@patch.dict(os.environ, ALLOWED=BRANCH, GITHUB_RUN_ID='10')
class Policy(unittest.TestCase):
    def setUp(self):
        self.pr = pull()
        self.ref = dict(pr='20', head=HEAD, base=MAIN, branch=BRANCH)
        self.run_data = dict(id=5, repository=dict(id=ci.RID), head_repository=dict(id=ci.RID),
                             workflow_id=ci.CI, path=ci.PATH, head_branch=BRANCH, head_sha=HEAD,
                             event='pull_request', pull_requests=[self.pr], run_number=3,
                             run_attempt=1, status='completed', conclusion='success')

    def test_trust(self):
        self.assertTrue(ci.trusted(self.pr))
        for field, key, value in [('head','repo',dict(id=1)), ('base','ref','other'),
                                  ('head','ref','task-forged')]:
            pr = pull()
            pr[field][key] = value
            self.assertFalse(ci.trusted(pr))
        self.assertFalse(ci.trusted(dict(self.pr, state='closed')))
        self.assertTrue(ci.matches(self.run_data, self.ref))
        for key, value in dict(workflow_id=3, event='push', path='other', head_sha=MAIN,
                               repository=dict(id=1), pull_requests=[pull(),pull()]).items():
            self.assertFalse(ci.matches(dict(self.run_data, **{key:value}), self.ref))
        self.pr['base']['sha'] = MERGE
        self.assertFalse(ci.matches(self.run_data, self.ref))

    @patch('provenance.api')
    def test_no_fallback_to_old_ci(self, api):
        for conclusion in ['failure','cancelled',None]:
            api.return_value = dict(total_count=2, workflow_runs=[
                self.run_data, dict(self.run_data, id=6, run_number=4, conclusion=conclusion)])
            with self.assertRaisesRegex(ValueError, 'CI failed'):
                ci.latest(self.ref)

    @patch('provenance.subprocess.check_output', return_value='blob')
    @patch('provenance.api')
    def test_jobs_and_attempt(self, api, git):
        jobs = successful_jobs(5, HEAD, MERGE)
        def response(path):
            if path.startswith('actions/workflows/'):
                return dict(total_count=1, workflow_runs=[self.run_data])
            if '/jobs' in path:
                return dict(total_count=3, jobs=jobs)
            if 'commits/' in path:
                return dict(parents=[dict(sha=MAIN),dict(sha=HEAD)])
            return dict(sha='blob',behind_by=0)
        api.side_effect = response
        self.assertEqual(ci.identity(self.ref)['tested'], MERGE)
        for field, value in [('run_id',6), ('run_attempt',2), ('conclusion','failure')]:
            with patch.dict(jobs[0], {field:value}), self.assertRaises(ValueError):
                ci.identity(self.ref)

        with patch.dict(os.environ, PAGES_AUTH_MODE='task-pattern', ALLOWED=''):
            ref = ci.target(MAIN, self.pr)
            for route, bad in [('git/commits/', dict(parents=[dict(sha=HEAD), dict(sha=MAIN)])),
                               ('compare/', dict(behind_by=1)), ('contents/', dict(sha='other'))]:
                api.side_effect = lambda path: bad if path.startswith(route) else response(path)
                with self.subTest(route=route), self.assertRaises(ValueError):
                    ci.identity(ref)

    @patch('provenance.identity', return_value=dict(run=5, attempt=1, sequence=3))
    @patch('provenance.api')
    def test_artifact(self, api, identity):
        for count in [0,2]:
            api.return_value = dict(total_count=count)
            with self.assertRaises(ValueError):
                ci.candidate(self.ref, None)
        api.return_value = dict(total_count=1, artifacts=[dict(name='static-5-2',expired=False,workflow_run={})])
        with self.assertRaises(ValueError):
            ci.candidate(self.ref,None)
        with self.assertRaises(ValueError):
            ci.candidate(self.ref,dict(sequence=4,attempt=1))

        source = dict(id=5, repository_id=ci.RID, head_repository_id=ci.RID, head_sha=HEAD)
        artifact = dict(id=17, name='static-5-1', expired=False, workflow_run=source,
                        size_in_bytes=10, digest='invalid')
        api.return_value = dict(total_count=1, artifacts=[artifact])
        with patch('provenance.download', return_value=b'bad digest') as download:
            for obj, field, value in [(source, 'id', 6), (source, 'head_repository_id', 1),
                                      (source, 'head_sha', MAIN), (artifact, 'expired', True), (artifact, 'size_in_bytes', LIMIT+1)]:
                with patch.dict(obj, {field: value}), self.assertRaises(ValueError):
                    ci.candidate(self.ref, None)
            download.assert_not_called()
            with self.assertRaises(ValueError):
                ci.candidate(self.ref, None)
            download.assert_called_once_with(17)

    @patch('publish.api')
    @patch('publish.candidate')
    def test_reconcile(self, candidate, api):
        old = {'0':site('0',MAIN),'2':site('2'),'20':site('20')}
        api.return_value = dict(pull(2), state='closed')
        prs = {'20':pull(),'21':pull(21)}
        candidate.side_effect = [(old['0'][0],None),ValueError(),site('21')]
        with patch('builtins.print'):
            sites, closed, accepted, failed = pub.reconcile(MAIN,prs,old,set())
        self.assertEqual((closed,accepted,failed),({'2'},['0','21'],['20']))
        self.assertEqual(sites['20'],old['20'])
        self.assertNotIn('2',sites)
        self.assertIn('2',old)
        with patch('publish.current',return_value=(MAIN, dict(prs, **{'2':pull(2)}))):
            with self.assertRaises(ValueError):
                pub.check_refs(pub.watch(MAIN,prs),{},[],closed)

    @patch('publish.listing')
    @patch('publish.api')
    def test_comment(self, api, listing):
        human = dict(user=dict(login='owner'),body=pub.MARK,id=1)
        bot = dict(user=dict(login='github-actions[bot]'),body=pub.MARK,id=2)
        listing.return_value = [human,bot]
        pub.notify({'20':pull()},{'20':site('20')},set(),['20'],'Ready',MAIN)
        self.assertEqual(api.call_args.args,('issues/comments/2','PATCH'))
        body = api.call_args.kwargs['body']
        for text in [HEAD,MAIN,'Ready','previews/pr-20/','actions/runs/10']:
            self.assertIn(text,body)
        pub.notify({'20':pull()},{'20':site('20')},set(),[],'Ready',MAIN)
        self.assertNotIn('· Ready',api.call_args.kwargs['body'])

    @patch('publish.notify')
    @patch('publish.guard')
    @patch('publish.confirmed',return_value=False)
    @patch('publish.current',return_value=(MAIN,{}))
    @patch('publish.api')
    @patch('publish.time.sleep')
    @patch('publish.http_check',side_effect=[ValueError(),None])
    def test_retry(self, http, sleep, api, current, confirmed, guard, notify):
        guard.return_value = HEAD,dict(closed=[]),{},[]
        with patch.dict(os.environ,RESULT='success',REFS=pub.watch(MAIN,{}),FAILED='[]'):
            pub.report()
        self.assertEqual(http.call_count,2)
        self.assertEqual(notify.call_args.args[-2],'Ready')

    @patch('publish.fetch',return_value='')
    @patch('publish.current_unpinned',return_value=(MAIN,{}))
    @patch('publish.notify')
    @patch('publish.http_check')
    def test_failure(self,http,notify,current,fetch):
        with patch.dict(os.environ,RESULT='failure',DEPLOY='yes'), self.assertRaises(ValueError):
            pub.report()
        http.assert_not_called()
        self.assertIn('failed',notify.call_args.args[-2])

    @patch('provenance.api')
    def test_ci_classification(self, api):
        def history(*runs):
            api.return_value = dict(total_count=len(runs), workflow_runs=list(runs))

        old = pull()
        old['base']['sha'] = MERGE
        for runs in ([], [dict(self.run_data, pull_requests=[old])]):
            history(*runs)
            with self.assertRaises(ci.PendingCI):
                ci.latest(self.ref)
        for status in ('queued', 'in_progress', 'waiting', 'requested', 'pending'):
            history(self.run_data, dict(self.run_data, id=6, run_number=4, status=status, conclusion=None))
            with self.assertRaises(ci.PendingCI):
                ci.latest(self.ref)
        for change in (dict(id=6), dict(run_number=4), dict(run_attempt=0), dict(workflow_id=1),
                       dict(repository=dict(id=1)), dict(head_sha=MAIN), dict(pull_requests=[]),
                       dict(status='unknown', conclusion=None), dict(status='queued')):
            history(dict(self.run_data, **change))
            if change in (dict(id=6), dict(run_number=4)):
                history(self.run_data, dict(self.run_data, **change))
            with self.assertRaises(ValueError) as error:
                ci.latest(self.ref)
            self.assertNotIsInstance(error.exception, ci.PendingCI)
        api.return_value = dict(total_count=1, workflow_runs=[])
        with self.assertRaisesRegex(ValueError, 'incomplete'):
            ci.latest(self.ref)
        api.side_effect = OSError()
        with patch('builtins.print'):
            self.assertEqual(pub.reconcile(MAIN, {'20': self.pr}, {}, set())[3], ['0', '20'])

    @patch('publish.current', return_value=(MAIN, {}))
    @patch('publish.fetch', return_value='')
    @patch('publish.output')
    @patch('publish.push')
    @patch('publish.guard')
    @patch('provenance.api', return_value=dict(total_count=0, workflow_runs=[]))
    def test_initial_wait(self, api, guard, push, output, fetch, current):
        pub.prepare()
        output.assert_called_once_with(deploy='wait', accepted='[]', failed='[]', refs=pub.watch(MAIN, {}))
        with patch.dict(os.environ, RESULT='skipped', DEPLOY='wait', ACCEPTED='[]',
                        FAILED='[]', SNAPSHOT='', REFS=pub.watch(MAIN, {})):
            pub.report()
        guard.assert_not_called()
        push.assert_not_called()

    @patch('publish.time.sleep')
    @patch('publish.http_check')
    @patch('publish.current', return_value=(MAIN, {'20': pull()}))
    @patch('publish.current_unpinned', return_value=(MAIN, {'20': pull()}))
    @patch('publish.fetch', return_value='')
    @patch('publish.confirmed', return_value=True)
    @patch('publish.guard')
    @patch('publish.comment')
    def test_mixed_report(self, comment, guard, confirmed, fetch, unpinned, current, http, sleep):
        prs = {'20': self.pr}
        previous = {'0': site('0', MAIN), '20': site('20')}
        with patch.dict(os.environ, RESULT='skipped', DEPLOY='no', SNAPSHOT=HEAD,
                        REFS=pub.watch(MAIN, prs), FAILED='[]'):
            for main in (ci.PendingCI(), (previous['0'][0], None)):
                with patch('publish.candidate', side_effect=[main, ci.PendingCI()]):
                    sites, closed, accepted, failed = pub.reconcile(MAIN, prs, previous, set())
                self.assertEqual((accepted, failed), (['0'] if isinstance(main, tuple) else [], []))
                guard.return_value = HEAD, dict(closed=[]), sites, accepted
                pub.report()
                self.assertIn('Stale', comment.call_args.args[3])
            with patch.dict(os.environ, FAILED='["20"]'), self.assertRaisesRegex(ValueError, 'unavailable'):
                pub.report()
            http.side_effect = ValueError('HTTP mismatch')
            with self.assertRaisesRegex(ValueError, 'HTTP mismatch'):
                pub.report()
            self.assertIn('Deployment failed', comment.call_args.args[3])
            confirmed.return_value = False
            with self.assertRaisesRegex(ValueError, 'deployment failed'):
                pub.report()

    @patch('publish.subprocess.check_output', return_value=MAIN)
    @patch('publish.current', return_value=(MAIN, {}))
    @patch('publish.fetch', return_value=HEAD)
    @patch('publish.load', return_value=({'sites': {}, 'closed': []}, {}))
    @patch('publish.api')
    def test_pages_artifact(self, api, load, fetch, current, git):
        run = dict(id=10, run_attempt=1, workflow_id=466461493, path='.github/workflows/deploy.yml',
                   event='pull_request_target', head_sha=HEAD, repository=dict(id=ci.RID),
                   head_repository=dict(id=ci.RID))
        source = dict(id=10, head_sha=HEAD, repository_id=ci.RID, head_repository_id=ci.RID)
        artifact = dict(name='pages-10-1', id=123, expired=False, digest=digest(b'tar'), workflow_run=source)
        result = dict(total_count=1, artifacts=[artifact])
        api.side_effect = {'actions/runs/10': run, 'actions/runs/10/artifacts?name=pages-10-1': result}.__getitem__
        with patch.dict(os.environ, GITHUB_RUN_ATTEMPT='1', ARTIFACT='123', GITHUB_SHA=MAIN,
                        GITHUB_REPOSITORY_ID=str(ci.RID), GITHUB_EVENT_NAME='pull_request_target',
                        SNAPSHOT=HEAD, REFS=pub.watch(MAIN, {}), ACCEPTED='[]'), \
                patch('sys.argv', ['publish.py', 'guard']), patch('builtins.print'):
            pub.run()
            for obj, changes in [
                    (run, dict(id=11, run_attempt=2, workflow_id=1, event='schedule', head_sha=MAIN,
                               repository=dict(id=1), head_repository=dict(id=1), path='other')),
                    (source, dict(id=11, head_sha=MAIN, repository_id=1, head_repository_id=1)),
                    (artifact, dict(id=124, expired=True, name='pages-10-2', digest='bad')),
                    (result, dict(total_count=2)),
                    (os.environ, dict(SNAPSHOT=MAIN, REFS='changed', GITHUB_SHA=HEAD))]:
                for field, value in changes.items():
                    with self.subTest(field=field), patch.dict(obj, {field: value}), self.assertRaises(ValueError):
                        pub.run()
            git.return_value = HEAD
            with self.assertRaises(ValueError):
                pub.run()
            git.return_value = MAIN
            for event in ('schedule', 'workflow_dispatch', 'workflow_run'):
                os.environ['GITHUB_EVENT_NAME'] = run['event'] = event
                with self.assertRaises(ValueError):
                    pub.run()
                with patch.dict(run, head_sha=MAIN), patch.dict(source, head_sha=MAIN):
                    pub.run()

    @patch('publish.prepare',side_effect=[subprocess.CalledProcessError(1,'git'),None])
    def test_push_conflict(self, prepare):
        with patch('sys.argv',['publish.py','prepare']):
            pub.run()
        self.assertEqual(prepare.call_count,2)

    @patch('publish.urllib.request.urlopen')
    def test_wrong_http_version(self, opening):
        manifest = dict(sites={'20':dict(head=HEAD)})
        def response(url, timeout):
            body = manifest if url.startswith(ci.SITE+'publication.json') else dict(pr='20',sha=MAIN)
            stream = io.BytesIO(snapshot.encode(body))
            stream.status, stream.url = 200,url
            return stream
        opening.side_effect = response
        with patch.dict(os.environ,SNAPSHOT=MERGE), self.assertRaises(ValueError):
            pub.http_check(manifest)
