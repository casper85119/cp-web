"""Generated-only gh-pages history. Never check out or execute output branch files."""
import json
import os
import subprocess

from provenance import ROOT, api
from site_files import MANIFEST, digest, prefix, require, validate_names, validate_site, write_tree, read_tree

BRANCH = 'refs/heads/gh-pages'
CONTEXT = 'cp-web/verified-pages'


def git(*args, cwd=None, data=None):
    return subprocess.check_output(['git', *args], cwd=cwd, input=data)


def remote(*args):
    return git('-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential', *args)


def fetch():
    refs = remote('ls-remote', ROOT+'.git', BRANCH).split()
    if not refs:
        return ''
    remote('fetch', '--no-tags', ROOT+'.git', BRANCH)
    sha = git('rev-parse', 'FETCH_HEAD').decode().strip()
    require(sha == refs[0].decode(), 'branch moved, reconcile')
    return sha


def encode(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':')).encode()


def assemble(sites, closed, confirmed):
    require('0' in sites, 'bootstrap requires successful current main CI')
    files, records = {}, {}
    for number, (record, contents) in sites.items():
        require(record['pr'] == number)
        validate_site(contents, number, record['head'])
        files.update({prefix(number)+name: data for name, data in contents.items()})
        records[number] = record
    files[MANIFEST] = encode(dict(format='cp-web-v1', sites=records, closed=sorted(closed),
                                  previous=confirmed, files={k: digest(v) for k, v in files.items()}))
    validate_names(((k, len(v)) for k, v in files.items()), True)
    return files


def tree_files(sha):
    rows = git('ls-tree', '-rlz', sha).split(b'\0')[:-1]
    blobs = {}
    for row in rows:
        meta, name = row.decode('ascii').split('\t')
        mode, kind, oid, length = meta.split()
        require(mode == '100644' and kind == 'blob', 'unexpected gh-pages entry')
        blobs[name] = (oid, int(length))
    validate_names(((k, v[1]) for k, v in blobs.items()), True)
    return {k: git('cat-file', 'blob', v[0]) for k, v in blobs.items()}


def load(sha):
    files = tree_files(sha)
    return decode(files)


def decode(files):
    manifest = json.loads(files[MANIFEST])
    sites = {}
    for n, record in manifest['sites'].items():
        base = prefix(n)
        contents = {k[len(base):]: v for k, v in files.items() if k.startswith(base)
                    and k != MANIFEST and (base or not k.startswith('previews/'))}
        sites[n] = record, contents
    for n in manifest['closed']:
        require(prefix(n) and n not in sites)
    require(assemble(sites, manifest['closed'], manifest['previous']) == files,
            'unknown or modified gh-pages content')
    return manifest, sites


def confirmed(sha):
    if not sha:
        return False
    return any(s['context'] == CONTEXT and s['state'] == 'success'
               and s['creator']['login'] == 'github-actions[bot]'
               for s in api(f'commits/{sha}/statuses?per_page=100'))


def baseline(tip):
    if not tip:
        return {}, set(), ''
    manifest, desired = load(tip)
    closed = set(manifest['closed'])
    if confirmed(tip):
        return desired, closed, tip
    # A push may have succeeded without the Pages deployment ever reaching HTTP.
    last = manifest['previous']
    if not last:
        return {}, set(), ''
    require(confirmed(last))
    git('merge-base', '--is-ancestor', last, tip)
    prior, sites = load(last)
    return sites, set(prior['closed']), last


def stage(directory, files, tip):
    write_tree(directory, files)
    # Raw blobs bypass attributes, clean filters and autocrlf. Never touch the checkout index.
    index = bytearray()
    for name, data in files.items():
        oid = git('hash-object', '--no-filters', '-w', '--stdin', data=data).strip()
        index.extend(b'100644 ' + oid + b'\t' + name.encode('ascii') + b'\0')
    env = dict(os.environ, GIT_INDEX_FILE=str(directory.parent/'index'))
    subprocess.run(['git', 'read-tree', '--empty'], env=env, check=True)
    subprocess.run(['git', 'update-index', '-z', '--index-info'], input=index, env=env, check=True)
    tree = subprocess.check_output(['git', 'write-tree'], env=env, text=True).strip()
    sha = tip
    if not tip or git('rev-parse', tip+'^{tree}').decode().strip() != tree:
        parent = ['-p', tip] if tip else []
        sha = git('-c', 'user.name=github-actions[bot]', '-c',
                  'user.email=41898282+github-actions[bot]@users.noreply.github.com',
                  'commit-tree', tree, *parent, '-m', 'Reconcile Pages snapshot').decode().strip()
    require(tree_files(sha) == files == read_tree(directory, True), 'snapshot bytes differ')
    decode(files)
    return sha


def push(sha, tip):
    if sha != tip:
        remote('push', ROOT+'.git', sha+':'+BRANCH)
