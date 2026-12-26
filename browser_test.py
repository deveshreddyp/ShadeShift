from playwright.sync_api import sync_playwright
from pathlib import Path
import csv, os

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
    page = b.new_page(viewport={"width": 1310, "height": 930}, accept_downloads=True)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(Path("index.html").resolve().as_uri())
    page.set_default_timeout(3500)

    def read(id):
        return page.inner_text("#" + id)

    assert read("hours") == "214.3" and "Kengeri Police Station" in read("place")
    assert page.locator("#land path").count() == 225 and "1.25 m" in read("decision")
    assert "41.6°C" in read("tradeoff") and "39.1°C" in read("tradeoff")
    assert page.locator("#curbstop option").count() == 200
    with page.expect_download() as event:
        page.click("#curbexport")
    sheet = list(csv.reader(open(event.value.path(), encoding="utf-8-sig")))
    assert (
        len(sheet) == 6
        and sheet[1][1] == "Kengeri Police Station"
        and sheet[1][6] == "1.25"
        and sheet[4][7] == "15 Jun"
    )
    page.locator("#room").press("Home")
    assert "centered" in read("decision")
    page.locator("#room").press("End")
    page.locator("#bearing").press("Home")
    page.select_option("#curbstop", "97")
    assert "Kadugodi" in read("place")
    page.click("#reset")
    assert "1.25 m" in read("decision")
    page.click("#future")
    assert read("count") == "25"
    page.click("#assumptions summary")
    page.select_option("#survival", "25")
    assert read("count") == "8"
    page.select_option("#limit", "0")
    assert read("pctA") == read("pctB")
    page.click("#reset")
    assert read("pctA") == "45% shaded" and read("pctB") == "82% shaded"
    page.click("#tryTree")
    assert read("afterTitle") == "New trees"
    page.click("#reset")
    page.click("#reject")
    assert "Kengeri Railway Station" in read(
        "place"
    ) and "Kengeri Police Station" not in read("list")
    page.click("#blocked button")
    assert "Kengeri Police Station" in read("list")
    page.click("#stability summary")
    page.wait_for_selector("#sweep tr")
    assert page.locator("#sweep tr").count() == 8
    page.click("#method")
    assert page.is_visible("#notes")
    page.keyboard.press("Escape")
    page.click("#plus")
    page.click("#home")
    page.select_option("#ward", "97")
    assert "Kadugodi" in read("place")
    page.click("#reset")
    with page.expect_download() as event:
        page.click("#csv")
    rows = list(csv.reader(open(event.value.path(), encoding="utf-8-sig")))
    assert (
        len(rows) == 10
        and sum(int(r[10]) for r in rows[1:-1]) == 2000000
        and all(len(r) == len(rows[0]) for r in rows[1:-1])
    )
    with page.expect_download() as event:
        page.click("#gapcsv")
    rows = list(csv.reader(open(event.value.path(), encoding="utf-8-sig")))
    assert (
        len(rows) == 27
        and len({r[0] for r in rows[1:-1]}) == 25
        and len([r for r in rows[1:-1] if float(r[2]) >= 41]) == 9
    )
    page.click("#gaplist button:first-child")
    assert "Begur" in read("place") and page.is_disabled("#reject")
    page.click("#reset")
    for width in (320, 360, 390, 768, 820, 1200, 1440):
        page.set_viewport_size({"width": width, "height": 834})
        page.wait_for_timeout(100)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"), width
        page.click("#future")
        assert read("count") == "25"
        page.click("#today")
        assert read("hours") == "214.3"
        print("passed", width)
    assert not errors, errors
    print(
        "PASS: curb, map, exclusions, three CSVs, policy, viewport, method, alternatives"
    )
    b.close()
