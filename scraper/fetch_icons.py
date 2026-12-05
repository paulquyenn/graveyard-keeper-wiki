"""Download a small icon (page image) for every node page into data/icons/<id>.png.
Icons are game assets (c) Lazy Bear Games / tinyBuild, shown for reference with attribution."""
import json, time, pathlib, requests, sys
API = "https://graveyardkeeper.fandom.com/api.php"
s = requests.Session(); s.headers["User-Agent"] = "GraveyardKeeperVN-Lookup/0.1 (non-commercial fan lookup site)"
import sys; g = json.load(open("data/graph.json"))
out = pathlib.Path("data/icons"); out.mkdir(parents=True, exist_ok=True)
pages = {n["title"]: n["id"] for n in g["nodes"] if n["type"] not in ("tech", "quest")}
titles = list(pages); found = {}
for i in range(0, len(titles), 50):
    d = s.get(API, params=dict(action="query", titles="|".join(titles[i:i+50]), prop="pageimages", pithumbsize=96,
                               format="json", formatversion=2, redirects=1), timeout=60).json()
    norm = {x["to"]: x["from"] for x in d["query"].get("normalized", []) + d["query"].get("redirects", [])}
    for p in d["query"]["pages"]:
        if "thumbnail" in p:
            t = p["title"]; t = norm.get(t, t); t = norm.get(t, t)
            if t in pages: found[pages[t]] = p["thumbnail"]["source"]
    time.sleep(1)
ok = 0
for nid, url in found.items():
    f = out / f"{nid}.png"
    if f.exists(): ok += 1; continue
    r = s.get(url, timeout=60)
    if r.ok: f.write_bytes(r.content); ok += 1
    time.sleep(0.25)
json.dump(sorted(found), open("data/icons.json", "w"))
print(ok, "icons of", len(pages))
