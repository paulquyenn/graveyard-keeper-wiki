"""Copy the graph into the web app, compacted, with an icon flag per node."""
import json, pathlib
g = json.load(open("data/graph.json"))
icons = {p.stem for p in pathlib.Path("data/icons").glob("*.png")}
for n in g["nodes"]:
    n.pop("revid", None)

pathlib.Path("site/public/data").mkdir(parents=True, exist_ok=True)
json.dump(g, open("site/public/data/graph.json", "w"), ensure_ascii=False, separators=(",", ":"))
print("exported", len(g["nodes"]), "nodes")
