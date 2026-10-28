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

    def book(self, scenario='folds', edited=False, overrides=None, css_edited=False):
        path = self.root / 'synthetic.epub'
        values = {**VERIFIER['expected_entries'](scenario, edited, css_edited), **(overrides or {})}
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
        for scenario in ['folds', 'selection', 'line-selection', 'bom', 'zip-names', 'path-display', 'path-copy', 'body-batch']:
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

    def test_cli_engine_selection_ignores_other_engines_but_rejects_bad_or_duplicate_target_outputs(self):
        values = VERIFIER['SCENARIOS']['folds']
        for engine in ['chromium', 'firefox', 'webkit']:
            for kind, edited in [('unchanged', False), ('edited', True)]:
                folder = self.root / f'sourceFolds-local-{kind}-{engine}'; folder.mkdir()
                shutil.copyfile(self.book(), folder / values['input'])
                shutil.copyfile(self.book(edited=edited), folder / values[kind])
        (self.root / 'sourceFolds-local-edited-firefox' / values['edited']).write_bytes(b'bad non-target export')
        (self.root / 'sourceFolds-local-unchanged-webkit' / values['input']).write_bytes(b'bad non-target input')
        command = [sys.executable, str(SCRIPT), str(self.root), '--scenario=folds', '--engine=chromium']
        result = subprocess.run(command, capture_output=True, text=True, timeout=20)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('2 exports', result.stdout)
        self.assertNotIn('firefox', result.stdout); self.assertNotIn('webkit', result.stdout)

        target = self.root / 'sourceFolds-local-edited-chromium' / values['edited']
        original = target.read_bytes(); target.write_bytes(b'bad target export')
        self.assertNotEqual(subprocess.run(command, capture_output=True, text=True, timeout=20).returncode, 0)
        target.write_bytes(original)
        duplicate = self.root / 'sourceFolds-duplicate-chromium'; duplicate.mkdir()
        shutil.copyfile(target, duplicate / values['edited'])
        self.assertNotEqual(subprocess.run(command, capture_output=True, text=True, timeout=20).returncode, 0)

    def test_path_display_requires_its_new_outputs_and_reuses_exact_raw_names_not_visible_escapes(self):
        values = VERIFIER['SCENARIOS']['path-display']
        for edited in [False, True]:
            self.assertEqual(VERIFIER['expected_entries']('path-display', edited), VERIFIER['expected_entries']('zip-names', edited))
        for kind, edited in [('unchanged', False), ('edited', True)]:
            folder = self.root / f'filePathVisibility-local-{kind}-chromium'; folder.mkdir()
            shutil.copyfile(self.book('path-display'), folder / values['input'])
            shutil.copyfile(self.book('path-display', edited), folder / values[kind])
        command = [sys.executable, str(SCRIPT), str(self.root), '--engine=chromium']
        result = subprocess.run([*command, '--scenario=path-display'], capture_output=True, text=True, timeout=20)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('2 exports', result.stdout); self.assertIn('EPUBCheck not run.', result.stdout)
        result = subprocess.run([*command, '--scenario=zip-names'], capture_output=True, text=True, timeout=20)
        self.assertNotEqual(result.returncode, 0)
        entries = VERIFIER['expected_entries']('path-display')
        with self.assertRaises(AssertionError):
            VERIFIER['verify'](self.book('path-display', overrides={'\ufeffnames.css': None, '\\uFEFFnames.css': entries['\ufeffnames.css']}), 'path-display')

    def test_path_copy_requires_complete_new_outputs_and_preserves_raw_names_and_the_unique_css_patch(self):
        values = VERIFIER['SCENARIOS']['path-copy']
        for edited in [False, True]:
            self.assertEqual(VERIFIER['expected_entries']('path-copy', edited), VERIFIER['expected_entries']('zip-names', edited))
        for engine in ['chromium', 'firefox', 'webkit']:
            for kind, edited in [('unchanged', False), ('edited', True)]:
                folder = self.root / f'bookPathCopy-local-{kind}-{engine}'; folder.mkdir()
                shutil.copyfile(self.book('path-copy'), folder / values['input'])
                shutil.copyfile(self.book('path-copy', edited), folder / values[kind])
        command = [sys.executable, str(SCRIPT), str(self.root)]
        result = subprocess.run([*command, '--scenario=path-copy'], capture_output=True, text=True, timeout=20)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('6 exports', result.stdout); self.assertIn('EPUBCheck not run.', result.stdout)
        for other in ['path-display', 'zip-names']:
            self.assertNotEqual(subprocess.run([*command, f'--scenario={other}'], capture_output=True, text=True, timeout=20).returncode, 0)
        (self.root / 'bookPathCopy-local-edited-firefox' / values['input']).unlink()
        self.assertNotEqual(subprocess.run([*command, '--scenario=path-copy'], capture_output=True, text=True, timeout=20).returncode, 0)
        entries = VERIFIER['expected_entries']('path-copy')
        with self.assertRaises(AssertionError):
            VERIFIER['verify'](self.book('path-copy', overrides={'\ufeffnames.css': None, '\\uFEFFnames.css': entries['\ufeffnames.css']}), 'path-copy')
        with self.assertRaises(AssertionError):
            VERIFIER['verify'](self.book('path-copy', edited=True, overrides={'names.css': b'wrong extra patch'}), 'path-copy', edited=True)

    def bom_outputs(self, engines=('chromium', 'firefox', 'webkit')):
        values = VERIFIER['SCENARIOS']['bom']
        for engine in engines:
            for kind in ['unchanged', 'edited', 'css-edited']:
                folder = self.root / f'sourceBom-local-{kind}-{engine}'; folder.mkdir()
                shutil.copyfile(self.book('bom'), folder / values['input'])
                shutil.copyfile(self.book('bom', kind == 'edited', css_edited=kind == 'css-edited'), folder / values[kind])
            standalone = self.root / f'sourceBom-local-standalone-{engine}'; standalone.mkdir()
            (standalone / 'bom-standalone-input.xhtml').write_bytes(values['source'])
            for name in ['bom-standalone-edited.xhtml', 'bom-standalone-backup.xhtml']:
                (standalone / name).write_bytes(values['patch'])
            invalid = self.root / f'sourceBom-local-invalid-{engine}'; invalid.mkdir()
            for name in ['bom-invalid-input.xhtml', 'bom-invalid-backup.xhtml']:
                (invalid / name).write_bytes(values['source'].replace(b'</html>', b'', 1))

    def test_bom_profile_pins_preamble_payload_and_independent_css_patch(self):
        import hashlib
        values = VERIFIER['SCENARIOS']['bom']
        for key, digest in [('source', 'a9ee5bc7f04d41c65e7904178987819f8c94e9ae8ec037264cc950091b8d47b8'),
                            ('patch', '0ae9d105c5055e7428f3ea83c5052ee515c504334fe22178fcf8b598878c26d3'),
                            ('css', '1adba02f8c0e416ad66cd70edf08c4c5044925f02ea4f23cbbd67178f2cc3610'),
                            ('css_patch', '9582bc4db3c2c352fd491ba6610ff0b42c90721387e6a22dde7b1df22312698f')]:
            self.assertEqual(hashlib.sha256(values[key]).hexdigest(), digest)
        VERIFIER['verify'](self.book('bom', css_edited=True), 'bom', css_edited=True)
        with self.assertRaises(AssertionError):
            VERIFIER['verify'](self.book('bom', css_edited=True), 'bom', edited=True)

    def test_bom_rejects_missing_doubled_or_replaced_prefix_even_when_zip_crc_is_valid(self):
        values = VERIFIER['SCENARIOS']['bom']
        for path, key in [('OPS/Text/one.xhtml', 'source'), ('OPS/Styles/book.css', 'css')]:
            for value in [values[key][3:], b'\xef\xbb\xbf' + values[key], b'\xff\xfe' + values[key][3:]]:
                with self.subTest(path=path, prefix=value[:6]), self.assertRaises(AssertionError):
                    VERIFIER['verify'](self.book('bom', overrides={path: value}), 'bom')

    def test_bom_cli_requires_all_new_css_exports_and_source_backups_not_old_scenario_outputs(self):
        self.bom_outputs()
        command = [sys.executable, str(SCRIPT), str(self.root), '--scenario=bom']
        result = subprocess.run(command, capture_output=True, text=True, timeout=20)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('9 exports', result.stdout); self.assertIn('source backups', result.stdout); self.assertIn('EPUBCheck not run.', result.stdout)
        (self.root / 'sourceBom-local-css-edited-firefox' / 'bom-css-edited.epub').unlink()
        result = subprocess.run(command, capture_output=True, text=True, timeout=20)
        self.assertNotEqual(result.returncode, 0)
        self.assertNotIn('zero fatal/error/warning', result.stdout)

    def test_bom_source_checks_reject_modified_backup_and_missing_engine_instead_of_empty_success(self):
        self.bom_outputs(('chromium',))
        with self.assertRaises(AssertionError):
            VERIFIER['verify_bom_source_files'](self.root, ['chromium', 'firefox', 'webkit'])
        VERIFIER['verify_bom_source_files'](self.root, ['chromium'])
        path = self.root / 'sourceBom-local-standalone-chromium' / 'bom-standalone-backup.xhtml'
        path.write_bytes(path.read_bytes()[3:])
        with self.assertRaises(AssertionError):
            VERIFIER['verify_bom_source_files'](self.root, ['chromium'])

    def test_bom_engine_selection_filters_epubs_and_source_files_but_keeps_target_backup_checks(self):
        self.bom_outputs()
        (self.root / 'sourceBom-local-standalone-firefox' / 'bom-standalone-backup.xhtml').write_bytes(b'bad non-target backup')
        (self.root / 'sourceBom-local-invalid-webkit' / 'bom-invalid-backup.xhtml').write_bytes(b'bad non-target backup')
        VERIFIER['verify_bom_source_files'](self.root, ['chromium'])
        command = [sys.executable, str(SCRIPT), str(self.root), '--scenario=bom', '--engine=chromium']
        result = subprocess.run(command, capture_output=True, text=True, timeout=20)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('3 exports', result.stdout); self.assertIn('source backups', result.stdout)
        self.assertNotIn('firefox', result.stdout); self.assertNotIn('webkit', result.stdout)

        target = self.root / 'sourceBom-local-standalone-chromium' / 'bom-standalone-backup.xhtml'
        original = target.read_bytes(); target.write_bytes(original[3:])
        with self.assertRaises(AssertionError):
            VERIFIER['verify_bom_source_files'](self.root, ['chromium'])
        self.assertNotEqual(subprocess.run(command, capture_output=True, text=True, timeout=20).returncode, 0)
        target.write_bytes(original)
        duplicate = self.root / 'sourceBom-duplicate-chromium'; duplicate.mkdir()
        shutil.copyfile(target, duplicate / 'bom-standalone-edited.xhtml')
        with self.assertRaises(AssertionError):
            VERIFIER['verify_bom_source_files'](self.root, ['chromium'])
        self.assertNotEqual(subprocess.run(command, capture_output=True, text=True, timeout=20).returncode, 0)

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

    def test_zip_names_profile_keeps_two_distinct_root_payloads_and_edits_only_the_literal_prefix_entry(self):
        import hashlib
        before = VERIFIER['expected_entries']('zip-names'); after = VERIFIER['expected_entries']('zip-names', edited=True)
        self.assertEqual(len(before), 11); self.assertEqual(len(after), 11)
        self.assertEqual([path for path in before if before[path] != after[path]], ['\ufeffnames.css'])
        self.assertIn(b'../%EF%BB%BFnames.css', before['OPS/book.opf'])
        self.assertNotEqual(before['names.css'], before['\ufeffnames.css'])
        self.assertEqual(hashlib.sha256(before['OPS/Text/one.xhtml']).hexdigest(), '7646bd18d74318b15a0d6e65f7bf3cec676599bef80b0271c33fdc34a5ab78a2')
        self.assertEqual(hashlib.sha256(before['names.css']).hexdigest(), '2ad1e71b6b8fd8b3f7589dec7d7d4538569bfc39241bca9efb66c083b935f4ec')
        self.assertEqual(hashlib.sha256(before['\ufeffnames.css']).hexdigest(), '46d3e5a3d7df2811d29101f38ccaf210031f8c8c35fc5acded3ea6a1b0009c56')
        self.assertEqual(hashlib.sha256(after['\ufeffnames.css']).hexdigest(), '423ada93005975bf92c71046c808c80ba89e6318f4ca1452550ba301f4f9afed')
        with self.assertRaises(AssertionError):
            VERIFIER['verify'](self.book('zip-names', overrides={'\ufeffnames.css': None}), 'zip-names')
        with self.assertRaises(AssertionError):
            VERIFIER['verify'](self.book('zip-names', overrides={'\ufeffnames.css': b'\xef\xbb\xbf' + before['\ufeffnames.css']}), 'zip-names')

    def test_zip_names_cli_requires_its_own_new_outputs_and_complete_expected_engines(self):
        values = VERIFIER['SCENARIOS']['zip-names']
        for kind, edited in [('unchanged', False), ('edited', True)]:
            folder = self.root / f'zipNameIdentity-local-{kind}-chromium'; folder.mkdir()
            shutil.copyfile(self.book('zip-names'), folder / values['input'])
            shutil.copyfile(self.book('zip-names', edited), folder / values[kind])
        command = [sys.executable, str(SCRIPT), str(self.root), '--scenario=zip-names']
        result = subprocess.run([*command, '--engine=chromium'], capture_output=True, text=True, timeout=20)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('2 exports', result.stdout); self.assertIn('EPUBCheck not run.', result.stdout)
        result = subprocess.run(command, capture_output=True, text=True, timeout=20)
        self.assertNotEqual(result.returncode, 0)
    def test_body_batch_keeps_original_body_and_raw_marker_in_its_own_complete_output_profile(self):
        import hashlib
        values = VERIFIER['SCENARIOS']['body-batch']
        source = values['source']
        for key, digest in [('source', '7dd66d978b2e0b5a3e5e78cb8fe54330791c801d6d1667929aa33f5a9b8f6843'),
                            ('patch', '3bac4467a1b07f766e1cf8d3b2b49db697d09342832485edce6c7346c6d1572f'),
                            ('css', 'd2b672b6dc503ac1692d8b1d3c9a985764973b872dbd6b19eddbc8a3a0585c86')]:
            self.assertEqual(hashlib.sha256(values[key]).hexdigest(), digest)
        self.assertEqual(source.count(b'\r\n'), 4)
        self.assertIn(b'data-preview-content="true"', source)
        self.assertIn(b'dir="rtl"', source)
        for kind, edited in [('unchanged', False), ('edited', True)]:
            folder = self.root / f'previewBodyBatch-local-{kind}-chromium'; folder.mkdir()
            shutil.copyfile(self.book('body-batch'), folder / values['input'])
            shutil.copyfile(self.book('body-batch', edited), folder / values[kind])
        result = subprocess.run([sys.executable, str(SCRIPT), str(self.root), '--scenario=body-batch', '--engine=chromium'], capture_output=True, text=True, timeout=20)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('2 exports', result.stdout); self.assertIn('EPUBCheck not run.', result.stdout)
        mutations = [source.replace(b'dir="rtl"', b'dir="ltr"', 1), source.replace(b'data-preview-content="true"', b'', 1),
            source.replace(b'<h1 id="start">', b'<template data-preview-content="true"><h1 id="start">', 1).replace(b'</body>', b'</template></body>', 1)]
        for mutation in mutations:
            with self.assertRaises(AssertionError):
                VERIFIER['verify'](self.book('body-batch', overrides={'OPS/Text/one.xhtml': mutation}), 'body-batch')

if __name__ == '__main__':
    main()
