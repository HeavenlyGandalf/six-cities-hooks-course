"""Create a disposable measurement copy; never copies or prints a map key."""
import argparse
import hashlib
import json
import shutil
import subprocess
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument('mode', choices=['original', 'manual', 'compiler'])
parser.add_argument('destination', type=Path)
args = parser.parse_args()
root = Path(__file__).resolve().parents[3]
here = Path(__file__).resolve().parent
manifest = json.loads((here / 'manifest.json').read_text())
dest = args.destination.resolve()
if dest.exists():
    raise SystemExit('Destination must not exist')
dest.mkdir(parents=True)
base = manifest['base']
names = subprocess.check_output(['git', 'ls-tree', '-r', '--name-only', base], cwd=root, text=True).splitlines()
for name in names:
    target = dest / name
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(subprocess.check_output(['git', 'show', f'{base}:{name}'], cwd=root))
(dest / 'node_modules').symlink_to(root / 'node_modules', target_is_directory=True)
if args.mode != 'compiler':
    p = dest / 'vite.config.ts'
    text = p.read_text().replace("import babel from '@rolldown/plugin-babel';\n", '')
    text = text.replace('react, {reactCompilerPreset}', 'react')
    text = text.replace('plugins: [react(), babel({presets: [reactCompilerPreset()]})]', 'plugins: [react()]')
    p.write_text(text)
if args.mode == 'manual':
    p = dest / 'src/components/offer-card/offer-card.tsx'
    p.write_text(p.read_text().replace('import {addTransitionType,', 'import {memo, addTransitionType,')
                 .replace('export default OfferCard;', 'export default memo(OfferCard);'))
(dest / 'src/perf-probe.ts').write_text((here / 'profiler-probe.ts.txt').read_text().replace('__MODE__', args.mode))
p = dest / 'src/main.tsx'
text = "import {captureProfile} from './perf-probe';\n" + p.read_text().replace('import {StrictMode}', 'import {Profiler, StrictMode}')
text = text.replace('<App router={router} store={store} />', '<Profiler id="app" onRender={captureProfile}><App router={router} store={store} /></Profiler>')
p.write_text(text)
for name, expected in manifest['sources'][args.mode].items():
    if hashlib.sha256((dest / name).read_bytes()).hexdigest() != expected:
        raise ValueError(f'Source checksum mismatch: {name}')
print(f'Prepared {args.mode}; add your local map key to destination .env.local')
