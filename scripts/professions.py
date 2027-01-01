"""Publish disposable profession views. Never modify the market or its history."""
import hashlib
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from collect import checked, read, save


def valid_signals(value):
    # Empty sets are legitimate in thin markets. Missing fields are not.
    return isinstance(value, dict) and all(isinstance(value.get(k), dict)
                                           for k in ('items', 'materials'))


def publish(root):
    spec = subprocess.check_output(['node', str(Path(__file__).with_suffix('.cjs'))], timeout=20)
    groups = json.loads(spec)
    built = 0
    engine = Path(__file__).with_name('recommendations.cjs')
    recipe_file = root / 'recipes.gz'
    inputs = [engine, engine.parent.parent / 'item/signal.js',
              engine.parent.parent / 'alchemy/model.js', engine.parent.parent / 'heatmap.js']
    version = b''.join(f.read_bytes() for f in inputs)
    if recipe_file.exists():
        version += recipe_file.read_bytes()
    for source in sorted(root.glob('*-2-*/market.gz')):
        house = source.parent
        target = house / 'professions'
        marker = target / 'source'
        signature = hashlib.sha256(spec + version + source.read_bytes()).hexdigest()
        if (marker.exists() and marker.read_text() == signature and
                all((target / f'{name}.gz').exists() for name in groups)):
            continue
        data = read(source, {})
        checked(data, house.name)
        badges = {}
        if (house / '0.gz').exists():
            try:
                result = json.loads(subprocess.check_output(['node', str(engine), str(house)], timeout=45))
                if not all(valid_signals(result.get(name)) for name in groups):
                    raise ValueError("Incomplete profession recommendations")
                badges = result
            except (ValueError, subprocess.SubprocessError) as exc:
                print(f'::warning::Skipping badges for {house.name}: {exc}')
        rows = {row['id']: row for row in data['items']}
        target.mkdir(exist_ok=True)
        with TemporaryDirectory(dir=target) as folder:
            for name, ids in groups.items():
                keep = set(ids)
                items = [r for r in data['items'] if r['id'] in keep]
                missing = [i for i in ids if i not in rows]
                view = dict(data, items=items, profession=name, missing=missing, count=len(items))
                if name in badges:
                    view['signals'] = badges[name]
                file = Path(folder) / f'{name}.gz'
                save(file, view)
                check = read(file, {})
                if check != view or len(items) + len(missing) != len(ids):
                    raise ValueError(f"Invalid profession snapshot {house.name}/{name}")
            for file in Path(folder).iterdir():
                file.replace(target / file.name)
                built += 1
        if badges:
            marker.write_text(signature)
        else:
            marker.unlink(missing_ok=True)
    print('Profession snapshots rebuilt:', built)
