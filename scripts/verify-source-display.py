"""Verify only the fixed synthetic source-display browser outputs, stdlib only.

This is not a general EPUB validator. It reconstructs expected bytes without
reading product modules or Node fixtures. Specify a JAR for actual EPUBCheck;
byte checks alone never claim a checker pass. Books/output are not uploaded.
"""

from argparse import ArgumentParser
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile
import runpy
import struct
import xml.etree.ElementTree as ET
import zlib

if not __debug__:
    raise RuntimeError('Run without -O/PYTHONOPTIMIZE; validation checks must not be disabled.')

shared = runpy.run_path(str(Path(__file__).with_name('verify-zip-total.py')))
FOLDS = '\r\n'.join(['<?xml version="1.0" encoding="UTF-8"?>', '<!DOCTYPE html>',
    '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="zh-CN">',
    '<head><title>源码折叠</title><link rel="stylesheet" href="../Styles/book.css" /></head>', '<body id="start">',
    '<section id="a">', '  <p id="first">甲😀乙原文。</p>', '  <p>保留甲。</p>', '</section>',
    '<section id="b">', '  <p>乙😀丙原文。</p>', '  <p>保留乙。</p>', '</section>',
    '<p id="outside">外部文字😀末尾。</p>', '<img src="../Images/pixel.png" alt="测试图片" />', '</body></html>']).encode()
SELECTION = shared['xhtml']('第一章', '<h1 id="start">第一章 · 书内资源</h1><p class="accent">甲😀乙原文。</p>'
    '<p>这里的修改只影响这一个文件。</p><img src="../Images/pixel.png" alt="测试图片" />'
    '<p><a href="two.xhtml#second">前往第二章</a></p>').replace(b'\n', b'\r\n')
SCENARIOS = {
    'folds': {'prefix': 'sourceFolds-', 'input': 'folds-input.epub', 'unchanged': 'folds-unchanged.epub', 'edited': 'folds-restored-edited.epub',
        'source': FOLDS, 'patch': FOLDS.replace('外部文字😀末尾。'.encode(), '保存后的外部文字😀。'.encode(), 1),
        'css': b'body {\r\n  font-size: 18px;\r\n}\r\np {\r\n  color: rgb(45, 110, 70);\r\n}', 'crlf': 15},
    'selection': {'prefix': 'sourceSelection-', 'input': 'selection-input.epub', 'unchanged': 'selection-unchanged.epub', 'edited': 'selection-restored-edited.epub',
        'source': SELECTION, 'patch': SELECTION.replace('甲😀乙原文。'.encode(), '甲😀乙新文。'.encode(), 1),
        'css': b'p {\r\n  color: rgb(45, 110, 70);\r\n}', 'crlf': 4},
}
# The line action uses the same synthetic book, not a new external sample.
SCENARIOS['line-selection'] = {**SCENARIOS['selection'], 'prefix': 'sourceLineSelection-',
    'input': 'line-selection-input.epub', 'unchanged': 'line-selection-unchanged.epub', 'edited': 'line-selection-restored-edited.epub'}
SCENARIOS['bom'] = {**SCENARIOS['selection'], 'prefix': 'sourceBom-',
    'input': 'bom-input.epub', 'unchanged': 'bom-unchanged.epub', 'edited': 'bom-restored-edited.epub', 'css-edited': 'bom-css-edited.epub',
    'source': b'\xef\xbb\xbf' + SELECTION, 'patch': b'\xef\xbb\xbf' + SCENARIOS['selection']['patch'],
    'css': b'\xef\xbb\xbf' + SCENARIOS['selection']['css'], 'css_patch': b'\xef\xbb\xbf' + SCENARIOS['selection']['css'].replace(b'70', b'71', 1)}
