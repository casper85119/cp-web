"""Strict static-file format shared by read-only CI and trusted publication."""
import hashlib
import io
import json
import os
from pathlib import Path
import re
import stat
import zipfile
import zlib
import struct

LIMIT = 32 * 1024 * 1024
MANIFEST = 'publication.json'


def require(condition, message='invalid publication data'):
    if not condition:
        raise ValueError(message)


def digest(data):
    return 'sha256:' + hashlib.sha256(data).hexdigest()


def prefix(number):
    require(re.fullmatch(r'0|[1-9][0-9]{0,9}', number))
    return '' if number == '0' else f'previews/pr-{number}/'


def validate_names(entries, snapshot=False):
    paths = {}
    size = 0
    for name, length in entries:
        parts = name.split('/')
        require(len(name) <= 240 and len(parts) <= 12)
        if not snapshot:
            require(parts[0].lower() not in ('previews', MANIFEST, 'cname', '404.html'))
        for i, part in enumerate(parts):
            require(re.fullmatch(r'[A-Za-z0-9_-][A-Za-z0-9_.-]*', part) and not part.endswith('.'))
            key = '/'.join(parts[:i+1])
            directory = i < len(parts)-1
            previous = paths.setdefault(key.lower(), (key, directory))
            require(previous == (key, directory))
            if not directory:
                paths[key.lower()] = None
        size += length
        require(length <= LIMIT and size <= LIMIT * (12 if snapshot else 1))
        require(len(paths) <= (12000 if snapshot else 1000))


def read_tree(root, snapshot=False):
    current = root
    for path in (current, *current.parents):
        require(not path.is_symlink())
    require(root.is_dir())
    entries = []
    for path in root.rglob('*'):
        info = path.lstat()
        if stat.S_ISDIR(info.st_mode):
            continue
        require(stat.S_ISREG(info.st_mode) and info.st_nlink == 1)
        entries.append((path.relative_to(root).as_posix(), info.st_size))
    validate_names(entries, snapshot)
    return {name: (root/name).read_bytes() for name, _ in entries}


def unpack(data, expected):
    require(len(data) <= LIMIT and digest(data) == expected, 'artifact digest mismatch')
    try:
        return read_zip(data)
    except (zipfile.BadZipFile, zipfile.LargeZipFile, zlib.error, struct.error,
            EOFError, NotImplementedError, RuntimeError, OverflowError) as error:
        raise ValueError('invalid static archive') from error


def read_zip(data):
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        entries = archive.infolist()
        validate_names((item.orig_filename, item.file_size) for item in entries)
        for item in entries:
            mode = item.external_attr >> 16
            require(item.orig_filename == item.filename and not item.extra)
            require(stat.S_IFMT(mode) in (0, stat.S_IFREG) and not item.external_attr & 0x410)
            require(item.compress_type in (0, 8) and not item.flag_bits & 1)
        # No filesystem extraction, link interpretation or permissions from ZIP.
        return {item.filename: archive.read(item) for item in entries}


def validate_site(files, number, sha):
    validate_names((name, len(data)) for name, data in files.items())
    require(re.fullmatch('[0-9a-f]{40}', sha))
    require(json.loads(files['version.json']) == {'pr': number, 'sha': sha})
    base = '/cp-web/' + prefix(number)
    urls = re.findall(r'(?:src|href)="([^"]+)"', files['index.html'].decode())
    for url in urls:
        if url != 'data:,':
            require(url.startswith(base) and files.get(url[len(base):]))
    for ext in ('.js', '.css'):
        require(any(url.startswith(base+'assets/') and url.endswith(ext) for url in urls))


def write_tree(root, files):
    validate_names(((k, len(v)) for k, v in files.items()), True)
    root.mkdir()
    for name, data in files.items():
        dest = root/name
        require(dest.resolve().is_relative_to(root.resolve()))
        dest.parent.mkdir(parents=True, exist_ok=True)
        with dest.open('xb') as output:
            output.write(data)
    require(read_tree(root, True) == files)


if __name__ == '__main__':
    validate_site(read_tree(Path('apps/web/dist')), os.environ['CP_PR'], os.environ['CP_SHA'])
