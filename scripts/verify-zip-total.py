"""Independently verify synthetic cumulative-ZIP browser outputs (stdlib only).

This reads local test output; it never uploads books or changes product limits.
Use --engine chromium for the complete development run, omit it for three engines.
"""

from argparse import ArgumentParser
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import base64
import json
import struct
import subprocess
import xml.etree.ElementTree as ET
import zlib


if not __debug__:
    raise RuntimeError('Run this verifier without -O/PYTHONOPTIMIZE; validation checks must not be disabled.')


TOTAL = 134_217_728
ASSETS = [f'OPS/Images/total-{index}.png' for index in range(1, 7)]
PIXEL = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGPQzXP7DwADjgHhloKFrwAAAABJRU5ErkJggg==')
NS = {'o': 'http://www.idpf.org/2007/opf'}


def digest(data):
    return sha256(data).hexdigest()


@lru_cache(maxsize=3)
def png(length):
    text = bytearray(length - len(PIXEL) - 12)
    text[:10] = b'Synthetic\0'
    seed = 0x1211
    for index in range(10, len(text)):
        seed = (seed * 1664525 + 1013904223) & 0xffffffff
        text[index] = 65 + ((seed >> 16) & 3)
    chunk = b'tEXt' + text
    data = PIXEL[:-12] + struct.pack('>I', len(text)) + chunk + struct.pack('>I', zlib.crc32(chunk)) + PIXEL[-12:]
    offset, types = 8, []
    while offset < len(data):
        size = struct.unpack_from('>I', data, offset)[0]
        kind, value = data[offset + 4:offset + 8], data[offset + 8:offset + size + 8]
        assert zlib.crc32(data[offset + 4:offset + size + 8]) == struct.unpack_from('>I', data, offset + size + 8)[0]
        if kind == b'IHDR':
            assert struct.unpack_from('>II', value) == (1, 1)
        if kind == b'IDAT':
            assert zlib.decompress(value) == bytes([0, 45, 110, 70, 255])
        types.append(kind)
        offset += size + 12
    assert offset == len(data) and types == [b'IHDR', b'IDAT', b'tEXt', b'IEND']
    return data


def xhtml(title, body, css='../Styles/book.css'):
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n'
            '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="zh-CN">\n'
            f'<head><title>{title}</title><link rel="stylesheet" href="{css}" /></head>\n'
            f'<body>{body}</body></html>').encode()


SOURCE = xhtml('第一章', '<h1 id="start">第一章 · 书内资源</h1><p id="zip-total" class="accent">ZIP 累计解压边界原文。</p>'
               '<p>这里的修改只影响这一个文件。</p><img src="../Images/pixel.png" alt="测试图片" />'
               '<p><a href="two.xhtml#second">前往第二章</a></p>').replace(b'\n', b'\r\n')
EDITED = SOURCE.replace('ZIP 累计解压边界原文。'.encode(), 'ZIP 累计解压边界新文。'.encode(), 1)
BASE_OPF = ('<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="zh-CN">'
            '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:uuid:8fdc3639-d7b8-4a98-83ad-1a1979db9fc0</dc:identifier>'
            '<dc:title>页间示例</dc:title><dc:language>zh-CN</dc:language><meta property="dcterms:modified">2026-09-30T00:00:00Z</meta></metadata>'
            '<manifest><item id="two" href="Text/two.xhtml" media-type="application/xhtml+xml"/>'
            '<item id="one" href="Text/one.xhtml" media-type="application/xhtml+xml"/>'
            '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>'
            '<item id="css" href="Styles/book.css" media-type="text/css"/><item id="type" href="Styles/parts/type.css" media-type="text/css"/>'
            '<item id="img" href="Images/pixel.png" media-type="image/png"/></manifest><spine><itemref idref="one"/><itemref idref="two"/></spine></package>')
TOTAL_OPF = BASE_OPF.replace('<dc:title>页间示例</dc:title>', '<dc:title>ZIP 累计解压边界合成书籍</dc:title>').replace(
    '</manifest>', ''.join(f'<item id="total-{index + 1}" href="{name[4:]}" media-type="image/png"/>' for index, name in enumerate(ASSETS)) + '</manifest>')
SMALL = {
    'mimetype': b'application/epub+zip',
    'META-INF/container.xml': b'<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="OPS/book.opf" media-type="application/oebps-package+xml" /></rootfiles></container>',
    'OPS/Text/one.xhtml': SOURCE,
    'OPS/Text/two.xhtml': xhtml('第二章', '<h1 id="second">第二章 · 保留原文</h1><p>第二章的原始文字。</p><p><a href="one.xhtml#start">返回第一章</a></p>'),
    'OPS/nav.xhtml': xhtml('目录', '<nav epub:type="toc" id="toc"><h1>目录</h1><ol><li><a href="Text/one.xhtml#start">第一章</a></li><li><a href="Text/two.xhtml#second">第二章</a></li></ol></nav>', 'Styles/book.css'),
    'OPS/Styles/book.css': b'@import "parts/type.css"; .accent { color: rgb(45, 110, 70); } body { background-image: url("../Images/pixel.png"); background-repeat: no-repeat; }',
    'OPS/Styles/parts/type.css': b'body { font-size: 18px; } h1 { letter-spacing: 1px; }',
    'OPS/Images/pixel.png': PIXEL,
}