NAME_SOURCE = SELECTION.replace(b'</head>', b'<link rel="stylesheet" href="../../names.css" /><link rel="stylesheet" href="../../%EF%BB%BFnames.css" /></head>', 1)
NAME_CSS = { 'names.css': b'.accent { color: rgb(50, 60, 70); }', '\ufeffnames.css': b'.accent { color: rgb(70, 80, 90); }' }
SCENARIOS['zip-names'] = {**SCENARIOS['selection'], 'prefix': 'zipNameIdentity-',
    'input': 'zip-names-input.epub', 'unchanged': 'zip-names-unchanged.epub', 'edited': 'zip-names-edited.epub',
    'source': NAME_SOURCE, 'patch': NAME_SOURCE, 'extra': NAME_CSS,
    'extra_patch': {**NAME_CSS, '\ufeffnames.css': b'.accent { color: rgb(70, 80, 91); }'}, 'count': 11, 'manifest': 8,
    'opf': shared['BASE_OPF'].replace('</manifest>', '<item id="plain-name" href="../names.css" media-type="text/css"/>' +
        '<item id="prefix-name" href="../%EF%BB%BFnames.css" media-type="text/css"/></manifest>').encode()}
SCENARIOS['path-display'] = {**SCENARIOS['zip-names'], 'prefix': 'filePathVisibility-',
    'input': 'path-display-input.epub', 'unchanged': 'path-display-unchanged.epub', 'edited': 'path-display-edited.epub'}
SCENARIOS['path-copy'] = {**SCENARIOS['zip-names'], 'prefix': 'bookPathCopy-',
    'input': 'path-copy-input.epub', 'unchanged': 'path-copy-unchanged.epub', 'edited': 'path-copy-edited.epub'}
BODY_BATCH = '\r\n'.join(['<?xml version="1.0" encoding="UTF-8"?>', '<!DOCTYPE html>',
    '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="zh-CN">',
    '<head><title>批量正文</title><link rel="stylesheet" href="../Styles/book.css" /></head>',
    '<body id="batch-body" class="batch-book" lang="zh-CN" dir="rtl" style="font-size:20px; padding-left:41px; color:rgb(12,23,34)">' +
    '<h1 id="start">完整正文😀</h1><p id="batch-edit" class="accent" data-preview-content="true">批量原文😀</p>' +
    '<p id="batch-mixed">保留<strong>加粗</strong>与 &amp; 原文。</p>' +
    '<table><caption>保留表格</caption><tbody><tr><th>列</th><td>值</td></tr></tbody></table>' +
    '<img src="../Images/pixel.png" alt="测试图片" />' +
    '<p><a id="batch-link" href="two.xhtml#second">前往第二章</a></p></body></html>']).encode()
SCENARIOS['body-batch'] = {**SCENARIOS['selection'], 'prefix': 'previewBodyBatch-',
    'input': 'body-batch-input.epub', 'unchanged': 'body-batch-unchanged.epub', 'edited': 'body-batch-edited.epub',
    'source': BODY_BATCH, 'patch': BODY_BATCH.replace('批量原文😀'.encode(), '批量新文😀'.encode(), 1),
    'css': shared['SMALL']['OPS/Styles/book.css']}


def expected_entries(scenario, edited=False, css_edited=False):
    assert not (edited and css_edited)
    values = SCENARIOS[scenario]
    return {**shared['SMALL'], 'OPS/book.opf': values.get('opf', shared['BASE_OPF'].encode()),
        'OPS/Text/one.xhtml': values['patch' if edited else 'source'], 'OPS/Styles/book.css': values['css_patch' if css_edited else 'css'],
        **values.get('extra_patch' if edited else 'extra', {})}


def verify_pixel(data):
    assert data[:8] == b'\x89PNG\r\n\x1a\n'
    offset, types = 8, []
    while offset < len(data):
        size = struct.unpack_from('>I', data, offset)[0]
        kind, value = data[offset + 4:offset + 8], data[offset + 8:offset + size + 8]
        assert zlib.crc32(data[offset + 4:offset + size + 8]) == struct.unpack_from('>I', data, offset + size + 8)[0]
        if kind == b'IHDR':
            assert struct.unpack_from('>II', value) == (1, 1)
        if kind == b'IDAT':
            assert zlib.decompress(value) == bytes([0, 45, 110, 70, 255])
        offset += size + 12; types.append(kind)
    assert offset == len(data) and types == [b'IHDR', b'IDAT', b'IEND']


