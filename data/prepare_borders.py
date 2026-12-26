"""Prepare Bengaluru's 225 historical wards for the web map. See BORDERS.md."""

from hashlib import sha256
import json
from pathlib import Path
import sys
import xml.etree.ElementTree as ET

import numpy as np
import shapely as geo

SOURCE_SHA256 = '861082859a7213ad2324ebaeb31109d6d21da8c06573b8a37267a55c80e39838'
GRID = 0.0001
TOLERANCE = 0.00074
COUNT = 225


def ring(node):
    return [tuple(map(float, coord.split(',')[:2]))
            for coord in node.findtext('.//{*}coordinates').split()]


def read_wards(source):
    raw = source.read_bytes()
    if sha256(raw).hexdigest() != SOURCE_SHA256:
        raise ValueError("Unexpected KML. Download the pinned file in BORDERS.md.")
    wards = {}
    for item in ET.fromstring(raw).iterfind('.//{*}Placemark'):
        attrs = {el.get('name'): el.text for el in item.iterfind('.//{*}SimpleData')}
        parts = [geo.Polygon(ring(poly.find('{*}outerBoundaryIs')),
                             [ring(h) for h in poly.findall('{*}innerBoundaryIs')])
                 for poly in item.findall('.//{*}Polygon')]
        shape = parts[0] if len(parts) == 1 else geo.MultiPolygon(parts)
        code = int(attrs['id'])
        assert code not in wards
        wards[code] = ({
            'id': code,
            'name': attrs['name_en'].strip(),
            'ac': attrs['assembly_constituency_name_en'].strip(),
            'pop': int(attrs['population']),
            'km2': round(float(attrs['ward_area']), 4)
        }, shape)
    assert sorted(wards) == list(range(1, COUNT + 1))
    return zip(*(wards[k] for k in sorted(wards)))


def simplify(wards):
    # Node all intersections first. Independent simplification would move the
    # same border in two different ways, creating gaps and duplicate areas.
    snapped = geo.set_precision(wards, GRID)
    edges = geo.union_all(geo.boundary(snapped), grid_size=GRID)
    faces = geo.get_parts(geo.polygonize(geo.get_parts(edges)))
    order = np.argsort(-geo.area(faces))
    # Include all substantial components, including Kengeri and Byrathi's
    # detached sections. Every primary face must match exactly one ward.
    core = faces[order[geo.area(faces[order]) > 2e-7]]
    index = geo.STRtree(snapped)
    face_ids, ward_ids = index.query(geo.point_on_surface(core), predicate='within')
    assert sorted(face_ids) == list(range(len(core))) and len(set(ward_ids)) == COUNT
    owner = ward_ids[np.argsort(face_ids)]
    neighbors = geo.STRtree(core)
    grouped = [[] for _ in wards]
    for i, part in enumerate(core):
        grouped[owner[i]].append(part)
    for part in faces[order[len(core):]]:
        # Absorb tiny slivers into the ward sharing the longest common edge.
        ids = neighbors.query(part)
        shared = geo.length(geo.intersection(geo.boundary(core[ids]), part.boundary))
        if len(ids) and shared.max() > 0:
            grouped[owner[ids[shared.argmax()]]].append(part)
    clean = [geo.union_all(parts, grid_size=GRID) for parts in grouped]
    assert geo.coverage_is_valid(clean)
    return geo.orient_polygons(geo.coverage_simplify(clean, TOLERANCE))


def make_feature(props, shape):
    assert shape.geom_type in ('Polygon', 'MultiPolygon')
    center = geo.maximum_inscribed_circle(shape, tolerance=GRID).coords[0]
    props['point'] = [round(x, 4) for x in center]
    geom = geo.geometry.mapping(shape)

    def rounded(coords):
        if isinstance(coords[0], float):
            return [round(x, 4) for x in coords]
        return [rounded(part) for part in coords]

    geom['coordinates'] = rounded(geom['coordinates'])
    return {'type': 'Feature', 'properties': props, 'geometry': geom}


def main(source):
    properties, original = read_wards(source)
    geometries = simplify(original)
    features = [make_feature(props, g) for props, g in zip(properties, geometries)]
    packaged = json.dumps({'type': 'FeatureCollection', 'features': features},
                          ensure_ascii=False, separators=(',', ':')).encode() + b'\n'
    # Verify the actual serialized output, including rounded coordinates.
    output = json.loads(packaged)['features']
    shapes = [geo.geometry.shape(f['geometry']) for f in output]
    points = [geo.Point(f['properties']['point']) for f in output]
    assert len(output) == COUNT and sum(p['pop'] for p in properties) == 8449004
    assert geo.is_valid(shapes).all() and geo.coverage_is_valid(shapes)
    assert geo.contains(shapes, points).all()
    changes = abs(geo.area(shapes) / geo.area(original) - 1)
    assert max(changes) < 0.05 and len(packaged) <= 180_000
    print(f'{len(output)} wards, {len(packaged)} bytes, '
          f'{geo.get_num_coordinates(shapes).sum()} coordinate pairs, '
          f'median and maximum angular area changes {np.median(changes):.2%}, '
          f'{max(changes):.2%}')
    Path(__file__).with_name('wards.json').write_bytes(packaged)


if __name__ == '__main__':
    main(Path(sys.argv[1]))
