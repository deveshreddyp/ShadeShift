# Bengaluru ward boundaries

**Credit** — Bruhat Bengaluru Mahanagara Palike (BBMP), [BBMP Final Wards Map – 2023, via OpenCity](https://data.opencity.in/dataset/bbmp-wards-delimitation-2023/resource/7857d752-dda4-4e5e-b9e6-53146372f86b). OpenCity lists the source as BBMP and the licence as **Public Domain**. The map uses the [225-ward delimitation](https://data.opencity.in/dataset/395fbae2-05fc-4b39-abea-d444e4c07392/resource/7c0861f0-6d65-47dd-af87-5fd0c57a29c0/download/bbmp-ward-wise-delimitation-notification-copy.pdf) for consistency with the historical data. Administrative boundaries can change.

The input is the [KML snapshot archived by chaitrika-g/bengaluru-uhi](https://github.com/chaitrika-g/bengaluru-uhi/blob/8ce82af01c0394dea331ed7fe116b0a9645766bc/data/raw/bbmp_wards_225.kml). ShadeShift converts, cleans and simplifies this file for city-scale display.

## Fields in wards.json

Each feature uses WGS84 longitude, latitude order. Join other data using the numeric ward identifier for this same delimitation.

| Field | Meaning |
| --- | --- |
| id, name | Source ward ID and English name |
| ac | Assembly constituency code and name |
| pop | Historical population in the KML, totalling 8,449,004. The KML gives no explicit reference year for the field. |
| km2 | Source ward area rounded to four decimals, independent of the simplified polygons |
| point | Interior label anchor derived from the largest inscribed circle. It has no site or sensor meaning. |

## Rebuild

Run inside this folder with Python 3.12. The script checks the pinned input's SHA-256 before parsing.

```sh
python -m pip install numpy==2.3.5 shapely==2.2.0
curl -fL https://raw.githubusercontent.com/chaitrika-g/bengaluru-uhi/8ce82af01c0394dea331ed7fe116b0a9645766bc/data/raw/bbmp_wards_225.kml -o /tmp/bbmp_wards_225.kml
python prepare_borders.py /tmp/bbmp_wards_225.kml
```

The source has 36 invalid geometries under GEOS 3.14.1. The converter snaps vertices to a 0.0001° grid, splits intersecting boundaries into faces, matches substantial faces to wards and merges small fragments along their longest shared edge. It simplifies common borders together. Tiny detached fragments can disappear. Kengeri and Byrathi retain multiple parts. Use the original KML for detailed spatial work.

The rebuild checks all 225 IDs, polygon validity, shared edges, absence of overlaps and containment of every label. The output has 6,617 coordinate pairs and weighs 160,375 bytes. The median absolute change in polygon area in square degrees was 0.37% and the maximum was 3.88%. These checks quantify the effects of simplifying the display.
