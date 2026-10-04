"""Optional stdlib verifier self-tests; not TypeScript/browser test counts."""

from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, main
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED
import runpy
import shutil
import subprocess
import sys

SCRIPT = Path(__file__).resolve().parents[1] / 'scripts/verify-source-display.py'
VERIFIER = runpy.run_path(str(SCRIPT))


class SourceDisplayVerifierTests(TestCase):
    def setUp(self):
        self.temp = TemporaryDirectory(prefix='source-display-verifier-')
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)

    def book(self, scenario='folds', edited=False, overrides=None):
        path = self.root / 'synthetic.epub'
        values = {**VERIFIER['expected_entries'](scenario, edited), **(overrides or {})}
        with ZipFile(path, 'w') as archive:
            for name, value in values.items():
                if value is not None:
                    archive.writestr(name, value, compress_type=ZIP_STORED if name == 'mimetype' else ZIP_DEFLATED)
        return path

    def test_pins_fixed_fold_source_and_patch_not_generated_from_the_product(self):
        import hashlib
        values = VERIFIER['SCENARIOS']['folds']
        self.assertEqual(hashlib.sha256(values['source']).hexdigest(), 'c137c89b31b6951e0b73718e08733c7ee5bf5eea4fb1b1390acbebd197292bab')
        self.assertEqual(hashlib.sha256(values['patch']).hexdigest(), '1cf325858dc6aa1af8e29f22a681849b2ee5225c9e5f5b22f60b1581401efe10')

    def test_accepts_all_explicit_fixture_states_and_real_deflate_eof(self):
        for scenario in ['folds', 'selection', 'line-selection']:
            for edited in [False, True]:
                with self.subTest(scenario=scenario, edited=edited):
                    VERIFIER['verify'](self.book(scenario, edited), scenario, edited)

    def test_rejects_a_wrong_patch_or_same_crc_valid_but_changed_resource(self):
        for overrides in [{'OPS/Text/one.xhtml': VERIFIER['SCENARIOS']['folds']['patch']}, {'OPS/Images/pixel.png': b'changed'}]:
            with self.subTest(overrides=list(overrides)), self.assertRaises(AssertionError):
                VERIFIER['verify'](self.book(overrides=overrides), 'folds')

    def test_rejects_normalized_newlines_and_mismatched_scenario(self):
        values = VERIFIER['SCENARIOS']['folds']
        with self.assertRaises(AssertionError):
            VERIFIER['verify'](self.book(overrides={'OPS/Text/one.xhtml': values['source'].replace(b'\r\n', b'\n')}), 'folds')
        with self.assertRaises(AssertionError):
            VERIFIER['verify'](self.book('selection'), 'folds')

    def test_rejects_missing_extra_and_empty_directory_records(self):
        for overrides in [{'OPS/Images/pixel.png': None}, {'extra.css': b''}, {'empty/': b''}]:
            with self.subTest(overrides=list(overrides)), self.assertRaises(AssertionError):
                VERIFIER['verify'](self.book(overrides=overrides), 'folds')

    def test_rejects_trailing_bytes_and_corrupted_png_chunk_crc(self):
        path = self.book(); path.write_bytes(path.read_bytes() + b'trailer')
        with self.assertRaises(AssertionError):
            VERIFIER['verify'](path, 'folds')
        pixel = bytearray(VERIFIER['shared']['PIXEL']); pixel[20] ^= 1
        with self.assertRaises(AssertionError):
            VERIFIER['verify_pixel'](pixel)

    def test_cli_refuses_missing_outputs_and_optimization_instead_of_claiming_empty_success(self):
        for args in [[str(self.root), '--scenario=folds'], ['-O', str(SCRIPT), str(self.root), '--scenario=folds']]:
            command = [sys.executable, str(SCRIPT), *args] if args[0] != '-O' else [sys.executable, *args]
            result = subprocess.run(command, capture_output=True, text=True, timeout=20)
            self.assertNotEqual(result.returncode, 0)
            self.assertNotIn('zero fatal/error/warning', result.stdout)

    def test_cli_requires_each_expected_engine_and_rejects_duplicate_outputs(self):
        for kind, edited in [('unchanged', False), ('edited', True)]:
            folder = self.root / f'sourceFolds-local-{kind}-chromium'; folder.mkdir()
            shutil.copyfile(self.book(), folder / 'folds-input.epub')
            shutil.copyfile(self.book(edited=edited), folder / VERIFIER['SCENARIOS']['folds'][kind])
        command = [sys.executable, str(SCRIPT), str(self.root), '--scenario=folds']
        result = subprocess.run([*command, '--engine=chromium'], capture_output=True, text=True, timeout=20)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('2 exports', result.stdout); self.assertIn('EPUBCheck not run.', result.stdout)
        result = subprocess.run(command, capture_output=True, text=True, timeout=20)
        self.assertNotEqual(result.returncode, 0)
        duplicate = self.root / 'sourceFolds-duplicate-chromium'; duplicate.mkdir()
        shutil.copyfile(self.book(), duplicate / 'folds-unchanged.epub')
        result = subprocess.run([*command, '--engine=chromium'], capture_output=True, text=True, timeout=20)
        self.assertNotEqual(result.returncode, 0)

    def test_line_profile_pins_selection_bytes_and_requires_its_own_new_output_names(self):
        import hashlib
        values = VERIFIER['SCENARIOS']['line-selection']
        self.assertEqual(hashlib.sha256(values['source']).hexdigest(), 'faccfd5b012748eb01b3597c4ccb17a6598b55ab228334ff6c1ab117e4635b5a')
        self.assertEqual(hashlib.sha256(values['patch']).hexdigest(), '03cd9bf9a8c117586e448eae1e6893a75047f203597c3c29d170f2800ed9ea79')
        self.assertEqual(VERIFIER['expected_entries']('line-selection'), VERIFIER['expected_entries']('selection'))
        for engine in ['chromium', 'firefox', 'webkit']:
            for kind, edited in [('unchanged', False), ('edited', True)]:
                folder = self.root / f'sourceLineSelection-local-{kind}-{engine}'; folder.mkdir()
                shutil.copyfile(self.book('line-selection'), folder / values['input'])
                shutil.copyfile(self.book('line-selection', edited), folder / values[kind])
        command = [sys.executable, str(SCRIPT), str(self.root)]
        result = subprocess.run([*command, '--scenario=line-selection'], capture_output=True, text=True, timeout=20)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('6 exports', result.stdout); self.assertIn('EPUBCheck not run.', result.stdout)
        result = subprocess.run([*command, '--scenario=selection'], capture_output=True, text=True, timeout=20)
        self.assertNotEqual(result.returncode, 0)


if __name__ == '__main__':
    main()
