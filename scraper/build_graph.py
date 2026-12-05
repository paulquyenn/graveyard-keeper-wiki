"""Turn raw wiki pages into a graph: data/graph.json {nodes, edges}.
Node types: item, workstation, tech, npc, location, quest. Edge types (quests: gives, requires, rewards, next, qunlocks):
  ingredient (item -> recipe output item, qty), crafted_at (workstation -> item),
  unlocks (tech -> item/workstation/tech), requires (tech -> tech prerequisite),
  sells/buys (npc -> item), located_in (npc/workstation -> location), exit (location -> location)."""
import json, re, sys, pathlib, collections
import mwparserfromhell as mw

RAW = json.load(open(sys.argv[1] if len(sys.argv) > 1 else "data/raw/pages.json"))
OUT = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else "data/graph.json")
PAGES, REDIR = RAW["pages"], RAW["redirects"]
LOWER = {t.lower(): t for t in PAGES}
DLC_CATS = {"Breaking Dead": "breaking-dead", "Stranger Sins": "stranger-sins", "Game of Crone": "game-of-crone",
            "Better Save Soul": "better-save-soul", "Refugee camp": "game-of-crone"}
DLC_STRONG = {"Stranger sins quest items": "stranger-sins", "Game of Crone quest items": "game-of-crone",
              "Game of Crone items": "game-of-crone", "Better Save Soul quest items": "better-save-soul",
              "Souls room workstations": "better-save-soul", "Refugee satisfaction": "game-of-crone"}
TECH_TREE_DLC = {"Spiritualism (Tech Tree)": "better-save-soul"}
WIKI = "https://graveyardkeeper.fandom.com/wiki/"

def canon(title):
    if not title: return None
    t = title.strip().replace("_", " ").split("#")[0].strip()
    if not t: return None
    t = t[0].upper() + t[1:]
    for _ in range(3):
        if t in REDIR: t = REDIR[t][0].upper() + REDIR[t][1:]
    if t in PAGES: return t
    return LOWER.get(t.lower(), t)

def slug(t): return re.sub(r"[^a-z0-9]+", "-", t.lower()).strip("-")

def plain(s):
    """Wikitext -> readable plain text."""
    s = re.sub(r"\{\{\s*(?:Item|item|NPC|npc)\s*\|([^|}]+)(?:\|(\d+))?[^}]*\}\}", lambda m: (m.group(2) + "× " if m.group(2) else "") + m.group(1), s)
    s = re.sub(r"\{\{\s*Techpoint\s*\|\s*(\w+)\s*\|\s*(\+?\d+)\s*\}\}", lambda m: f"{m.group(2)} {m.group(1)} points", s, flags=re.I)
    s = re.sub(r"\{\{\s*(?:Money|Coin)\s*\|\s*([^}|]+)[^}]*\}\}", r"\1 coin", s, flags=re.I)
    s = re.sub(r"\{\{\s*(?:Energy|Fuel|Health)\s*\|[^|}]*\|\s*([^}|]+)\}\}", r"\1", s, flags=re.I)
    s = re.sub(r"\{\{\s*PAGENAME\s*\}\}", "", s)
    s = re.sub(r"\[\[(?:File|Image|file|image):[^\]]*\]\]", "", s)
    s = re.sub(r"\[\[[^\]|]*\|([^\]]*)\]\]", r"\1", s)
    s = re.sub(r"\[\[([^\]]*)\]\]", r"\1", s)
    s = re.sub(r"\{\{[^{}]*\}\}", "", s)
    s = re.sub(r"<br\s*/?>", ", ", s)
    s = re.sub(r"<[^>]+>|'''|''", "", s)
    return re.sub(r"\s+", " ", s).strip(" ,;")

def links(s):
    out = []
    for m in re.finditer(r"\[\[(?!File:|Image:|file:|image:|Category:)([^\]|#]*)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]", s):
        if m.group(1).strip(): out.append(canon(m.group(1)))
    return out