def inflate(raw, info):
    offset = info.header_offset
    assert struct.unpack_from('<I', raw, offset)[0] == 0x04034b50
    assert struct.unpack_from('<H', raw, offset + 8)[0] == info.compress_type == 8
    flags = struct.unpack_from('<H', raw, offset + 6)[0]
    if not flags & 8:
        assert struct.unpack_from('<III', raw, offset + 14) == (info.CRC, info.compress_size, info.file_size)
    name, extra = struct.unpack_from('<HH', raw, offset + 26)
    assert raw[offset + 30:offset + 30 + name].decode() == info.filename
    start = offset + 30 + name + extra
    decoder = zlib.decompressobj(-15)
    value = decoder.decompress(raw[start:start + info.compress_size]) + decoder.flush()
    assert decoder.eof and not decoder.unused_data and not decoder.unconsumed_tail
    assert zlib.crc32(value) == info.CRC
    return value


def validate(path, source, extra=None):
    raw = path.read_bytes()
    assert len(raw) < 67_108_864
    end = raw.rfind(b'PK\x05\x06')
    assert end + 22 == len(raw) and struct.unpack_from('<H', raw, end + 20)[0] == 0
    expected = {**SMALL, 'OPS/book.opf': (BASE_OPF if extra is None else TOTAL_OPF).encode(), 'OPS/Text/one.xhtml': source}
    with ZipFile(path) as archive:
        infos = archive.infolist()
        assert len(infos) == (9 if extra is None else 15) and not any(info.is_dir() for info in infos)
        assert set(archive.namelist()) == set(expected) | (set(ASSETS) if extra is not None else set())
        assert infos[0].filename == 'mimetype' and infos[0].compress_type == 0 and archive.testzip() is None
        for name, value in expected.items():
            assert archive.read(name) == value, (path, name)
        assert source.count(b'\r\n') == 4
        opf = ET.fromstring(expected['OPS/book.opf'])
        assert len(opf.find('o:manifest', NS)) == (6 if extra is None else 12)
        assert [item.get('idref') for item in opf.find('o:spine', NS)] == ['one', 'two']
        if extra is not None:
            assert sum(info.file_size for info in infos) == TOTAL + extra
            sizes = [23_068_672] * 5 + [18_871_161 + extra]
            for name, size in zip(ASSETS, sizes):
                info = archive.getinfo(name)
                assert info.file_size == size < 25_165_824 and 2 < size / info.compress_size < 10
                value = archive.read(name)
                assert value == png(size) and inflate(raw, info) == value


def verify_understated(original, damaged):
    before, after = original.read_bytes(), damaged.read_bytes()
    assert len(before) == len(after)
    with ZipFile(damaged) as archive:
        last = archive.getinfo(ASSETS[-1])
        assert sum(info.file_size for info in archive.infolist()) == TOTAL and last.file_size == 18_871_161
        end = len(after) - 22
        offset = struct.unpack_from('<I', after, end + 16)[0]
        for _ in range(15):
            name, extra, comment = struct.unpack_from('<HHH', after, offset + 28)
            next_offset = offset + 46 + name + extra + comment
            if next_offset == end:
                break
            offset = next_offset
        local_range = set(range(last.header_offset + 22, last.header_offset + 26))
        central_range = set(range(offset + 24, offset + 28))
        changed = {index for index, (a, b) in enumerate(zip(before, after)) if a != b}
        assert changed <= local_range | central_range and changed & local_range and changed & central_range
        # The payload and its original CRC are deliberately unchanged, not a valid ZIP.
        name, extra = struct.unpack_from('<HH', after, last.header_offset + 26)
        start = last.header_offset + 30 + name + extra
        decoder = zlib.decompressobj(-15)
        value = decoder.decompress(after[start:start + last.compress_size]) + decoder.flush()
        assert value == png(18_871_162) and len(value) == last.file_size + 1 and zlib.crc32(value) == last.CRC
        assert decoder.eof and not decoder.unused_data and not decoder.unconsumed_tail


