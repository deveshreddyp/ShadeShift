"""Prepare a point inventory of Bengaluru bus stops. Python 3.10+ and shapely>=2.
Use --source DIR for a local raw_gtfs snapshot or omit for a pinned download.
"""
import argparse
import csv
import hashlib
import io
import json
from collections import defaultdict
from pathlib import Path
from urllib.request import urlopen

from shapely import Point, STRtree
from shapely.geometry import shape

HERE = Path(__file__).resolve().parent
REV = '3aa648468fb69b6978bb0473bb0d7023cacb073e'
URL = f'https://raw.githubusercontent.com/Clumsyoof/anybus/{REV}/data-pipeline/raw_gtfs/'
CHECKSUMS = {
    'stops.txt': '232df72aba0ea1fa80a50e2db5ed9e357e59d0345dbaff32f48c0d8ebe6a5b80',
    'trips.txt': 'a37b966901db92b67785fb91c25ea57b4cd7c7b33e40691bf537382257472ae7',
    'stop_times.txt': '68f0536a63d360aa325081999ad1830edac23f4225d6c647a356da401c14028b',
    'routes.txt': '06c9186d08b6f0229ce99769b5ce887299664897df24041ab63909122e641c22',
}


def read(source, filename):
    if source:
        data = (source / filename).read_bytes()
    else:
        with urlopen(URL + filename, timeout=60) as result:
            data = result.read()
    if hashlib.sha256(data).hexdigest() != CHECKSUMS[filename]:
        raise ValueError('Unexpected source snapshot for ' + filename)
    return csv.DictReader(io.StringIO(data.decode('utf-8-sig'), newline=''))


def prepare(source, wards_file, id_key):
    routes = {r['route_id']: r['route_short_name'].strip()
              for r in read(source, 'routes.txt') if r['route_type'] == '3'}
    trips = {t['trip_id']: routes[t['route_id']] for t in read(source, 'trips.txt')}
    mapped = defaultdict(set)
    for row in read(source, 'stop_times.txt'):
        # Named bus lines only. All clock values in this file are placeholders.
        mapped[row['stop_id']].add(trips[row['trip_id']])
    wards = json.loads(wards_file.read_text(encoding='utf-8'))['features']
    ids = [int(f['properties'][id_key]) for f in wards]
    tree = STRtree([shape(f['geometry']) for f in wards])
    stops = []
    for row in read(source, 'stops.txt'):
        sid = row['stop_id']
        lat, lon = float(row['stop_lat']), float(row['stop_lon'])
        hits = tree.query(Point(lon, lat), predicate='intersects')
        # Retain the point but leave its ward unresolved if a match isn't unique.
        ward = ids[hits[0]] if len(hits) == 1 else None
        stops.append(dict(id=sid, name=row['stop_name'], lat=lat, lon=lon,
                          routes=len(mapped.get(sid, ())), ward=ward))
    if len({s['id'] for s in stops}) != len(stops) or any(not s['name'].strip() for s in stops):
        raise ValueError('Duplicate stop ID or missing name')
    if set(mapped) - {s['id'] for s in stops}:
        raise ValueError('Unmatched stop ID in stop_times')
    return stops


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path)
    parser.add_argument('--wards', type=Path, default=HERE.parent / 'data' / 'wards.json')
    parser.add_argument('--id-key', default='id')
    parser.add_argument('--output', type=Path, default=HERE / 'stops.json')
    args = parser.parse_args()
    stops = prepare(args.source, args.wards, args.id_key)
    args.output.write_text(json.dumps(stops, ensure_ascii=False, separators=(',', ':')) + '\n',
                           encoding='utf-8')
    print(f'{len(stops)} stops')
    for label, rows in [('All', stops), ('With mapped routes', [s for s in stops if s['routes']])]:
        matched = [s for s in rows if s['ward'] is not None]
        print(f'{label} | {len(rows)} total | {len(matched)} assigned | '
              f'{len(set(s["ward"] for s in matched))} wards represented')