def item_refs(s):
    """[(title, qty)] from {{Item|name|qty}} templates and plain links."""
    out = []
    for m in re.finditer(r"\{\{\s*[Ii]tem\s*\|([^|}]+)(?:\|\s*(\d+)\s*)?[^}]*\}\}", s):
        name = m.group(1).strip()
        if "PAGENAME" in name: name = CUR
        out.append((canon(name), int(m.group(2)) if m.group(2) else 1))
    return out

def techpoints(s):
    return {m.group(1).lower(): int(m.group(2)) for m in re.finditer(r"\{\{\s*Techpoint\s*\|\s*(\w+)\s*\|\s*\+?(\d+)", s, re.I)}

def infobox(text, name):
    for t in mw.parse(text).filter_templates(recursive=False):
        if str(t.name).strip().lower() == name:
            return {str(p.name).strip().lower(): str(p.value).strip() for p in t.params}
    return None

def tables(text):
    """Yield list of rows; each row = list of (is_header, attrs, content) after rowspan expansion."""
    for tm in re.finditer(r"^\{\|.*?^\|\}", text, re.S | re.M):
        body = tm.group(0).split("\n")[1:-1]
        rows, cur = [], []
        for line in body:
            if line.startswith("|-"):
                if cur: rows.append(cur)
                cur = []; continue
            if line.startswith("|+"): continue
            if line.startswith("!") or line.startswith("|"):
                hdr = line.startswith("!")
                parts = re.split(r"!!|\|\|", line[1:])
                for p in parts:
                    attrs, content = "", p
                    # split attrs|content at a top-level single pipe
                    depth, idx = 0, None
                    for i, ch in enumerate(p):
                        if p[i:i+2] in ("{{", "[["): depth += 1
                        elif p[i:i+2] in ("}}", "]]"): depth -= 1
                        elif ch == "|" and depth == 0: idx = i; break
                    if idx is not None and "=" in p[:idx] and "[[" not in p[:idx] and "{{" not in p[:idx]:
                        attrs, content = p[:idx], p[idx+1:]
                    cur.append([hdr, attrs, content.strip()])
            elif cur:
                cur[-1][2] += "\n" + line
        if cur: rows.append(cur)
        # rowspan expansion
        pending = {}  # col -> [remaining, cell]
        out = []
        for r in rows:
            new, ci, it = [], 0, iter(r)
            cells = list(r)
            while cells or ci in pending:
                if ci in pending:
                    left, cell = pending[ci]; new.append(cell)
                    if left <= 1: del pending[ci]
                    else: pending[ci][0] -= 1
                    ci += 1; continue
                cell = cells.pop(0)
                m = re.search(r'rowspan\s*=\s*"?(\d+)', cell[1])
                cs = re.search(r'colspan\s*=\s*"?(\d+)', cell[1])
                if m and int(m.group(1)) > 1: pending[ci] = [int(m.group(1)) - 1, cell]
                new.append(cell); ci += 1
                if cs and not cell[0]:
                    for _ in range(int(cs.group(1)) - 1): new.append([False, "", ""]); ci += 1
            out.append(new)
        yield out

nodes, edges = {}, set()
SRC = {}  # item title -> (infobox source, categories, wikitext); resolved into 'ways' + edges after typing
def node(title, typ, **kw):
    if not title: return None
    n = nodes.get(title)
    if not n:
        n = nodes[title] = {"id": slug(title), "title": title, "type": typ}
    elif typ and n["type"] == "item" and typ != "item": n["type"] = typ
    for k, v in kw.items():
        if v not in (None, "", [], {}): n[k] = v
    return n
def edge(a, b, t, **kw):
    if a and b and a != b: edges.add((a, b, t, json.dumps(kw, sort_keys=True) if kw else ""))

