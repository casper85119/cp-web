"""Exercise the same Bash pipeline as CI without downloading packages."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT/'tests'))
from check_evidence import check_install


class InstallEvidence(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.folder = self.root/'browser-evidence/install'

    def invoke(self, job, *args):
        env = dict(os.environ, GITHUB_JOB=job, GITHUB_RUN_ID='123', GITHUB_RUN_ATTEMPT='2',
                   GITHUB_SHA='a'*40, CP_HEAD='b'*40, CP_BASE='c'*40, RUNNER_ARCH='X64',
                   PRIVATE_VALUE='not-for-artifacts')
        return subprocess.run(['bash', ROOT/'tests/install-evidence.sh', *args],
                              cwd=self.root, env=env, capture_output=True, text=True)

    def test_failure_before_runner(self):
        for job in ('browser', 'static'):
            self.assertEqual(self.invoke(job, 'init').returncode, 0)
            self.assertIn('job='+job, (self.folder/'context.log').read_text())
            for stage in ('npm', 'pip', 'chromium'):
                with self.subTest(job=job, stage=stage):
                    result = self.invoke(job, stage, 'bash', '-c',
                                         'echo problem >&2; echo https://example.org/?sig=private; '
                                         'echo token=hidden; exit 37')
                    self.assertEqual(result.returncode, 37, result.stderr)
                    log = (self.folder/(stage+'.log')).read_text()
                    self.assertIn('problem', log)
                    self.assertIn('stage='+stage+' exit=37', log)
                    self.assertNotIn('private', log)
                    self.assertNotIn('hidden', log)
            self.assertEqual(self.invoke(job, 'summary', 'python=failure', 'pip=skipped').returncode, 0)
            with self.assertRaises(ValueError):
                check_install(self.folder)
            self.assertFalse(any('not-for-artifacts' in f.read_text() for f in self.folder.iterdir()))

    def test_success_requires_all_logs(self):
        self.invoke('browser', 'init').check_returncode()
        for stage in ('npm', 'pip', 'chromium'):
            self.invoke('browser', stage, 'echo', 'ok').check_returncode()
        self.invoke('browser', 'summary', 'node=success', 'npm=success', 'python=success',
                    'pip=success', 'chromium=success').check_returncode()
        check_install(self.folder)
        log = self.folder/'chromium.log'
        log.write_text('stage=chromium exit=1\n')
        with self.assertRaises(ValueError):
            check_install(self.folder)
        log.unlink()
        with self.assertRaises(FileNotFoundError):
            check_install(self.folder)

    def test_both_jobs(self):
        source = (ROOT/'.github/workflows/ci.yml').read_text()
        browser, static = source.split('  browser:\n')[1].split('  static:\n')
        for job in (browser, static):
            self.assertEqual([line.strip() for line in job.splitlines() if line.strip().startswith("runs-on:")],
                             ["runs-on: ubuntu-24.04"])
            steps = ['install-evidence.sh init', 'actions/setup-node', 'install-evidence.sh npm npm ci',
                     'actions/setup-python', 'install-evidence.sh pip python3 -m pip',
                     'install-evidence.sh chromium python3 -m playwright install --with-deps chromium --only-shell',
                     'Record setup outcomes\n        if: always()', 'tests/check_evidence.py',
                     'evidence\n        if: always()\n        uses: actions/upload-artifact', ' tested ']
            indexes = [job.index(step) for step in steps]
            self.assertEqual(indexes, sorted(indexes))
            self.assertIn('path: browser-evidence/', job)
            self.assertIn('if-no-files-found: error', job)
