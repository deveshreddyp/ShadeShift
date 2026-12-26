# ShadeShift

**How much of a bus shelter’s shadow actually lands on the queue?** Explore a Bengaluru shade budget, move the sun through an afternoon, then download a list of places to check in person.

[Launch the planner](https://deveshreddyp.github.io/ShadeShift/) · [Watch the 63-second demo](https://deveshreddyp.github.io/ShadeShift/ShadeShift.mp4) · [Try the shadow lab](https://deveshreddyp.github.io/ShadeShift/#studio)

Solo UrbanForge project by Pusalapati Devesh Reddy. This browser prototype uses historical observations and hypothetical designs. No site has been surveyed or cleared for construction.

## Try a one-minute review

1. Keep the ₹20 lakh example. It picks eight roofs at an assumed ₹2.5 lakh each. At 3 pm a centered roof covers 45% of the modeled queue. Shift it 1.5 m west and coverage reaches 82%. Check noon to see the trade-off.
2. Slide the west clearance to zero. Over five hours, total modeled shade drops from **214.3 to 170.5 m²·h**. A square metre shaded for one hour counts as one m²·h. The result assumes identical queues with no existing cover.
3. Reset. Compare new planting with mature trees. At an illustrative ₹80,000 per pair, 75% pair success and mature crowns, the optimum becomes 25 pairs. At 25% success it returns to eight roofs. The canopy assumption changes the investment decision.
4. Exclude Kengeri Police Station. Kengeri Railway Station comes into the plan. This tests the workflow. There is no finding about existing shade at either location.
5. Open the policy comparison above the table. Export the field sheet. Check stop identity, current shade, waiting counts, orientation, access, utilities, local quotes and tree maintenance before committing money. The CSV includes map links. Nothing is stored after reloading.

## Three checks before a site visit

**One design across four dates.** Open [the site check](https://deveshreddyp.github.io/ShadeShift/#curb) and select Kengeri Police Station. The April-only city example favors 1.5 m west. A roof will be there beyond April. At the mapped coordinates, with an assumed east–west curb and 1.5 m allowance, **1.25 m west** gives the best minimum gain across March 15, April 15, May 15 and June 15. The weakest gain is 3.05 m²·h. At a 45° bearing the choice changes to **0.75 m**. Small differences can move the winning grid step. Measure the site before specifying a structure.

The site tool rotates both rectangles along the curb (degrees clockwise from north). Solar displacement and westward movement stay in world coordinates. We rotate the relative centers into curb coordinates, intersect rectangles and integrate shade over the same 20 time intervals as the city model. Score an offset by its smallest signed gain relative to a centered roof across the four dates. Break ties by mean gain, then by smaller shift. The centered roof is always an option. This separate design test leaves the uniform city screening model unchanged. Download one CSV per site for an on-street check.

**Whose stops change?** [Inspect both rankings](https://deveshreddyp.github.io/ShadeShift/#visits). At the default budget, the selected stops average 41.6°C ward surface temperature and 17.1 mapped route labels. A route-first allocation averages 39.1°C and 111.8 labels. Only Mysore Road Metro appears on both lists. Prioritizing higher surface heat comes at a substantial cost in mapped connectivity. The count of labels tells us nothing about the number of people served.

**Identify blind spots.** [Export the survey list](https://deveshreddyp.github.io/ShadeShift/#gaps). Nine of the 25 wards without qualifying stops average at least 41°C. This threshold is a descriptive grouping. Visit the places with missing data and confirm transit access before comparing their priority with the other 200 wards.

## What the calculation does

- **Screen sites.** Intersect 3,934 named OpenStreetMap points with the historical ward layer. 2,004 have at least one mapped bus route label. Of those, 1,672 lie strictly inside exactly one polygon. 200 of 225 wards have a candidate. In each eligible ward take the remaining stop with most distinct labels, breaking ties by source ID as text. With common costs, shade geometry and ward temperature, a lower-ranked stop in that ward cannot improve the objective. Excluding the leader allows the next one to compete.
- **Rank.** Use mid-distribution percentiles, defined as (number below + half the number tied) / count. Blend ward heat rank among all 225 with route rank among 200 original ward leaders. The default gives 60% to heat, 40% to route variety. The distributions stay fixed after exclusions. Map completeness, name variants, route grouping and upstream 85 m snapping may bias the ranking. A label count cannot measure passengers or service frequency. The 25 uncovered wards deserve a separate mapping effort.
- **Project shade.** Use [NOAA solar equations](https://gml.noaa.gov/grad/solcalc/solareqns.PDF) at 12.97° N, 77.59° E, IST, day 105 of a non-leap year. Multiply the negative horizontal solar vector by height divided by its vertical component. Evaluate 20 quarter-hour midpoints from noon to 5 pm. For an east–west 4 × 2 m flat queue, compute exact overlap with a 4.5 × 2.5 m horizontal roof at height 3 m. Try west offsets every 0.25 m up to the specified clearance. The common city coordinate provides a consistent comparison across sites.
- **Compare planting.** Put two opaque disk centers 2.4 m west and ±1.1 m north of the queue center. New crown radius and height are 0.65 and 2 m. Mature assumptions are 2.1 and 3.5 m. Integrate their shadow union on a 32 × 16 midpoint grid to avoid double counting. Multiply by the chance that the pair performs as modeled, with zero credit otherwise. This is a user scenario without a growth forecast. The instantaneous diagram shows successful crowns.
- **Allocate.** For each ward choose none, one roof or one tree pair. Maximize the sum of site priority × modeled shade with an exact multiple-choice knapsack over ₹10,000 units. At each budget, the recurrence keeps the best preceding score or adds one design to the prior ward's remaining-budget score. Descending updates prevent double funding. Cost ties on score favour lower spend. Work grows linearly with wards × budget units × types.
- **Compare fairly.** Give the same design mix to the remaining ward leaders with the most mapped routes first, largest shade benefit first. The default yields 187.7 weighted points versus 127.7. The 47% difference belongs to this chosen objective. Physical area-hours are identical between those two allocations. Changing heat weight from 60% to 40% retains six of eight stops. At 0% heat the route benchmark ties the optimum.

The map is a local equirectangular approximation with north up. Surface temperatures do not measure air temperature, body heat or individual exposure. Model outputs cannot establish cooling, emissions savings, health outcomes or equity. Orientation, pavement width, shade already cast by buildings, clouds, season, structural supports, water, pruning, survival, demand and maintenance could reverse the screening result. A west shift might be infeasible. Use zero clearance in that case.

## Evidence and reproduction

Open `index.html` directly or serve the repository using `python -m http.server 8000`. There are no runtime dependencies, keys or map-tile requests. With Node.js 22 or later, run the following commands.

```sh
node test.js
node evidence.js
node test-robustness.js
```

The first compares dynamic programming with exhaustive enumeration across **312 synthetic cases and 61,918 feasible plans**. It also compares the numerical integration with a finer 1,280-interval reference using the same sun model, independent overlap logic and 2,048 horizontal slices for disks. The second checks the city snapshot, default decision, exclusions, policy sensitivity and 250 budget, maturity, success and weight combinations. The third compares 144 site, bearing and clearance combinations with polygon clipping. For the 1.5 m limit, the largest difference against 640 time samples at the same shift was 0.037 m²·h.

| Five-hour shade per design | Planner (m²·h) | Dense reference (m²·h) |
|---|---:|---:|
| Centered roof | 21.317 | 21.309 |
| 1.5 m west | 26.788 | 26.775 |
| Young pair if successful | 3.992 | 3.987 |
| Mature pair if successful | 22.262 | 22.256 |

These checks establish numerical consistency only. A pilot should sample both selected and comparison stops, document occupied waiting areas, observe shadows at noon, 2 and 4 pm and compare the measured area overlap with predictions. Test a different day and orientation before extending the design.

## Independent solar check

The browser’s approximation can be compared with the [NREL Solar Position Algorithm implemented by pvlib](https://pvlib-python.readthedocs.io/en/v0.13.1/reference/generated/pvlib.solarposition.spa_python.html). The script runs the actual JavaScript function via Node and calculates the Euclidean distance between two predicted shadow tips from a vertical 3 m pole. It uses the mapped coordinates, a common zero-elevation datum, a horizontal plane and geometric sun angles without refraction. Each of the 1,672 stops gets 20 midpoint samples per date. The 2026 comparison uses IST.

| Date | Comparisons | Mean distance (cm) | 95th percentile (cm) | Maximum (cm) |
|---|---:|---:|---:|---:|
| March 15 | 33,440 | 2.78 | 4.81 | 5.71 |
| April 15 | 33,440 | 2.23 | 3.65 | 4.17 |
| May 15 | 33,440 | 1.68 | 3.11 | 3.80 |
| June 15 | 33,440 | 1.01 | 2.32 | 2.92 |
| **Combined** | **133,760** | **1.93** | **3.82** | **5.71** |

Run this optional reference calculation with Python 3.12 and Node.js 22 or later.

```sh
python -m pip install pvlib==0.13.1
python verify_sun.py
```

This checks the solar calculation against a second algorithm. It cannot validate actual shade coverage, people served, the curb bearing, stop coordinates or the budget choice. The city-level temperature data remain historical 2024 observations.

### Data and credits

- [UrbanPulse Bengaluru](https://github.com/jiyag410-sketch/urbanpulse-bengaluru/tree/8b6aff799cd72ee2c55ea13fb208b20fe2b10ae0) by jiyag410-sketch supplies the historical ward mean daytime temperature observations. Its [notebook](https://github.com/jiyag410-sketch/urbanpulse-bengaluru/blob/8b6aff799cd72ee2c55ea13fb208b20fe2b10ae0/notebooks/UrbanPulse_Bengaluru.ipynb) processes USGS Landsat 8/9 Collection 2 Level 2 surface temperature in Google Earth Engine, March 1 to May 31 exclusive, 2024. ShadeShift uses rounded Celsius observations and checks spatial matches by interior point and name. The original GeoJSON, analysis code and composite heat score remain upstream.
- [BBMP via OpenCity, 2023 delimitation](data/BORDERS.md) supplies the historical map. The display outline is simplified. Close to boundaries, markers can appear across the line. Historical population metadata is unused.
- © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) via [Anybus](https://github.com/Clumsyoof/anybus/tree/3aa648468fb69b6978bb0473bb0d7023cacb073e). The [stop database and reproduction instructions](stops/README.md), mapped-stop derivative in `city.js` and corresponding stop data in the CSV are available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). See the [Anybus notice](stops/LICENSE.anybus.txt). All timetable times are placeholders and are discarded.

To regenerate the display bundle with Python 3.12, start with the two checked-in inventories or reproduce them using the instructions above. The final join uses the detailed heat polygons. It changes 77 preliminary assignments among the 1,672 retained points.

```sh
python -m pip install shapely==2.2.0
curl -fL https://raw.githubusercontent.com/jiyag410-sketch/urbanpulse-bengaluru/8b6aff799cd72ee2c55ea13fb208b20fe2b10ae0/urbanpulse_wards.geojson -o /tmp/urbanpulse_wards.geojson
python prepare.py /tmp/urbanpulse_wards.geojson
node evidence.js
node test-robustness.js
```

### Development and AI disclosure

The participant chose the UrbanForge project direction, requested the build and approved public release. OpenAI ChatGPT and Codex agents proposed the detailed design, researched and processed data, implemented the app and calculations, generated and ran tests, produced documentation and recorded the browser demonstration. The underlying public data is credited above. No on-street measurements or municipal partnership are claimed.

### Browser regression tests

Run from the repository root to check the controls, all three CSV exports, defaults, exclusions, comparison, reset and layout at seven widths from 320 to 1,440 pixels. To use a preinstalled Chromium, set the optional environment variable `CHROMIUM_PATH` to its executable.

```sh
python -m pip install playwright==1.62.0
python -m playwright install chromium
python browser_test.py
```
