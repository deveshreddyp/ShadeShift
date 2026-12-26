# Bengaluru bus stops

[Download the derived database](stops.json) · [Rebuild script](prepare.py)

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), via Advik Kaushik’s [Anybus snapshot](https://github.com/Clumsyoof/anybus/tree/3aa648468fb69b6978bb0473bb0d7023cacb073e/data-pipeline/raw_gtfs). This adapted stop database is available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). See the [Anybus repository notice](LICENSE.anybus.txt). Ward boundaries come from [BBMP via OpenCity](../data/BORDERS.md).

## Reading a row

- `id`, `name`, `lat` and `lon` preserve the source stop ID as text, label and original WGS84 coordinates. Different poles can share a name. All 3,934 source records are retained, including two different IDs at the same Prestige Shantiniketan coordinates. Both of those lack route records.
- `routes` counts distinct trimmed bus route labels per stop. We join `stop_times.txt` → `trips.txt` → `routes.txt` by ID and deduplicate `route_short_name` at each point to avoid counting repeat visits or identical labels in different directions. Of 3,934 points, 2,004 have a mapped route. A zero means the source lacks a mapped connection. A bus may still serve that stop.
- `ward` is the integer ID of a uniquely intersected historical BBMP ward. Points outside the boundary or without a unique match have a null ward.

The [upstream extraction](https://github.com/Clumsyoof/anybus/blob/3aa648468fb69b6978bb0473bb0d7023cacb073e/data-pipeline/00_fetch_public_data.py) queries OpenStreetMap bus relations in and around Bengaluru. It can associate a route member with a named stop up to 85 m away. Coverage and detail depend on volunteer mapping and may vary sharply across neighborhoods. Label variants and terminal grouping can inflate counts. Every source stop time is the same placeholder, 08:00. We discard all clock values. Route counts measure map coverage and connecting line labels only. They cannot establish frequency, passengers, operator, existing shade or current service. Check shortlisted sites in person.

## Reproduce the inventory

Run from the repository root with Python 3.12 and Shapely 2.2.0. Either fetch the four pinned files automatically or pass a local, unmodified copy of the upstream `raw_gtfs` directory. The script verifies SHA-256 checksums for both paths.

```sh
python -m pip install shapely==2.2.0
python stops/prepare.py
# Offline equivalent
python stops/prepare.py --source /path/to/raw_gtfs
```

The first pass uses the compact map polygons in `data/wards.json` for a preliminary ward assignment. It retains unmatched points. **The app recalculates each assignment** with the more detailed heat-layer geometry before ranking. To build the display from this inventory, follow the project’s [rebuild instructions](../README.md) and run the root script.

```sh
python prepare.py /path/to/urbanpulse_wards.geojson
```

That step writes `city.js`. A point must have at least one mapped route label and fall strictly inside exactly one heat-layer polygon to appear in the shortlist. Positions close to a ward edge may appear on the other side of the simplified line on screen.
