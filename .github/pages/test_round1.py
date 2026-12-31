"""Round 1 regressions. Use real ZIP, filesystem and Git objects."""
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

import provenance as ci
import publish as pub
import snapshot
from site_files import digest, read_tree
from test_pages import MAIN, HEAD, BRANCH, archive, pull, site


class Lifecycle(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.addCleanup(os.chdir, Path.cwd())
        os.chdir(self.root)
        subprocess.check_call(['git', 'init', '-q'])
        self.enterContext(patch.dict(os.environ, ALLOWED=BRANCH, GITHUB_RUN_ID='11'))
        self.enterContext(patch('builtins.print'))  # Expected candidate warnings in failure tests.
        self.live = set()
        self.enterContext(patch('snapshot.confirmed', side_effect=self.live.__contains__))

    def stage(self, sites, closed, tip='', last=''):
        folder = Path(tempfile.mkdtemp(dir=self.root))/'upload'
        files = snapshot.assemble(sites, closed, last)
        sha = snapshot.stage(folder, files, tip)
        self.assertEqual(read_tree(folder, True), files)
        for name, data in files.items():
            self.assertEqual(snapshot.git('show', sha+':'+name), data)
        return sha

    def test_unconfirmed_close_reopen_failure_and_retry(self):
        old = {'0': site('0', MAIN), '2': site('2')}
        live = self.stage(old, {'3'})
        self.live.add(live)
        # Cleanup pushed, deployment failed. PR 3 reopened while PR 2 closed.
        desired = self.stage({'0': old['0']}, {'2'}, live, live)
        self.assertEqual(snapshot.baseline(desired), (old, {'3'}, live))
        previous, closed, last = snapshot.baseline(desired)
        for count, failures in [(1, ['0', '2']), (0, [])]:
            with patch('provenance.api', return_value=dict(total_count=count, workflow_runs=[])):
                sites, closed, accepted, failed = pub.reconcile(MAIN, {'2': pull(2)}, previous, closed)
            self.assertEqual((accepted, failed), ([], failures))
            self.assertEqual(sites, old)
            self.assertEqual(closed, {'3'})
        retry = self.stage(sites, closed, desired, last)
        self.live.add(retry)
        self.assertEqual(snapshot.baseline(retry), (old, {'3'}, retry))

    def test_new_and_reused_tree_ignore_attributes(self):
        Path('.git/info/attributes').write_text('*.js text eol=lf filter=change\n')
        snapshot.git('config', 'filter.change.clean', 'tr a-z A-Z')
        sites = {'0': site('0', MAIN)}
        sites['0'][1]['assets/x.js'] = b'lowercase\r\n'
        tip = self.stage(sites, set())
        self.assertEqual(self.stage(sites, set(), tip), tip)

    def test_malformed_zip_isolated(self):
        from site_files import unpack
        data = archive([('x', b'original')])
        for bad in (b'not zip', data.replace(b'original', b'corrupt!')):
            with self.assertRaises(ValueError):
                unpack(bad, digest(bad))

    def test_reused_tip_rejects_different_upload_bytes(self):
        sites = {'0': site('0', MAIN)}
        files = snapshot.assemble(sites, set(), '')
        tip = self.stage(sites, set())
        from site_files import write_tree
        def tamper(folder, data):
            write_tree(folder, data)
            (folder/'assets/x.js').write_bytes(b'changed')
        with patch('snapshot.write_tree', side_effect=tamper), self.assertRaises(ValueError):
            snapshot.stage(self.root/'upload', files, tip)

    def test_failed_cleanup_deploy_and_reopen(self):
        old = {'0': site('0', MAIN), '2': site('2')}
        live = self.stage(old, set())
        self.live.add(live)
        with patch('publish.api', return_value=dict(pull(2), state='closed')), \
                patch('provenance.api', return_value=dict(total_count=0, workflow_runs=[])):
            sites, closed, accepted, failed = pub.reconcile(HEAD, {}, old, set())
        self.assertEqual((sites, closed, accepted, failed), ({'0': old['0']}, {'2'}, [], []))
        desired = self.stage(sites, closed, live, live)
        self.assertNotIn('2', sites)
        with patch('publish.fetch', return_value=desired), \
                patch('publish.current_unpinned', return_value=(MAIN, {'2': pull(2)})), \
                patch('publish.listing', return_value=[]), patch('publish.api') as api, \
                patch.dict(os.environ, RESULT='failure', DEPLOY='yes'):
            with self.assertRaisesRegex(ValueError, 'deployment failed'):
                pub.report()
            message = api.call_args.kwargs['body']
            self.assertIn('Stale', message)
            self.assertIn('Last HTTP-confirmed head `'+HEAD, message)
            self.assertNotIn('removed', message)
        self.assertEqual(snapshot.baseline(desired), (old, set(), live))

    def test_independent_status(self):
        pr = pull(2)
        with patch('publish.listing', return_value=[]), patch('publish.api') as api:
            pub.notify({'2': pr}, {'2': site('2')}, set(), ['2'], 'Ready', MAIN)
            body = api.call_args.kwargs['body']
        bot = dict(id=12, user=dict(login='github-actions[bot]'), body=body)
        human = dict(id=13, user=dict(login='owner'), body=body)
        for head, main, expected in [(HEAD, MAIN, False), ('d'*40, MAIN, True), (HEAD, 'e'*40, True)]:
            pr['head']['sha'] = head
            with patch('publish.listing', return_value=[human, bot]), \
                    patch('publish.api', side_effect=[pr, dict(object=dict(sha=main)), {}]) as api, \
                    patch.dict(os.environ, PR_NUMBER='2'), patch('sys.argv', ['publish.py','invalidate']):
                pub.run()
                self.assertEqual(api.call_count, 3 if expected else 2)
                if expected:
                    self.assertEqual(api.call_args.args, ('issues/comments/12', 'PATCH'))
                    result = api.call_args.kwargs['body']
                    self.assertIn('Stale', result)
                    self.assertNotIn('· Ready**', result)
                    self.assertIn(main, result)
                    self.assertIn(head, result)

    def test_real_zip_and_api_reconcile_across_targets(self):
        # Only network boundaries are simulated. Exercise run/job/ZIP validation,
        # per-target isolation, real Git storage and successful retry.
        path = Path(ci.PATH)
        path.parent.mkdir(parents=True)
        path.write_bytes(b'workflow')
        blob = snapshot.git('hash-object', ci.PATH).decode().strip()
        previous = {'0': site('0', MAIN), '2': site('2', 'd'*40)}
        tip = self.stage(previous, set())
        self.live.add(tip)
        prs = {'2': pull(2), '3': pull(3)}
        prs['3']['head']['ref'] = 'task-003-test'
        os.environ['ALLOWED'] += ' task-003-test'
        data = {i: archive(site(str(i), MAIN if not i else HEAD)[1].items()) for i in (0, 2, 3)}
        def github(route):
            if route.startswith('actions/workflows/'):
                i = 0 if 'branch=main' in route else 3 if 'branch=task-003-test' in route else 2
                pr = prs.get(str(i))
                run = dict(id=100+i, repository=dict(id=ci.RID), head_repository=dict(id=ci.RID),
                           workflow_id=ci.CI, path=ci.PATH, head_branch=pr['head']['ref'] if i else 'main',
                           head_sha=HEAD if i else MAIN, event='pull_request' if i else 'push',
                           pull_requests=[pr] if i else [], run_number=7, run_attempt=1,
                           status='completed', conclusion='success')
                return dict(total_count=1, workflow_runs=[run])
            if route.startswith('actions/runs/'):
                rid = int(route.split('/')[2])
                i = rid-100
                sha = HEAD if i else MAIN
                if '/jobs' in route:
                    jobs = [dict(run_id=rid, run_attempt=1, head_sha=sha, name=name,
                                 conclusion='success', steps=[dict(name=step, conclusion='success')])
                            for name, step in [('verify', 'Tested '+('c'*40 if i else MAIN)),
                                               ('static', 'Built '+sha)]]
                    return dict(total_count=2, jobs=jobs)
                source = dict(id=rid, repository_id=ci.RID, head_repository_id=ci.RID, head_sha=sha)
                artifact = dict(id=rid, name=f'static-{rid}-1', expired=False, workflow_run=source,
                                size_in_bytes=len(data[i]), digest=digest(data[i]))
                return dict(total_count=1, artifacts=[artifact])
            if route.startswith('git/commits/'):
                return dict(parents=[dict(sha=MAIN), dict(sha=HEAD)])
            if route.startswith('compare/'):
                return dict(behind_by=0)
            if route.startswith('contents/'):
                return dict(sha=blob)
            self.fail(route)

        good = data[2]
        with patch('provenance.api', side_effect=github), \
                patch('provenance.download', side_effect=lambda aid: data[aid-100]):
            for bad in (b'not zip', good.replace(b'never execute', b'corrupt bytes')):
                data[2] = bad
                sites, closed, accepted, failed = pub.reconcile(MAIN, prs, previous, set())
                self.assertEqual((accepted, failed), (['0', '3'], ['2']))
                self.assertEqual(sites['2'], previous['2'])
                self.assertEqual(sites['3'][1], site('3')[1])
            desired = self.stage(sites, closed, tip, tip)
            self.assertEqual(snapshot.baseline(desired)[0], previous)
            data[2] = good
            sites, closed, accepted, failed = pub.reconcile(MAIN, prs, previous, set())
            self.assertFalse(failed)
            retry = self.stage(sites, closed, desired, tip)
            self.live.add(retry)
            self.assertEqual(snapshot.baseline(retry)[0]['2'][1], site('2')[1])

    def test_pending_cleanup_is_not_a_confirmation(self):
        tip = self.stage({'0': site('0', MAIN), '2': site('2')}, {'3'})
        self.assertEqual(snapshot.baseline(tip), ({}, set(), ''))
        with patch('publish.api', return_value=dict(pull(2), state='closed')) as api:
            self.assertEqual(pub.pending_cleanup(tip, '', {}, {'3': pull(3)}), {'2'})
            api.assert_called_once_with('pulls/2')
        with patch('publish.api', return_value=pull(2)):
            self.assertEqual(pub.pending_cleanup(tip, '', {}, {'3': pull(3)}), set())

    def test_delayed_invalidator_preserves_new_ready(self):
        old = pull(2)
        old['head']['sha'] = 'd'*40
        prs = {'2': pull(2)}
        comments, writes = [], []

        def github(path, method='GET', **fields):
            if path == 'pulls/2':
                return prs['2']
            self.assertIn((path, method), [('issues/2/comments', 'POST'),
                                           ('issues/comments/12', 'PATCH')])
            writes.append(fields['body'])
            comments[:] = [dict(id=12, user=dict(login='github-actions[bot]'), body=fields['body'])]

        def publish_before_patch():
            # A was read, B is current. Finish B's report before the outer
            # invalidator resumes, including the publisher's own final recheck.
            with patch('publish._current_main', return_value=MAIN):
                pub.report()
            self.assertIn('· Ready**', writes[-1])
            self.assertIn('Last HTTP-confirmed head `'+HEAD, writes[-1])
            return MAIN

        verified = (HEAD, dict(closed=[]), {'2': site('2')}, ['2'])
        with patch('publish.listing', side_effect=lambda path: list(comments)), \
                patch('publish.api', side_effect=github), \
                patch('publish.guard', return_value=verified), \
                patch('publish.http_check') as http, patch('publish.confirmed', return_value=True), \
                patch('publish.current', return_value=(MAIN, prs)), \
                patch.dict(os.environ, RESULT='success', FAILED='[]', REFS=pub.watch(MAIN, prs)), \
                patch('publish._current_main', side_effect=publish_before_patch):
            pub.comment('2', old, site('2', 'd'*40)[0], 'CI successful · Ready', MAIN)
            pub.invalidate('2')
            http.assert_called_once()
            self.assertIn('· Ready**', comments[0]['body'])
            self.assertEqual(len(writes), 2)
