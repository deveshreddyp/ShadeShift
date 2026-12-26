"""Build the compact offline display, using heat means as observations.
Usage: python prepare.py /path/to/urbanpulse_wards.geojson
Run from the repository root with Shapely 2.2.
"""
import hashlib,json,math,sys
from pathlib import Path
from collections import Counter
import shapely as geo
from shapely.geometry import shape
heat=Path(sys.argv[1]).read_bytes()
assert hashlib.sha256(heat).hexdigest()=='055be1a873e496237ab53076784c6bcfc837f044f3881bbdd0ed60a3a3f31868','check input version'
features=json.loads(heat)['features']
wards=json.loads(Path('data/wards.json').read_text())['features']
stops=json.loads(Path('stops/stops.json').read_text())
poly=[shape(f['geometry']) for f in features]
tree=geo.STRtree(poly)
def locate(point):
    ids=tree.query(geo.Point(point),predicate='within')
    return int(ids[0]) if len(ids)==1 else None
def project(point):
    lon,lat=point
    return (round((lon-77.46)*2120*math.cos(math.radians(13))+26),round((13.143-lat)*2120+23))
def path(geom):
    rings=geom['coordinates']
    if geom['type']=='MultiPolygon':rings=[r for part in rings for r in part]
    return ''.join('M'+' '.join('%d,%d'%project(p) for p in ring[:-1])+'Z' for ring in rings)
districts={}
for ward in wards:
    p=ward['properties']
    i=locate(p['point'])
    assert i is not None and i not in districts
    record=features[i]['properties']
    assert record['name_en'].casefold()==p['name'].casefold()
    districts[i]=dict(id=p['id'],name=p['name'],temp=round(record['lst_day'],1),
                     path=path(ward['geometry']),xy=project(p['point']),stops=[])
assert len(districts)==len(set(w['id'] for w in districts.values()))==225
counter=Counter()
for s in stops:
    if s['routes']<1:
        counter['no_routes']+=1
        continue
    pt=s['lon'],s['lat']
    idx=locate(pt)
    if idx is None:
        counter['outside_or_ambiguous']+=1
        continue
    w=districts[idx]
    counter['kept']+=1
    counter['changed_ward_from_simplified']+=int(w['id']!=s['ward'])
    w['stops'].append([s['id'],s['name'],s['routes'],*project(pt),round(s['lat'],6),round(s['lon'],6)])
out=sorted(districts.values(),key=lambda w:w['id'])
for w in out:
    w['stops'].sort(key=lambda row:(-row[2],row[0]))
assert len({s[0] for w in out for s in w['stops']})==counter['kept']
print(counter,'wards with routes',sum(bool(w['stops']) for w in out))
js='// Transit data © OpenStreetMap contributors via Anybus, ODbL 1.0. Sources and terms in README.md.\n'
js+='const CITY='+json.dumps(out,ensure_ascii=False,separators=(',',':'))+';\n'
js+="if(typeof module!=='undefined')module.exports=CITY\n"
Path('city.js').write_text(js)
