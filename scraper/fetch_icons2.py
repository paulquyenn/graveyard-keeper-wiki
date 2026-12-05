"""Fallback icons: File:<Title> item.png / <Title>.png via imageinfo for nodes still missing an icon."""
import json, time, pathlib, requests
API = "https://graveyardkeeper.fandom.com/api.php"
s = requests.Session(); s.headers["User-Agent"] = "GraveyardKeeperVN-Lookup/0.1 (non-commercial fan lookup site)"
g = json.load(open("data/graph.json")); out = pathlib.Path("data/icons")
todo = {n["id"]: n["title"] for n in g["nodes"] if n["type"] not in ("tech", "quest") and not (out / f"{n['id']}.png").exists()}
for pattern in ["File:{} item.png", "File:{} icon.png", "File:{}.png"]:
    cand = {pattern.format(t): i for i, t in todo.items() if not (out / f"{i}.png").exists()}
    keys = list(cand)
    for k in range(0, len(keys), 50):
        d = s.get(API, params=dict(action="query", titles="|".join(keys[k:k+50]), prop="imageinfo", iiprop="url",
                                   iiurlwidth=96, format="json", formatversion=2), timeout=60).json()
        norm = {x["to"]: x["from"] for x in d["query"].get("normalized", [])}
        for p in d["query"]["pages"]:
            ii = p.get("imageinfo")
            if not ii: continue
            nid = cand.get(norm.get(p["title"], p["title"]))
            if not nid: continue
            r = s.get(ii[0].get("thumburl") or ii[0]["url"], timeout=60)
            if r.ok: (out / f"{nid}.png").write_bytes(r.content)
            time.sleep(0.2)
        time.sleep(1)
print(len(list(out.glob("*.png"))), "icons total")
