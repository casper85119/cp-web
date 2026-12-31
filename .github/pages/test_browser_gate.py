"""Trusted job identities, historical snapshots and local runner failure paths."""
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

import provenance as ci
from test_pages import MAIN, HEAD, MERGE, successful_jobs, site

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT/'tests'))
import browser_runner as runner
from check_evidence import check


class BrowserGate(unittest.TestCase):
    def setUp(self):
        self.jobs = successful_jobs(5, MAIN, MAIN)
        self.ref = ci.target(MAIN)
        self.enterContext(patch('provenance.latest', return_value=dict(id=5, run_attempt=1, run_number=3)))
        self.api = self.enterContext(patch('provenance.api'))
        self.api.return_value = dict(total_count=3, jobs=self.jobs)

    def test_main(self):
        record = ci.identity(self.ref)
        self.assertEqual((record['tested'], record['built']), (MAIN, MAIN))
        self.api.assert_called_once_with('actions/runs/5/attempts/1/jobs?per_page=100')

    def test_exact_set_and_history(self):
        verify, browser, static = self.jobs
        for rows in ([verify, static], [verify, browser, static, browser], [verify, verify, static],
                     [verify, dict(browser, name='other'), static]):
            for count in (len(rows), 3):
                self.api.return_value = dict(total_count=count, jobs=rows)
                with self.subTest(count=count, rows=len(rows)), self.assertRaises(ValueError):
                    ci.candidate(self.ref, site('0', MAIN)[0])
        for count in (2, 4, 3.0):
            self.api.return_value = dict(total_count=count, jobs=self.jobs)
            with self.assertRaises(ValueError):
                ci.identity(self.ref)

    def test_job_fields(self):
        for job in self.jobs:
            for field, bad in [('run_id', 6), ('run_attempt', 2), ('run_attempt', True),
                               ('head_sha', HEAD), ('status', 'queued'),
                               ('conclusion', 'skipped'), ('conclusion', 'cancelled'),
                               ('conclusion', 'failure')]:
                with self.subTest(name=job['name'], field=field, bad=bad), \
                        patch.dict(job, {field: bad}), self.assertRaises(ValueError):
                    ci.identity(self.ref)

    def test_markers(self):
        for job in self.jobs:
            for step in job['steps']:
                rest = [s for s in job['steps'] if s != step]
                wrong = dict(step, name=step['name'].replace(MAIN, HEAD))
                for changes in ([], [step, step], [wrong], [step, wrong], [dict(step, status='queued')],
                                [dict(step, name=step['name']+'!')], [dict(step, conclusion='failure')],
                                [dict(step, conclusion='cancelled')], [dict(step, conclusion='skipped')],
                                [step, dict(step, conclusion='skipped')]):
                    with self.subTest(step=step, changes=changes), patch.dict(job, steps=rest+changes), \
                            self.assertRaises(ValueError):
                        ci.identity(self.ref)
        self.api.return_value = dict(total_count=3, jobs=successful_jobs(5, MAIN, MERGE))
        with self.assertRaises(ValueError):
            ci.identity(self.ref)


class Runner(unittest.TestCase):
    def test_manifest(self):
        self.assertEqual(runner.CASES, ('editor', 'property', 'pins', 'pins-recovery',
                                        'quick-controls', 'filter', 'create'))
        self.assertEqual(len(runner.scripts(runner.CASES)), 7)
        for names in ((), ('missing',)):
            with self.assertRaises(ValueError):
                runner.scripts(names)

    def test_server_exit(self):
        with tempfile.TemporaryDirectory() as tmp, patch('browser_runner.process') as proc:
            proc.return_value.__enter__.return_value.poll.return_value = 1
            with self.assertRaisesRegex(RuntimeError, 'readiness'), runner.vite(Path(tmp)):
                self.fail('unexpected readiness')
            proc.return_value.__exit__.assert_called_once()

    def test_missing_evidence_and_process_failure(self):
        with tempfile.TemporaryDirectory() as tmp:
            for name, script in [('empty', 'pass'), ('failure', 'raise ValueError()')]:
                path = Path(tmp)/(name+'.py')
                path.write_text(script)
                result = {}
                with patch('builtins.print'):
                    runner.run_case(path, Path(tmp), '', result)
                self.assertEqual(result['status'], 'failed')
                self.assertIn('traceback', result)

    def test_incomplete_report(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            (folder/'report.json').write_text('{"results":{}}')
            for smoke in (False, True):
                with self.assertRaisesRegex(ValueError, 'Incomplete report'):
                    check(folder, smoke)

    def test_ci_contract(self):
        source = (ROOT/ci.PATH).read_text()
        self.assertIn('needs: [verify, browser]', source)
        self.assertIn('permissions:\n  contents: read', source)
        self.assertEqual(source.count('persist-credentials: false'), 3)
        for line in source.splitlines():
            if 'uses:' in line:
                self.assertRegex(line, r'uses: actions/[a-z-]+@[a-f0-9]{40}( |$)')
        for banned in ('secrets.', 'pull_request_target', 'continue-on-error', 'write'):
            self.assertNotIn(banned, source.replace('overwrite: false', ''))
        steps = ['npm run test:browser', 'Check browser evidence', 'Upload browser evidence',
                 'Browser tested', 'Built ', 'site_files.py', '--smoke', 'Check smoke evidence',
                 'Upload smoke evidence', 'Smoke tested', 'path: apps/web/dist']
        positions = [source.index(step) for step in steps]
        self.assertEqual(positions, sorted(positions))