def check_epub(path, jar):
    path = path.resolve(strict=True)
    output = path.with_name(path.stem + '-epubcheck.json')
    # Never let a previous successful JSON report stand in for this execution.
    # The temporary directory is ours, beside the local fixture; no old reports are deleted.
    with TemporaryDirectory(prefix='.epubcheck-', dir=path.parent) as directory:
        fresh = Path(directory) / 'report.json'
        # EPUBCheck 5.4.0 can incorrectly strip a shared textual cwd prefix from
        # an absolute sibling path. Run against this exact basename in its own
        # directory; keep the JAR/report absolute and do not change Python's cwd.
        result = subprocess.run(['java', '-jar', str(jar.resolve()), path.name, '--json', str(fresh)],
                                cwd=path.parent, capture_output=True, text=True, timeout=120)
        assert fresh.is_file(), (path, 'EPUBCheck did not produce a new report', result.returncode, result.stdout, result.stderr)
        text = fresh.read_text(encoding='utf-8')
        output.write_text(text, encoding='utf-8')
        report = json.loads(text)
    checker = report['checker']
    assert result.returncode == 0 and checker['checkerVersion'] == '5.4.0' and (
        checker['nFatal'], checker['nError'], checker['nWarning'], checker['nUsage']) == (0, 0, 0, 0), (path, checker, report.get('messages'), result.stdout, result.stderr)
    assert (path.parent / checker['path']).resolve(strict=True) == path and checker['filename'] == path.name, (path, checker)
    assert all(message['severity'].upper() not in {'FATAL', 'ERROR', 'WARNING', 'USAGE'} for message in report['messages']), (path, report['messages'])
    print(path.parent.name.rsplit('-', 1)[-1], path.name, 'EPUBCheck 5.4.0: zero fatal/error/warning')


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path)
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'])
    parser.add_argument('--epubcheck-jar', type=Path, help='Explicit EPUBCheck 5.4.0 JAR; omit for byte verification only (no checker claim).')
    args = parser.parse_args()
    engines = [args.engine] if args.engine else ['chromium', 'firefox', 'webkit']
    suffix = f'-{args.engine}' if args.engine else ''
    reports = sorted(args.directory.glob(f'zipTotalLimits-*{suffix}/zip-total-summary.json'))
    assert len(reports) == 3 * len(engines), len(reports)
    seen, complete_files = set(), []
    for report in reports:
        summary = json.loads(report.read_text())
        engine, kind = report.parent.name.rsplit('-', 1)[-1], summary['kind']
        assert engine in engines and kind in ['unchanged', 'edited', 'rejected'] and (engine, kind) not in seen
        seen.add((engine, kind))
        extra = int(kind == 'rejected')
        sizes = [23_068_672] * 5 + [18_871_161 + extra]
        assert summary['zipTotalByteLimit'] == TOTAL and summary['totalAssetPaths'] == ASSETS and summary['otherBytes'] == 3207
        assert summary['imageBytes'] == sizes and summary['imageSha256'] == [digest(png(size)) for size in sizes]
        assert summary['originalSourceSha256'] == digest(SOURCE)
        if kind != 'unchanged':
            assert summary['editedSourceSha256'] == digest(EDITED)
        name = {'unchanged': 'total-original-input.epub', 'edited': 'total-edited-input.epub', 'rejected': 'total-over-input.epub'}[kind]
        original = report.parent / name
        assert original.stat().st_size == summary['inputBytes'] and digest(original.read_bytes()) == summary['inputSha256']
        validate(original, SOURCE, extra)
        complete_files.append(original)
        if kind == 'rejected':
            damaged = report.parent / 'total-understated-input.epub'
            assert digest(damaged.read_bytes()) == summary['understatedInputSha256']
            verify_understated(original, damaged)
            exported = report.parent / 'retained-total-current-edited.epub'
            validate(exported, EDITED)
        else:
            name = 'total-unchanged.epub' if kind == 'unchanged' else 'total-restored-edited.epub'
            exported = report.parent / name
            validate(exported, SOURCE if kind == 'unchanged' else EDITED, 0)
        complete_files.append(exported)
        print(engine, kind, 'full byte reconstruction / PNG and ZIP CRC / DEFLATE EOF / OPF / CRLF verified')
    assert len(seen) == 3 * len(engines)
    print(f'{len(reports)} summaries / {len(reports)} exports / {2 * len(engines)} accepted and {len(engines)} rejected complete original inputs verified.')
    print('Size-only malformed negatives are separate; these are synthetic fixtures, not real books or memory benchmarks.')
    print('Source hashes:', digest(SOURCE), digest(EDITED))
    if args.epubcheck_jar:
        jar = args.epubcheck_jar.resolve(strict=True)
        with ThreadPoolExecutor(max_workers=3) as pool:
            list(pool.map(lambda path: check_epub(path, jar), complete_files))
        print(f'EPUBCheck 5.4.0 passed for {len(reports)} exports and {len(reports)} complete original inputs; malformed negatives excluded.')
    else:
        print('EPUBCheck was not run; specify --epubcheck-jar to validate all complete inputs/exports.')


if __name__ == '__main__':
    main()
