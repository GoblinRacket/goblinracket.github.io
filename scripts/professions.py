"""Publish disposable profession views. Never modify the market or its history."""
import hashlib
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from collect import checked, read, save


def publish(root):
    spec = subprocess.check_output(['node', str(Path(__file__).with_suffix('.cjs'))], timeout=20)
    groups = json.loads(spec)
    built = 0
    for source in sorted(root.glob('*-2-*/market.gz')):
        house = source.parent
        target = house / 'professions'
        marker = target / 'source'
        signature = hashlib.sha256(spec + source.read_bytes()).hexdigest()
        if (marker.exists() and marker.read_text() == signature and
                all((target / f'{name}.gz').exists() for name in groups)):
            continue
        data = read(source, {})
        checked(data, house.name)
        rows = {row['id']: row for row in data['items']}
        target.mkdir(exist_ok=True)
        with TemporaryDirectory(dir=target) as folder:
            for name, ids in groups.items():
                keep = set(ids)
                items = [r for r in data['items'] if r['id'] in keep]
                missing = [i for i in ids if i not in rows]
                view = dict(data, items=items, profession=name, missing=missing, count=len(items))
                file = Path(folder) / f'{name}.gz'
                save(file, view)
                check = read(file, {})
                if check != view or len(items) + len(missing) != len(ids):
                    raise ValueError(f"Invalid profession snapshot {house.name}/{name}")
            for file in Path(folder).iterdir():
                file.replace(target / file.name)
                built += 1
        marker.write_text(signature)
    print('Profession snapshots rebuilt:', built)
