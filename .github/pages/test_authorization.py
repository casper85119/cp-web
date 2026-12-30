import os
from pathlib import Path
import unittest
from unittest.mock import patch

import provenance as ci
import publish as pub
from test_pages import BRANCH, MAIN, pull, site


class Authorization(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.dict(os.environ, clear=True))
        self.pr = pull()
        self.prs = {'20': self.pr}
        self.sites = {'20': site('20')}

    def test_allowlist_defaults_and_exact_tokens(self):
        for mode in (None, '', 'allowlist'):
            if mode is not None:
                os.environ['PAGES_AUTH_MODE'] = mode
            os.environ['ALLOWED'] = 'task-test-extra'
            self.pr['head']['ref'] = 'task-test'
            self.assertIs(ci.trusted(self.pr), False)
            os.environ['ALLOWED'] = 'other\ttask-test\ntask--bad'
            self.assertIs(ci.trusted(self.pr), True)
            self.pr['head']['ref'] = 'task--bad'
            self.assertIs(ci.trusted(self.pr), False)
            os.environ['ALLOWED'] = ' '
            self.assertIs(ci.trusted(pull()), False)

    def test_pattern_ignores_list(self):
        os.environ['PAGES_AUTH_MODE'] = 'task-pattern'
        good = ['task-013-property-editor', 'task-012a-box-selection',
                'task-infra-002-preview-authorization', 'task-000-1']
        bad = ['task-test', 'task-013', 'spec/task-013', 'feature/x', 'main', 'gh-pages',
               'task-０１３-x', 'task-012ab-x', 'task-013--x', 'task-013-x-', 'task-013-X',
               'task-013-x/y', 'task-013-x\n', ' task-013-x', 'task-013-x ',
               'task-infra-002a-x', 'task-01-x', 'task-0000-x', 'task-013-x--y']
        for allowed in (None, '', ' ', 'unrelated', ' '.join(bad)):
            if allowed is not None:
                os.environ['ALLOWED'] = allowed
            for name in good + bad:
                with self.subTest(name=name, allowed=allowed):
                    self.pr['head']['ref'] = name
                    self.assertIs(ci.trusted(self.pr), name in good)

    def test_invalid_mode_diagnostic(self):
        os.environ['ALLOWED'] = BRANCH
        for mode in (' ', 'Allowlist', 'TASK-PATTERN', ' allowlist', 'task-pattern ',
                     'unknown\n::error::injected'):
            os.environ['PAGES_AUTH_MODE'] = mode
            with patch('builtins.print') as log:
                self.assertIs(ci.trusted(self.pr), False)
                log.assert_called_once_with('::warning::Invalid PAGES_AUTH_MODE. Preview authorization denied.')

    def test_pr_boundaries(self):
        os.environ['PAGES_AUTH_MODE'] = 'task-pattern'
        for side in ('head', 'base'):
            for repo in (None, {}, {'id': 1}):
                pr = pull()
                pr[side]['repo'] = repo
                self.assertIs(ci.trusted(pr), False)
            del pr[side]['repo']
            self.assertIs(ci.trusted(pr), False)
        self.pr['base']['ref'] = 'other'
        for pr in (self.pr, dict(pull(), state='closed')):
            with self.assertRaises(ValueError):
                ci.target(MAIN, pr)

    def test_guard_rechecks_eligibility_and_refs(self):
        os.environ.update(PAGES_AUTH_MODE='task-pattern', SNAPSHOT=MAIN,
                          ACCEPTED='["20"]')
        os.environ['REFS'] = pub.watch(MAIN, self.prs)
        manifest = dict(sites={'20': self.sites['20'][0]}, closed=[])
        with patch('publish.fetch', return_value=MAIN), \
                patch('publish.load', return_value=(manifest, self.sites)), \
                patch('publish.current', return_value=(MAIN, self.prs)), \
                patch('publish.identity', return_value=dict(pr='20')) as identity:
            pub.guard()
            identity.assert_called_once_with(ci.target(MAIN, self.pr))
            for side, key, value in [('head', 'repo', None), ('head', 'sha', MAIN),
                                     ('head', 'ref', 'task-013-new'), ('base', 'sha', 'c'*40)]:
                with patch.dict(self.pr[side], {key: value}), self.assertRaisesRegex(ValueError, 'refs changed'):
                    pub.guard()

    def test_production_and_cleanup(self):
        for mode in ('allowlist', 'task-pattern', 'invalid'):
            os.environ['PAGES_AUTH_MODE'] = mode
            with patch('publish.api', return_value=dict(state='closed', merged=True)), \
                    patch('publish.candidate', return_value=site('0', MAIN)) as candidate:
                sites, closed, accepted, failed = pub.reconcile(MAIN, {}, self.sites, set())
                candidate.assert_called_once_with(ci.target(MAIN), None)
                self.assertEqual((set(sites), closed, accepted, failed), ({'0'}, {'20'}, ['0'], []))

    def test_rollback_retains_site_and_revokes_ready(self):
        os.environ['PAGES_AUTH_MODE'] = 'task-pattern'
        with patch('publish.candidate', return_value=site('0', MAIN)):
            self.assertIn('20', pub.reconcile(MAIN, self.prs, {}, {'20'})[2])
            os.environ.update(PAGES_AUTH_MODE='allowlist', ALLOWED=BRANCH+'-extra')
            sites, closed, accepted, _ = pub.reconcile(MAIN, self.prs, self.sites, {'20'})
            self.assertEqual((sites['20'], closed, accepted), (self.sites['20'], set(), ['0']))
        with patch('publish.comment') as comment:
            pub.notify(self.prs, sites, closed, ['20'], 'Ready', MAIN)
            self.assertTrue(comment.call_args.args[3].startswith('Stale'))
        body = '**Preview #20 · CI successful · Ready**\n'+pub.refs_line(self.pr, MAIN)
        with patch('publish.bot_comment', return_value=[dict(id=3, body=body)]), \
                patch('publish._current_main', return_value=MAIN), patch('publish.api', return_value=self.pr) as api:
            pub.invalidate('20')
            self.assertIn('Stale', api.call_args.kwargs['body'])
        os.environ['ALLOWED'] = BRANCH
        self.assertTrue(ci.trusted(self.pr))

    def test_invalid_mode_report(self):
        os.environ.update(PAGES_AUTH_MODE='invalid', RESULT='success', FAILED='[]')
        os.environ['REFS'] = pub.watch(MAIN, self.prs)
        with patch('publish.guard', return_value=(MAIN, {'closed': []}, self.sites, [])) as guard, \
                patch('publish.http_check'), patch('publish.confirmed', return_value=True), \
                patch('publish.current', return_value=(MAIN, self.prs)), patch('publish.comment') as comment:
            pub.report()
            self.assertEqual(guard.call_count, 2)
            self.assertTrue(comment.call_args.args[3].startswith('Stale'))

    def test_workflow_env(self):
        for name, indent in [('deploy', 2), ('preview-status', 10)]:
            source = (Path(__file__).parents[1]/'workflows'/(name+'.yml')).read_text()
            self.assertIn(' '*indent+'PAGES_AUTH_MODE: ${{ vars.PAGES_AUTH_MODE }}\n'
                          +' '*indent+'ALLOWED: ${{ vars.PAGES_TASK_BRANCHES }}', source)
            self.assertIn("vars.PAGES_ACTIVATED == 'true'", source)