def dlc_of(p):
    for c in p["categories"]:
        if c in DLC_STRONG: return DLC_STRONG[c]
    if "Graveyard Keeper" not in p["categories"]:
        for c in p["categories"]:
            if c in DLC_CATS: return DLC_CATS[c]
    return None

def summary(text, title=""):
    text = re.sub(r"\{\{\s*lc:\s*\{\{\s*PAGENAME\s*\}\}\s*\}\}", title.lower(), text)
    text = re.sub(r"\{\{\s*PAGENAME\s*\}\}", title, text)
    body = re.sub(r"\{\{(?:[^{}]|\{\{[^{}]*\}\})*\}\}", "", text, flags=re.S)
    for para in body.split("\n\n"):
        para = para.strip()
        if para and not para.startswith(("=", "{|", "[[File", "[[Category", "|", "!", "*", "<")):
            t = plain(para)
            if len(t) > 30: return t[:400]
    return None

# ---------- pass 1: typed nodes from infoboxes ----------
for title, p in PAGES.items():
    CUR = title
    text = p.get("wikitext", "")
    raw = bool(set(p["categories"]) & {"Mined items", "Foragable items", "Crops", "Body parts"})
    base = dict(raw=raw or None, url=WIKI + title.replace(" ", "_"), revid=p.get("revid"), dlc=dlc_of(p), summary=summary(text, title))
    ib = infobox(text, "item infobox")
    if ib is not None:
        node(title, "item", category=plain(ib.get("type", "")) or None, techpoints=techpoints(ib.get("study", "")),
             cost=plain(ib.get("cost", "")) or None, stack=plain(ib.get("stacksize", "")) or None,
             internal=plain(ib.get("nameinternal", "")) or None, **base)
        for npc in links(ib.get("buy", "")) + links(ib.get("vendor", "")): edge(npc, title, "sells")
        for npc in links(ib.get("sell", "")) + links(ib.get("buyer", "")): edge(npc, title, "buys")
        for ws in links(ib.get("source", "")):
            if ws in PAGES and infobox(PAGES[ws].get("wikitext", ""), "workstation-infobox") is not None:
                edge(ws, title, "crafted_at")
        SRC[title] = (ib.get("source", ""), p["categories"], text)
        continue
    ib = infobox(text, "workstation-infobox")
    if ib is not None:
        node(title, "workstation", footprint=plain(ib.get("footprint", "")) or None, **base)
        for loc in links(ib.get("location", "")): edge(title, loc, "located_in")
        continue
    ib = infobox(text, "npc infobox")
    if ib is not None:
        node(title, "npc", role=plain(ib.get("role", "")) or None, vendor=plain(ib.get("vendor", "")) or None,
             day=plain(ib.get("day", "")) or None, **base)
        for loc in links(ib.get("location", "")): edge(title, loc, "located_in")
        continue
    ib = infobox(text, "location infobox")
    if ib is not None:
        node(title, "location", **base)
        for loc in links(ib.get("exits", "")): edge(title, loc, "exit")
        for npc in links(ib.get("npcs", "")): edge(npc, title, "located_in")
        continue
    if "Items" in p["categories"]: node(title, "item", **base)
    elif "Workstations" in p["categories"]: node(title, "workstation", **base)
    elif "NPCs" in p["categories"] or "Vendors" in p["categories"]: node(title, "npc", **base)
    elif "Locations" in p["categories"]: node(title, "location", **base)

def is_station(t): return t in nodes and nodes[t]["type"] == "workstation"