def verify(path, scenario, edited=False, css_edited=False):
    expected = expected_entries(scenario, edited, css_edited)
    raw = path.read_bytes()
    end = raw.rfind(b'PK\x05\x06')
    assert end + 22 == len(raw) and struct.unpack_from('<H', raw, end + 20)[0] == 0
    with ZipFile(path) as archive:
        infos = archive.infolist()
        assert len(infos) == SCENARIOS[scenario].get('count', 9) and set(archive.namelist()) == set(expected)
        assert not any(info.is_dir() for info in infos) and archive.testzip() is None
        assert infos[0].filename == 'mimetype' and infos[0].compress_type == 0
        for info in infos:
            value = archive.read(info.filename)
            assert value == expected[info.filename], (path, info.filename)
            assert info.compress_type in (0, 8)
            if info.compress_type == 8:
                assert shared['inflate'](raw, info) == value
        opf = ET.fromstring(archive.read('OPS/book.opf'))
        ns = shared['NS']
        assert len(opf.find('o:manifest', ns)) == SCENARIOS[scenario].get('manifest', 6)
        assert [item.get('idref') for item in opf.find('o:spine', ns)] == ['one', 'two']
        assert archive.read('OPS/Text/one.xhtml').count(b'\r\n') == SCENARIOS[scenario]['crlf']
        verify_pixel(archive.read('OPS/Images/pixel.png'))


def verify_bom_source_files(directory, engines):
    values = SCENARIOS['bom']
    suffix = f'-{engines[0]}' if len(engines) == 1 else ''
    for name, expected in [('bom-standalone-edited.xhtml', values['patch']), ('bom-invalid-backup.xhtml', values['source'].replace(b'</html>', b'', 1))]:
        paths = sorted(directory.glob(f"{values['prefix']}*{suffix}/{name}"))
        assert len(paths) == len(engines) and {path.parent.name.rsplit('-', 1)[-1] for path in paths} == set(engines)
        for path in paths:
            assert path.read_bytes() == expected, path
            if name == 'bom-standalone-edited.xhtml':
                assert (path.parent / 'bom-standalone-input.xhtml').read_bytes() == values['source']
                assert (path.parent / 'bom-standalone-backup.xhtml').read_bytes() == values['patch']
            else:
                assert (path.parent / 'bom-invalid-input.xhtml').read_bytes() == expected
    print('Standalone XHTML downloads / source backups / originals: full BOM and payload bytes verified; invalid backups are not EPUBCheck inputs.')


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path)
    parser.add_argument('--scenario', choices=SCENARIOS, required=True)
    parser.add_argument('--engine', choices=['chromium', 'firefox', 'webkit'])
    parser.add_argument('--epubcheck-jar', type=Path, help='Explicit 5.4.0 JAR; absent means no EPUBCheck pass claim.')
    args = parser.parse_args()
    engines = [args.engine] if args.engine else ['chromium', 'firefox', 'webkit']
    suffix = f'-{args.engine}' if args.engine else ''
    values, complete = SCENARIOS[args.scenario], []
    kinds = ['unchanged', 'edited'] + (['css-edited'] if 'css-edited' in values else [])
    for kind in kinds:
        paths = sorted(args.directory.glob(f"{values['prefix']}*{suffix}/{values[kind]}"))
        assert len(paths) == len(engines) and {path.parent.name.rsplit('-', 1)[-1] for path in paths} == set(engines)
        for path in paths:
            original = path.parent / values['input']
            verify(original, args.scenario); verify(path, args.scenario, kind == 'edited', kind == 'css-edited'); complete.extend([original, path])
            print(path.parent.name.rsplit('-', 1)[-1], path.name, 'independent full bytes / PNG / OPF / CRLF / ZIP CRC and DEFLATE EOF verified')
    print('Source / edited / CSS hashes:', *(sha256(values[key]).hexdigest() for key in ['source', 'patch', 'css']))
    print(f'{len(kinds) * len(engines)} exports and their complete original inputs checked; one synthetic fixture, not real books.')
    if args.scenario == 'bom':
        verify_bom_source_files(args.directory, engines)
    if args.epubcheck_jar:
        jar = args.epubcheck_jar.resolve(strict=True)
        with ThreadPoolExecutor(max_workers=3) as pool:
            list(pool.map(lambda path: shared['check_epub'](path, jar), complete))
        print(f'{len(complete)} complete files: EPUBCheck 5.4.0 zero fatal/error/warning; versions consistent.')
    else:
        print('EPUBCheck not run.')


if __name__ == '__main__':
    main()
