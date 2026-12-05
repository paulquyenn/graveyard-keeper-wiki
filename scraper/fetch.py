"""Download all main-namespace pages (wikitext + categories) from the Graveyard Keeper Fandom wiki.
Respects the API: batches of 50, ~1 req/s, descriptive User-Agent."""
import json, time, sys, pathlib, requests
API = "https://graveyardkeeper.fandom.com/api.php"
UA = "GraveyardKeeperVN-Lookup/0.1 (non-commercial fan lookup site)"
OUT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "data/raw/pages.json")
s = requests.Session(); s.headers["User-Agent"] = UA

def call(**p):
    p.update(format="json", formatversion=2)
    for i in range(4):
        r = s.get(API, params=p, timeout=60)
        if r.ok: return r.json()
        time.sleep(2 ** i)
    r.raise_for_status()

pages, redirects = {}, {}
cont = {}
while True:
    d = call(action="query", generator="allpages", gapnamespace=0, gaplimit=50,
             prop="revisions|categories|info", rvprop="content|ids|timestamp", rvslots="main",
             cllimit="max", **cont)
    for p in d.get("query", {}).get("pages", []):
        rev = (p.get("revisions") or [{}])[0]
        text = rev.get("slots", {}).get("main", {}).get("content", "")
        if p.get("redirect"):
            import re
            m = re.search(r"\[\[([^\]|#]+)", text)
            if m: redirects[p["title"]] = m.group(1).strip()
            continue
        e = pages.setdefault(p["title"], {"title": p["title"], "categories": []})
        if text: e.update(revid=rev.get("revid"), timestamp=rev.get("timestamp"), wikitext=text)
        e["categories"] += [c["title"].removeprefix("Category:") for c in p.get("categories", [])]
    if "continue" not in d: break
    cont = {k: v for k, v in d["continue"].items()}
    time.sleep(1)
    print(len(pages), file=sys.stderr)
for e in pages.values(): e["categories"] = sorted(set(e["categories"]))
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(json.dumps({"pages": pages, "redirects": redirects}, ensure_ascii=False))
print(f"{len(pages)} pages, {len(redirects)} redirects -> {OUT}")