# ---------- pass 2: recipe tables ----------
recipes = {}
for title, p in PAGES.items():
    CUR = title
    text = p.get("wikitext", "")
    page_is_station = is_station(title)
    for rows in tables(text):
        station = title if page_is_station else None
        out_col = mat_col = None; build_cost = False
        for r in rows:
            if all(c[0] for c in r):  # header row
                heads = [plain(c[2]).lower() for c in r]
                if len(r) == 1 or (len([h for h in heads if h]) == 1 and re.search(r"colspan", r[0][1])):
                    refs = item_refs(r[0][2]) or [(l, 1) for l in links(r[0][2])]
                    if refs and is_station(refs[0][0]): station = refs[0][0]
                    continue
                oc = [i for i, h in enumerate(heads) if re.search(r"produced|^result|^item$|^product", h)]
                mc = [i for i, h in enumerate(heads) if re.search(r"material|ingredient|resources required|required materials", h)]
                if mc:
                    mat_col = mc[0]; out_col = oc[0] if oc else None
                    build_cost = out_col is None and page_is_station
                continue
            if mat_col is None or mat_col >= len(r): continue
            mats = [(t, q) for t, q in item_refs(r[mat_col][2]) if t]
            if not mats: continue
            if build_cost:
                outs = [(title, 1)]
            elif out_col is not None and out_col < len(r):
                cell = r[out_col][2].lstrip("*")
                outs = item_refs(cell) or [(l, 1) for l in links(cell)][:1]
            else: continue
            st = None if build_cost else station
            for o, q in outs:
                if not o: continue
                if o not in nodes: node(o, "item")
                key = (o, st, tuple(sorted(mats)))
                if key in recipes: continue
                time_cell = next((plain(c[2]) for c in r if re.fullmatch(r"\s*\d+:\d\d\s*", plain(c[2]) or "x")), None)
                recipes[key] = {"output": o, "qty": q, "station": st, "inputs": [{"item": t, "qty": n} for t, n in mats],
                                "time": time_cell, "build": build_cost}
                for t, n in mats:
                    if t not in nodes: node(t, "item")
                    edge(t, o, "ingredient", qty=n)
                if st and not build_cost: edge(st, o, "crafted_at")

# ---------- pass 3: tech trees ----------
for title, p in PAGES.items():
    if "(Tech Tree)" not in title: continue
    CUR = title
    tree = title.replace(" (Tech Tree)", "")
    for rows in tables(p.get("wikitext", "")):
        hdr = None
        for r in rows:
            if all(c[0] for c in r):
                hdr = [plain(c[2]).lower() for c in r]; continue
            if not hdr or "technology" not in hdr[0] or len(r) < 3: continue
            name = plain(r[0][2])
            if not name: continue
            tid = f"{name} (tech)"
            costs = techpoints(r[2][2]) if len(r) > 2 else {}
            n = node(tid, "tech", name=name, tree=tree, dlc=TECH_TREE_DLC.get(title),
                     url=WIKI + title.replace(" ", "_") + "#" + name.replace(" ", "_"))
            n["techpoints"] = costs or n.get("techpoints") or {}
            if "requirement" in hdr[1] if len(hdr) > 1 else False:
                n["requirement"] = plain(r[1][2])
            else:
                pre = plain(r[1][2])
                if pre and pre.lower() != "none":
                    for x in re.split(r",|<br>| and ", pre):
                        if x.strip(): edge(f"{x.strip()} (tech)", tid, "prereq")
                if not costs and len(r) > 2: n["requirement"] = plain(r[2][2])
            for c in r[3:] if len(r) > 3 else r[2:]:
                for t, _ in item_refs(c[2]) + [(l, 1) for l in links(c[2])]:
                    if t and t != title: edge(tid, t, "unlocks")

