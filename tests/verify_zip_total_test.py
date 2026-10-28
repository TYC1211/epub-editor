"""Optional stdlib tests for the independent evidence verifier, not browser tests."""

from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest import TestCase, main, mock
from zipfile import ZipFile, ZIP_STORED
import json
import runpy
import struct
import subprocess
import sys


VERIFIER = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'scripts/verify-zip-total.py'))
validate = VERIFIER['validate']


class EvidenceVerifierTests(TestCase):
    def setUp(self):
        # Honour the caller's TMPDIR; do not require this harness's root-owned path.
        self.temp = TemporaryDirectory(prefix='zip-total-verifier-')
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)

    def small_book(self, overrides=None, source=None):
        values = {**VERIFIER['SMALL'], 'OPS/book.opf': VERIFIER['BASE_OPF'].encode()}
        if source is not None:
            values['OPS/Text/one.xhtml'] = source
        values.update(overrides or {})
        path = self.root / 'synthetic.epub'
        with ZipFile(path, 'w', compression=ZIP_STORED) as archive:
            for name, value in values.items():
                if value is not None:
                    archive.writestr(name, value)
        return path

    def test_pins_full_original_and_equal_byte_patch(self):
        self.assertEqual(VERIFIER['digest'](VERIFIER['SOURCE']), '6a38ba4eadc83c28c7737ffced972d4459eebcb046287b036ef530fb7921ede9')
        self.assertEqual(VERIFIER['digest'](VERIFIER['EDITED']), '3850482aa581c06440d994e5dbb24bcb862794ba12f154f8901247531162307b')
        self.assertEqual(len(VERIFIER['SOURCE']), len(VERIFIER['EDITED']))
        self.assertEqual(VERIFIER['SOURCE'].count(b'\r\n'), 4)

    def test_pins_independently_reconstructed_lcg_png(self):
        self.assertEqual(VERIFIER['digest'](VERIFIER['png'](18_871_161)), '1813d523a292b7b912bdf8797bcf644da8c905c1ced1ff077e329701f27e6f45')

    def test_accepts_exact_retained_small_book_and_explicit_patch(self):
        validate(self.small_book(), VERIFIER['SOURCE'])
        validate(self.small_book(source=VERIFIER['EDITED']), VERIFIER['EDITED'])

    def test_rejects_crc_valid_resource_changed_from_expected(self):
        with self.assertRaises(AssertionError):
            validate(self.small_book({'OPS/Images/pixel.png': b'changed'}), VERIFIER['SOURCE'])

    def test_rejects_wrong_patch_and_opf_even_when_zip_crc_is_valid(self):
        for overrides in [{'OPS/Text/one.xhtml': VERIFIER['EDITED']}, {'OPS/book.opf': VERIFIER['BASE_OPF'].replace('页间示例', 'changed').encode()}]:
            with self.subTest(overrides=list(overrides)), self.assertRaises(AssertionError):
                validate(self.small_book(overrides), VERIFIER['SOURCE'])

    def test_rejects_missing_extra_and_directory_entries(self):
        for overrides in [{'OPS/Images/pixel.png': None}, {'unexpected.css': b''}, {'empty/': b''}]:
            with self.subTest(overrides=list(overrides)), self.assertRaises(AssertionError):
                validate(self.small_book(overrides), VERIFIER['SOURCE'])

    def test_rejects_line_ending_normalization_not_just_wrong_text(self):
        source = VERIFIER['SOURCE'].replace(b'\r\n', b'\n')
        with self.assertRaises(AssertionError):
            validate(self.small_book(source=source), source)

    def test_rejects_actual_bad_crc_and_trailing_bytes(self):
        path = self.small_book()
        with ZipFile(path) as archive:
            offset = archive.getinfo('OPS/Images/pixel.png').header_offset
        data = bytearray(path.read_bytes())
        name, extra = struct.unpack_from('<HH', data, offset + 26)
        data[offset + 30 + name + extra] ^= 1
        path.write_bytes(data)
        with self.assertRaises(AssertionError):
            validate(path, VERIFIER['SOURCE'])
        path = self.small_book()
        path.write_bytes(path.read_bytes() + b'ignored trailer')
        with self.assertRaises(AssertionError):
            validate(path, VERIFIER['SOURCE'])

    def test_accepts_only_executed_expected_checker_version_and_zero_diagnostics(self):
        path = self.root / 'checked.epub'
        path.write_bytes(b'synthetic fixture')
        checker = {'path': str(path), 'filename': path.name, 'checkerVersion': '5.4.0', 'nFatal': 0, 'nError': 0, 'nWarning': 0, 'nUsage': 0}
        def execute(command, **_):
            Path(command[-1]).write_text(json.dumps({'checker': checker, 'messages': []}))
            return SimpleNamespace(returncode=0, stdout='', stderr='')
        with mock.patch('subprocess.run', side_effect=execute) as run, redirect_stdout(StringIO()):
            VERIFIER['check_epub'](path, self.root / 'epubcheck.jar')
            run.assert_called_once()
            self.assertEqual(run.call_args.args[0][:3], ['java', '-jar', str((self.root / 'epubcheck.jar').resolve())])
        for field, value in [('checkerVersion', '5.3.0'), ('nFatal', 1), ('nError', 1), ('nWarning', 1), ('nUsage', 1)]:
            original = checker[field]; checker[field] = value
            with self.subTest(field=field), mock.patch('subprocess.run', side_effect=execute), self.assertRaises(AssertionError):
                VERIFIER['check_epub'](path, self.root / 'epubcheck.jar')
            checker[field] = original
        def failed(command, **kwargs):
            execute(command, **kwargs)
            return SimpleNamespace(returncode=1, stdout='', stderr='failed')
        with mock.patch('subprocess.run', side_effect=failed), self.assertRaises(AssertionError):
            VERIFIER['check_epub'](path, self.root / 'epubcheck.jar')

    def test_stale_success_cannot_replace_a_new_missing_or_malformed_report(self):
        path = self.root / 'checked.epub'; path.write_bytes(b'synthetic fixture')
        output = path.with_name(path.stem + '-epubcheck.json')
        previous = json.dumps({'checker': {'checkerVersion': '5.4.0', 'nFatal': 0, 'nError': 0, 'nWarning': 0}})
        output.write_text(previous)
        result = SimpleNamespace(returncode=0, stdout='', stderr='')
        with mock.patch('subprocess.run', return_value=result), self.assertRaisesRegex(AssertionError, 'did not produce a new report'):
            VERIFIER['check_epub'](path, self.root / 'epubcheck.jar')
        self.assertEqual(output.read_text(), previous)
        def malformed(command, **_):
            Path(command[-1]).write_text('not JSON')
            return result
        with mock.patch('subprocess.run', side_effect=malformed), self.assertRaises(json.JSONDecodeError):
            VERIFIER['check_epub'](path, self.root / 'epubcheck.jar')
        self.assertEqual(output.read_text(), 'not JSON')
        self.assertEqual(list(self.root.glob('.epubcheck-*')), [])

    def test_checker_uses_the_book_directory_and_exact_basename_for_new_relative_reports(self):
        directory = self.root / 'epub-editor-local-evidence 中文'
        directory.mkdir(); path = directory / '完整 book.epub'; path.write_bytes(b'synthetic fixture')
        jar = self.root / 'explicit.jar'
        checker = {'path': './' + path.name, 'filename': path.name, 'checkerVersion': '5.4.0',
                   'nFatal': 0, 'nError': 0, 'nWarning': 0, 'nUsage': 0}
        def execute(command, **kwargs):
            self.assertEqual(command[:4], ['java', '-jar', str(jar.resolve()), path.name])
            self.assertEqual(kwargs['cwd'], directory.resolve())
            self.assertEqual(kwargs['timeout'], 120)
            Path(command[-1]).write_text(json.dumps({'checker': checker, 'messages': []}))
            return SimpleNamespace(returncode=0, stdout='', stderr='')
        with mock.patch('subprocess.run', side_effect=execute) as run, redirect_stdout(StringIO()):
            VERIFIER['check_epub'](path, jar)
            run.assert_called_once()
        report = json.loads(path.with_name(path.stem + '-epubcheck.json').read_text())
        self.assertEqual(report['checker'], checker)

    def test_relative_checker_paths_must_identify_the_same_file_in_the_invocation_directory(self):
        path = self.root / 'checked.epub'; path.write_bytes(b'synthetic fixture')
        other = self.root / 'other.epub'; other.write_bytes(b'other fixture')
        checker = {'path': './other.epub', 'filename': path.name, 'checkerVersion': '5.4.0',
                   'nFatal': 0, 'nError': 0, 'nWarning': 0, 'nUsage': 0}
        def execute(command, **_):
            Path(command[-1]).write_text(json.dumps({'checker': checker, 'messages': []}))
            return SimpleNamespace(returncode=0, stdout='', stderr='')
        with mock.patch('subprocess.run', side_effect=execute), self.assertRaises(AssertionError):
            VERIFIER['check_epub'](path, self.root / 'explicit.jar')

    def test_checker_identity_and_message_severity_must_agree_with_the_zero_count_claim(self):
        path = self.root / 'checked.epub'; path.write_bytes(b'synthetic fixture')
        other = self.root / 'other.epub'; other.write_bytes(b'other fixture')
        checker = {'path': str(path), 'filename': path.name, 'checkerVersion': '5.4.0', 'nFatal': 0, 'nError': 0, 'nWarning': 0, 'nUsage': 0}
        reports = [{'checker': {**checker, field: value}, 'messages': []} for field, value in [('path', str(other)), ('filename', other.name)]]
        reports += [{'checker': checker, 'messages': [{'severity': level}]} for level in ['FATAL', 'ERROR', 'WARNING', 'USAGE']]
        for report in reports:
            def execute(command, **_):
                Path(command[-1]).write_text(json.dumps(report))
                return SimpleNamespace(returncode=0, stdout='', stderr='')
            with self.subTest(report=report), mock.patch('subprocess.run', side_effect=execute), self.assertRaises(AssertionError):
                VERIFIER['check_epub'](path, self.root / 'epubcheck.jar')

    def test_optimization_cannot_silently_disable_evidence_checks(self):
        script = Path(__file__).resolve().parents[1] / 'scripts/verify-zip-total.py'
        result = subprocess.run([sys.executable, '-O', str(script), str(self.root)], capture_output=True, text=True, timeout=20)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('validation checks must not be disabled', result.stderr)

    def test_engine_selection_ignores_other_engines_but_keeps_target_integrity_and_duplicate_checks(self):
        # Exercise discovery/summary/checker routing without constructing the 128 MiB assets.
        png = lambda size: str(size).encode()
        for engine in ['chromium', 'firefox', 'webkit']:
            for kind in ['unchanged', 'edited', 'rejected']:
                folder = self.root / f'zipTotalLimits-local-{kind}-{engine}'; folder.mkdir()
                input_name = {'unchanged': 'total-original-input.epub', 'edited': 'total-edited-input.epub',
                              'rejected': 'total-over-input.epub'}[kind]
                (folder / input_name).write_bytes(VERIFIER['SOURCE'])
                output_name = {'unchanged': 'total-unchanged.epub', 'edited': 'total-restored-edited.epub',
                               'rejected': 'retained-total-current-edited.epub'}[kind]
                (folder / output_name).write_bytes(VERIFIER['SOURCE' if kind == 'unchanged' else 'EDITED'])
                sizes = [23_068_672] * 5 + [18_871_161 + int(kind == 'rejected')]
                summary = {'kind': kind, 'zipTotalByteLimit': VERIFIER['TOTAL'], 'totalAssetPaths': VERIFIER['ASSETS'],
                           'otherBytes': 3207, 'imageBytes': sizes, 'imageSha256': [VERIFIER['digest'](png(size)) for size in sizes],
                           'originalSourceSha256': VERIFIER['digest'](VERIFIER['SOURCE']),
                           'editedSourceSha256': VERIFIER['digest'](VERIFIER['EDITED']),
                           'inputBytes': len(VERIFIER['SOURCE']), 'inputSha256': VERIFIER['digest'](VERIFIER['SOURCE'])}
                if kind == 'rejected':
                    (folder / 'total-understated-input.epub').write_bytes(b'malformed negative')
                    summary['understatedInputSha256'] = VERIFIER['digest'](b'malformed negative')
                (folder / 'zip-total-summary.json').write_text(json.dumps(summary))
        (self.root / 'zipTotalLimits-local-edited-firefox' / 'zip-total-summary.json').write_text('not JSON')
        (self.root / 'zipTotalLimits-local-unchanged-webkit' / 'total-original-input.epub').write_bytes(b'bad non-target input')
        jar = self.root / 'explicit.jar'; jar.touch()
        command = ['verify-zip-total.py', str(self.root), '--engine=chromium', '--epubcheck-jar', str(jar)]
        def validate_selected(path, source, extra=None):
            self.assertTrue(path.parent.name.endswith('-chromium'))
            self.assertEqual(path.read_bytes(), source)
        checker = mock.Mock()
        with mock.patch.dict(VERIFIER['main'].__globals__, {'png': png, 'validate': validate_selected,
                             'verify_understated': mock.Mock(), 'check_epub': checker}), \
             mock.patch.object(sys, 'argv', command), redirect_stdout(StringIO()) as output:
            VERIFIER['main']()
            self.assertIn('3 summaries / 3 exports', output.getvalue())
            self.assertEqual(checker.call_count, 6)
            self.assertTrue(all(call.args[0].parent.name.endswith('-chromium') for call in checker.call_args_list))

            target = self.root / 'zipTotalLimits-local-edited-chromium' / 'total-restored-edited.epub'
            original = target.read_bytes(); target.write_bytes(b'bad target export')
            with self.assertRaises(AssertionError):
                VERIFIER['main']()
            target.write_bytes(original)
            duplicate = self.root / 'zipTotalLimits-duplicate-chromium'; duplicate.mkdir()
            summary = self.root / 'zipTotalLimits-local-edited-chromium' / 'zip-total-summary.json'
            (duplicate / summary.name).write_bytes(summary.read_bytes())
            with self.assertRaises(AssertionError):
                VERIFIER['main']()


if __name__ == '__main__':
    main()
