"""Compare the actual ShadeShift solar function with NREL SPA via pvlib.

From the project directory with Python 3.12 and Node.js 22+ installed, run
    python -m pip install pvlib==0.13.1
    python verify_sun.py

Every stop and timestamp gets equal weight. Errors are Euclidean distances
between the two estimated shadow tips on a horizontal plane for a 3 m pole.
This compares solar geometry only. Both calculations omit refraction and we
use a common zero elevation datum, independent of actual site elevations.
This is a numerical reference check, with no measured shadows, obstructions,
weather, queue occupancy, or tests of the resulting portfolio decisions.

Reference: Reda & Andreas, Solar Energy (2004), doi:10.1016/j.solener.2003.12.003
https://pvlib-python.readthedocs.io/en/v0.13.1/reference/generated/pvlib.solarposition.spa_python.html
"""

import json
from pathlib import Path
import subprocess

import numpy as np
import pandas as pd
import pvlib

ROOT = Path(__file__).resolve().parent
# Retrieve the same four dates used in the field check. Evaluate the JS implementation
# directly. The x and y components are already projected per unit of vertical height.
JS = """
const model = require('./model.js')
const city = require('./city.js')
const dates = require('./robustness.js').check().rows.map(r => r.day)
const observations = city.flatMap(w => w.stops).map(s => {
  const [id, name, , , , lat, lon] = s
  const positions = dates.flatMap(day => Array.from({length:20}, (_,i) => {
    const {x,y} = model.sun(12+(i+0.5)/4, day, lat, lon)
    return [x,y]
  }))
  return {id, name, lat, lon, positions}
})
process.stdout.write(JSON.stringify({dates, observations}))
"""


def reference(times, lat, lon):
    spa = pvlib.solarposition.spa_python(
        times, latitude=lat, longitude=lon, altitude=0.0, delta_t=67.0, how="numpy"
    )
    # Geometric zenith, azimuth clockwise from north. Shadow points away from sun.
    zen = np.deg2rad(spa["zenith"].to_numpy())
    az = np.deg2rad(spa["azimuth"].to_numpy())
    assert np.all((zen >= 0) & (zen < np.pi / 2))
    return -np.tan(zen[:, None]) * np.column_stack((np.sin(az), np.cos(az)))


def summarize(label, errors):
    p95 = np.percentile(errors, 95, method="linear")
    print(
        f"{label:12} {errors.size:7d} {errors.mean():10.4f} {p95:10.4f} {errors.max():10.4f}"
    )


def main():
    data = json.loads(subprocess.check_output(["node", "-e", JS], cwd=ROOT))
    sites = data["observations"]
    assert len(sites) == len({site["id"] for site in sites}) == 1672
    dates = [
        pd.Timestamp(2026, month, 15, 12, tz="Asia/Kolkata") for month in range(3, 7)
    ]
    assert data["dates"] == [d.dayofyear for d in dates]
    times = pd.DatetimeIndex(
        [d + pd.Timedelta(seconds=450 + i * 900) for d in dates for i in range(20)]
    )
    assert (
        len(times) == 80
        and str(times[0].time()) == "12:07:30"
        and str(times[-1].time()) == "16:52:30"
    )
    errors = np.empty((len(sites), len(times)))
    for i, site in enumerate(sites):
        ref = reference(times, site["lat"], site["lon"])
        current = np.array(site["positions"], dtype=float)
        assert current.shape == ref.shape == (80, 2)
        # metre per metre of height × 3 m × 100 cm/m
        errors[i] = 300 * np.linalg.norm(current - ref, axis=1)
    assert np.isfinite(errors).all()
    print(f"pvlib {pvlib.__version__}, NREL SPA, 3 m pole, 2026, IST")
    print("Date               n   Mean(cm)    P95(cm)    Max(cm)")
    for i, d in enumerate(dates):
        summarize(d.strftime("%d %b"), errors[:, i * 20 : (i + 1) * 20])
    summarize("All dates", errors)
    stop, when = np.unravel_index(errors.argmax(), errors.shape)
    print(
        "Maximum at OSM node", sites[stop]["id"], sites[stop]["name"], str(times[when])
    )


if __name__ == "__main__":
    main()