# ---------- pass 4: quests, from the "== Quests ==" section of each NPC page ----------
# Each "=== Name ===" is one quest. Items in a sentence that talks about receiving/earning are rewards,
# other items are what has to be handed in. Quests of one NPC are chained in page order (roughly game order).
TECHNAME = {n["name"].lower(): k for k, n in nodes.items() if n["type"] == "tech" and n.get("name")}
REWARD = re.compile(r"\b(receiv\w*|rewards?|earn\w*|gains?|gives? you|you get|you'll get|you will get|in return|obtain\w*|unlock\w*)\b", re.I)
NEED = re.compile(r"\b(bring\w*|needs?|wants?|request\w*|deliver\w*|would like|asks?|hand\w*|give (?:him|her|them)|collect\w*|requires?|in exchange|must)\b", re.I)
HAPPY = re.compile(r"\{\{\s*happiness\s*\|\s*(\+?)\s*(\d+)\s*\}\}|(\d+)\s*\{\{\s*happiness\s*\}\}", re.I)
def qtext(s, title):
    s = re.sub(r"\{\{\s*PAGENAME\s*\}\}", title, s)
    s = re.sub(r"\{\{\s*happiness\s*\|\s*(\+?\s*\d+)\s*\}\}", lambda m: m.group(1).replace(" ", "") + " ♥", s, flags=re.I)
    s = re.sub(r"\{\{\s*happiness\s*\}\}", "♥", s, flags=re.I)
    s = re.sub(r"\{\{\s*quality\s*\|\s*(\w+)\s*\}\}", r"\1-quality", s, flags=re.I)
    s = re.sub(r"\{\{\s*(Graveyard Rating|Church Rating|Souls Room Capacity)\s*\}\}", lambda m: m.group(1).lower(), s, flags=re.I)
    s = re.sub(r"\{\{\s*(?:Day|Red Skull|White Skull)\s*\|?\s*([^}|]*)\}\}", r"\1", s, flags=re.I)
    return s
def reward_happiness(sent):
    tot = 0
    for plus, a, b in HAPPY.findall(sent):
        if plus or ((REWARD.search(sent) or re.search(r"\bfor\s+(\d+\s*)?\{\{\s*happiness", sent, re.I))
                    and not re.search(r"\b(need|require|if you have|at least)\b", sent, re.I)): tot += int(a or b)
    return tot
qcount = 0
for title, p in PAGES.items():
    if title not in nodes or nodes[title]["type"] != "npc": continue
    m = re.search(r"^==\s*Quests?\s*==\s*$(.*?)(?=^==[^=]|\Z)", p.get("wikitext", ""), re.M | re.S)
    if not m: continue
    parts = re.split(r"^===\s*(?!=)(.*?)\s*===\s*$", m.group(1), flags=re.M)
    prevs, seen = {}, collections.Counter()
    for i in range(1, len(parts), 2):
        head, body = parts[i], parts[i + 1]
        name = plain(re.sub(r"\{\{[^{}]*\}\}", "", head)).strip(" =")
        if not name or name.lower() in ("other cutscenes",): continue
        seen[name] += 1
        key = f"Quest: {title} / {name}" + (f" ({seen[name]})" if seen[name] > 1 else "")
        CUR = title
        dm = re.search(r"\((Game of Crone|Stranger Sins|Breaking Dead|Better Save Soul) DLC\)", name)
        body_txt = re.sub(r"<s>.*?</s>", "", body, flags=re.S).replace("{{PAGENAME}}", title)
        hap = (reward_happiness(head) + sum(reward_happiness(x) for x in re.split(r"(?<=[.!?])\s+|\n", body_txt))) or None
        paras = [plain(qtext(x, title)) for x in re.split(r"\n\s*\n|\n(?=[*#])", body_txt)]
        text = "\n\n".join(x for x in paras if len(x) > 3)[:1800]
        rpts = {}
        node(key, "quest", name=name, giver=title, order=qcount, dlc=slug(dm.group(1)) if dm else nodes[title].get("dlc"),
             happiness=hap, url=WIKI + title.replace(" ", "_") + "#" + re.sub(r"\s+", "_", name), summary=text[:300] or None, text=text or None)
        qcount += 1
        edge(title, key, "gives")
        for sent in re.split(r"(?<=[.!?])\s+|\n", body_txt):
            rw = bool(REWARD.search(sent))
            for it, q in item_refs(sent):
                if it and it != title and (rw or NEED.search(sent)): edge(key, it, "rewards" if rw else "requires", qty=q)
            if rw:
                for c, v in techpoints(sent).items(): rpts[c] = rpts.get(c, 0) + v
            for lm in re.finditer(r"\[\[[^\]|]*Tech Tree[^\]|]*(?:\|([^\]]*))?\]\]", sent):
                nm = re.sub(r'["“”]|\s*technolog(y|ies)\s*', "", lm.group(1) or "").strip().lower()
                if nm in TECHNAME: edge(key, TECHNAME[nm], "qunlocks")
        if rpts: nodes[key]["techpoints"] = rpts
        # chain base-game and each DLC separately, so hiding a DLC doesn't break the base chain
        d = nodes[key].get("dlc")
        if prevs.get(d): edge(prevs[d], key, "next")
        prevs[d] = key
print(qcount, "quests")

# tech prereq names that are not techs (typo / missing) -> drop edges to unknown
for (a, b, t, kw) in list(edges):
    if t == "prereq" and a not in nodes: edges.discard((a, b, t, kw))

# make sure every edge endpoint exists; unknown targets become stub items only if they are real pages
for (a, b, t, kw) in list(edges):
    for x in (a, b):
        if x not in nodes:
            if x in PAGES: node(x, "item", url=WIKI + x.replace(" ", "_"), summary=summary(PAGES[x].get("wikitext", "")))
            else: edges.discard((a, b, t, kw)); break

# junk / mis-typed nodes created from loose links
for t in ["?", "Items", "Farming", "Perks", "Science", "Faith", "Refugee Happiness", "Tavern reputation", "Wood wedge (duplicate)"]:
    nodes.pop(t, None)
for t in ["River", "The Dead Horse", "The Town", "Lighthouse", "Storehouse II", "Tavern table II"]:
    if t in nodes: nodes[t]["type"] = "location" if t in ("River", "The Dead Horse", "The Town", "Lighthouse") else "workstation"
# ---------- "Kiếm ở đâu": ways to obtain an item ----------
# ways: activity codes shown as labels; found_in: item -> location; provides: npc -> item (gives or sells, per infobox).
ACT = {"alchemy": "alchemy", "cooking": "cook", "farming": "farm", "mining": "mine", "fishing": "fish", "beekeeping": "bee",
       "morgue": "autopsy", "royal services": "royal", "foraging": "forage", "monsters": "drop", "exhumation": "exhume"}
CAT = {"Mined items": "mine", "Foragable items": "forage", "Crops": "farm", "Body parts": "autopsy", "Mob drops": "drop",
       "Fish": "fish", "Insects": "insect", "Unobtainable": "none", "Seeds": "farm"}
WHERE_VI = {"sea": "Biển", "apple trees": "Cây táo", "berry bushes": "Bụi quả mọng", "daytime flowers": "Hoa nở ban ngày",
            "nighttime flowers": "Hoa nở ban đêm", "clay pits": "Hố đất sét", "tree": "Cây", "trees": "Cây", "bushes": "Bụi cây",
            "ruined bookcases": "Giá sách đổ nát", "green slimes": "Slime xanh", "bat": "Dơi", "pots": "Chum vại", "graphite": "Than chì",
            "alchemy mill": "Cối xay giả kim", "iron maiden": "Iron Maiden", "workbench": "Bàn thợ", "dig spot": "Chỗ đào đất"}
def as_loc(name):
    for c in (canon(name), canon("The " + name)):
        if c in nodes and nodes[c]["type"] == "location": return c
    return None
for title, (src, cats, text) in SRC.items():
    if title not in nodes: continue
    ways, notes = [], []
    add = lambda w: ways.append(w) if w not in ways else None
    for c in cats:
        if c in CAT: add(CAT[c])
    if re.search(r"^==+\s*Fishing\s*==+", text, re.M): add("fish")
    for m in re.finditer(r"\[\[(?!File:)([^\]|#]*)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]", src):
        tgt, shown = canon(m.group(1)), (m.group(2) or m.group(1)).strip()
        key = m.group(1).strip().lower()
        if key in ACT:
            add(ACT[key])
            if ACT[key] == "drop" and shown.lower() != "monsters": notes.append(shown)
        elif tgt in nodes and nodes[tgt]["type"] == "location": edge(title, tgt, "found_in")
        elif tgt in nodes and nodes[tgt]["type"] == "npc": edge(tgt, title, "provides")
    rest = re.sub(r"\[\[[^\]]*\]\]|<[^>]+>|\{\{[^}]*\}\}", ",", src)
    for w in [x.strip(" .;") for x in re.split(r"[,/]| and |\n", rest)]:
        if not w or w in ("?", "None"): continue
        if w.lower() in ACT: add(ACT[w.lower()]); continue
        loc = as_loc(w)
        if loc: edge(title, loc, "found_in")
        else: notes.append(w)
    if ways: nodes[title]["ways"] = ways
    notes = [x for x in dict.fromkeys(notes) if len(x) > 2 and x.lower() not in ("or", "and", "workstations")]
    if notes: nodes[title]["where"] = [[x, WHERE_VI.get(x.lower(), "")] for x in notes]
# fish: the fishing table names the spots; link them as locations too
for title, (src, cats, text) in SRC.items():
    m = re.search(r"^==+\s*Fishing\s*==+\s*$(.*?)(?=^==[^=]|\Z)", text, re.M | re.S)
    if m and title in nodes:
        for l in links(m.group(1)):
            if l in nodes and nodes[l]["type"] == "location": edge(title, l, "found_in")

edges = {e for e in edges if e[0] in nodes and e[1] in nodes}
recipes = {k: r for k, r in recipes.items() if r["output"] in nodes and all(i["item"] in nodes for i in r["inputs"]) and (not r["station"] or r["station"] in nodes)}

# Vietnamese glossary (draft machine translation, reviewed = false until checked by a human)
VI = {}
for f in pathlib.Path("glossary").glob("vi.*.json"): VI.update(json.load(open(f)))
for t, n in nodes.items():
    key = n.get("name") or t
    if key in VI: n["vi"] = VI[key]

# id collision check
ids = collections.Counter(n["id"] for n in nodes.values())
for n in nodes.values():
    if ids[n["id"]] > 1: n["id"] = n["id"] + "-" + n["type"]

# drop timeless recipe duplicates when a timed recipe for the same output/station/ingredient set exists
timed = {(r["output"], r["station"], tuple(sorted(i["item"] for i in r["inputs"]))) for r in recipes.values() if r["time"]}
recipes = {k: r for k, r in recipes.items() if r["time"] or (r["output"], r["station"], tuple(sorted(i["item"] for i in r["inputs"]))) not in timed}
for n in nodes.values():
    m = re.search(r"\((Game of Crone|Stranger Sins|Breaking Dead|Better Save Soul) DLC\)", n.get("name") or n["title"])
    if m: n["dlc"] = slug(m.group(1))
idof = {t: n["id"] for t, n in nodes.items()}
for n in nodes.values():
    if n["type"] in ("tech", "quest"): n["title"] = n.pop("name", n["title"])
out = {
    "nodes": sorted(nodes.values(), key=lambda n: n["id"]),
    "edges": sorted([{"from": idof[a], "to": idof[b], "type": t, **(json.loads(kw) if kw else {})} for a, b, t, kw in edges],
                    key=lambda e: (e["from"], e["type"], e["to"])),
    "recipes": [{**r, "output": idof[r["output"]], "station": idof.get(r["station"]),
                 "inputs": [{"item": idof[i["item"]], "qty": i["qty"]} for i in r["inputs"]]} for r in recipes.values()],
}
OUT.write_text(json.dumps(out, ensure_ascii=False, indent=0))
print(collections.Counter(n["type"] for n in nodes.values()), collections.Counter(e["type"] for e in out["edges"]), len(out["recipes"]), "recipes")
