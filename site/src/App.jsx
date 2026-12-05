import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { icon, loadData, TYPES, TREES, POINTS, nameOf, subName, fold } from './data.js'
import EgoMap, { neighbours, SLOT_LABEL } from './EgoMap.jsx'

const T = {
  vi: { search: 'Tìm vật phẩm, bàn, công nghệ, NPC… (gõ không dấu cũng được)', info: 'Thông tin', map: 'Sơ đồ', tree: 'Cây chế tạo', unlock: 'Mở khóa',
        wiki: 'Xem trên wiki gốc', how: 'Cách làm', none: 'Chưa có dữ liệu', machine: 'Tên tiếng Việt là bản dịch nháp, có thể chưa sát với tên trong game', raw: 'Tổng nguyên liệu thô', at: 'tại', alt: 'cách khác', points: 'Điểm khi nghiên cứu', cost: 'Giá gốc', total: 'Tổng điểm cần để mở khóa', recent: 'Xem gần đây', browse: 'Duyệt theo loại', all: 'Tất cả', more: 'Xem thêm', less: 'Thu gọn', trail: 'Đã xem' },
  en: { search: 'Search items, workstations, technologies, NPCs…', info: 'Info', map: 'Map', tree: 'Crafting tree', unlock: 'Unlock',
        wiki: 'View on the original wiki', how: 'How to make', none: 'No data yet', machine: '', raw: 'Total raw materials', at: 'at', alt: 'alternatives', points: 'Points when studied', cost: 'Base price', total: 'Total points to unlock', recent: 'Recently viewed', browse: 'Browse by type', all: 'All', more: 'Show more', less: 'Show less', trail: 'Visited' },
}
const pts = (p) => Object.entries(p || {}).map(([k, v]) => <span key={k} className={`pt pt-${k}`} title={`Điểm ${POINTS[k] || k}`}>{v}</span>)
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} } }

function useRoute() {
  const parse = () => {
    const [path, q] = location.hash.replace(/^#\/?/, '').split('?')
    const [kind, id] = path.split('/')
    return { kind: kind || 'home', id, view: new URLSearchParams(q).get('view') }
  }
  const [r, setR] = useState(parse)
  useEffect(() => { const f = () => { setR(parse()); window.scrollTo(0, 0) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  return r
}
const go = (id) => { location.hash = `/n/${id}` }
const useWide = () => {
  const q = '(min-width: 900px)'
  const [w, setW] = useState(() => matchMedia(q).matches)
  useEffect(() => { const m = matchMedia(q); const f = () => setW(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [])
  return w
}

function Icon({ n, size = 24 }) {
  const src = n.icon ? icon(n.id) : null
  return src ? <img className="ic" src={src} alt="" width={size} height={size} /> : <span className="dot" style={{ '--c': TYPES[n.type].color }} />
}

function Chip({ data, id, lang, qty, note }) {
  const n = data.byId.get(id)
  if (!n) return null
  return (
    <a className="chip" href={`#/n/${id}`} style={{ '--c': TYPES[n.type].color }} title={subName(n, lang) || ''}>
      <Icon n={n} />
      <span>{qty ? <b>{qty}× </b> : null}{nameOf(n, lang)}{note ? <small> {note}</small> : null}</span>
    </a>
  )
}

function Search({ data, lang, big }) {
  const [q, setQ] = useState('')
  const [hi, setHi] = useState(0)
  const [open, setOpen] = useState(false)
  const inp = useRef(null)
  const res = useMemo(() => {
    const s = q.trim()
    if (!s) return []
    let r = data.search.search(fold(s))
    if (!r.length) r = data.search.search(fold(s), { combineWith: 'OR' })
    return r.slice(0, 10).map((x) => data.byId.get(x.id))
  }, [q, data])
  useEffect(() => {
    const k = (e) => { if (e.key === '/' && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) { e.preventDefault(); inp.current.focus() } }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  }, [])
  const pick = (n) => { setQ(''); setOpen(false); inp.current.blur(); go(n.id) }
  return (
    <div className={`search${big ? ' big' : ''}`} role="search">
      <svg className="mag" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
      <input ref={inp} id={big ? 'q-home' : 'q'} value={q} placeholder={T[lang].search} aria-label="Tìm kiếm" autoComplete="off" enterKeyHint="search"
        onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        onChange={(e) => { setQ(e.target.value); setHi(0); setOpen(true) }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(h + 1, res.length - 1)) }
          if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)) }
          if (e.key === 'Enter' && res[hi]) pick(res[hi])
          if (e.key === 'Escape') { setQ(''); inp.current.blur() }
        }} />
      {q && <button className="clear" aria-label="Xóa" onMouseDown={(e) => { e.preventDefault(); setQ(''); inp.current.focus() }}>×</button>}
      {!big && <kbd className="hint">/</kbd>}
      {open && q.trim() && (
        <ul className="results">
          {res.map((n, i) => (
            <li key={n.id} className={i === hi ? 'on' : ''} onMouseDown={() => pick(n)} onMouseEnter={() => setHi(i)}>
              <Icon n={n} size={32} />
              <span className="nm">{nameOf(n, lang)}{subName(n, lang) && <small>{subName(n, lang)}</small>}</span>
              <span className="ty" style={{ color: TYPES[n.type].color }}>{TYPES[n.type][lang]}{n.tree ? ` · ${lang === 'vi' ? TREES[n.tree] : n.tree}` : n.giver ? ` · ${n.giver}` : ''}</span>
            </li>
          ))}
          {res.length === 0 && <li className="empty">Không tìm thấy “{q}”. Thử gõ tên tiếng Anh, hoặc một từ ngắn hơn.</li>}
        </ul>
      )}
    </div>
  )
}

// Recipes grouped by workstation, so Furnace I/II/III variants read as one block each.
function Recipes({ data, list, lang, rows }) {
  const t = T[lang]
  const [all, setAll] = useState(false)
  if (!list?.length) return null
  const groups = new Map()
  for (const r of (rows && !all ? list.slice(0, rows) : list)) { const k = r.station || ''; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r) }
  const entries = [...groups]
  const shown = all || rows ? entries : entries.slice(0, 3)
  return (
    <>
      <ul className="recipes">
        {shown.map(([st, rs]) => (
          <li key={st}>
            <div className="rhead">{st ? <>{t.at} <Chip data={data} id={st} lang={lang} /></> : <span className="muted">{rs[0].build ? 'Chi phí xây' : 'Không ghi bàn chế tạo'}</span>}</div>
            {rs.map((r, i) => (
              <div className="rrow" key={i}>
                <div className="chips">{r.inputs.map((x) => <Chip key={x.item} data={data} id={x.item} qty={x.qty} lang={lang} />)}</div>
                <div className="rmeta">{r.qty > 1 && <span>ra {r.qty}</span>}{r.time && <span>⏱ {r.time}</span>}</div>
              </div>
            ))}
          </li>
        ))}
      </ul>
      {rows ? (list.length > rows && <button className="more" onClick={() => setAll(!all)}>{all ? t.less : `${t.more} (${list.length - rows} cách khác)`}</button>)
        : (entries.length > 3 && <button className="more" onClick={() => setAll(!all)}>{all ? t.less : `${t.more} (${entries.length - 3})`}</button>)}
    </>
  )
}

function ChipGroup({ data, members, lang, qtyOut, cap = 14 }) {
  const [all, setAll] = useState(false)
  const list = [...members]
  const shown = all ? list : list.slice(0, cap)
  return (
    <>
      <div className="chips">{shown.map(([id, e]) => <Chip key={id} data={data} id={id} lang={lang} qty={qtyOut ? e.qty : null} />)}</div>
      {list.length > cap && <button className="more" onClick={() => setAll(!all)}>{all ? T[lang].less : `${T[lang].more} (${list.length - cap})`}</button>}
    </>
  )
}

// "Cần gì để có" vs "Dùng để làm gì": the two questions people click an item for.
const NEED_KEYS = ['in:prereq', 'in:unlocks', 'in:qunlocks', 'in:sells', 'in:rewards']
const USE_KEYS = ['out:ingredient', 'in:requires', 'out:crafted_at', 'out:unlocks', 'out:prereq', 'in:buys', 'out:sells', 'out:buys', 'in:located_in', 'in:found_in']
const USE_LABEL = { 'out:ingredient': 'Nguyên liệu để làm', 'in:buys': 'Bán được cho', 'in:found_in': 'Vật phẩm kiếm được ở đây' }
const QTY_KEYS = ['out:ingredient', 'out:requires', 'out:rewards']
const WAYS = {
  alchemy: ['⚗', 'Điều chế giả kim'], cook: ['🍳', 'Nấu ăn'], farm: ['🌱', 'Trồng trọt'], mine: ['⛏', 'Khai thác mỏ'],
  fish: ['🎣', 'Câu cá'], bee: ['🐝', 'Nuôi ong'], autopsy: ['🔪', 'Mổ xác ở nhà xác'], royal: ['👑', 'Dịch vụ hoàng gia'],
  forage: ['🌿', 'Hái lượm'], drop: ['⚔', 'Rơi ra khi đánh quái'], exhume: ['⚰', 'Đào mộ'], insect: ['🦋', 'Bắt côn trùng'],
  none: ['✕', 'Không kiếm được trong game'],
}
const FIND_KEYS = ['out:found_in', 'in:sells', 'in:provides', 'in:rewards']

// Every way to get hold of an item, in one place: activities, places, NPCs, quests, and the stations that craft it.
function WhereToGet({ data, n, lang, groups, grp, recipes }) {
  const stations = [...new Set(recipes.map((r) => r.station).filter(Boolean))]
  const keys = FIND_KEYS.filter((k) => groups.has(k))
  const ways = n.ways || []
  const empty = !ways.length && !n.where && !keys.length && !stations.length
  return (
    <section className="big find">
      <h2><span className="ico">⌖</span> {lang === 'vi' ? 'Kiếm ở đâu' : 'Where to get it'}</h2>
      {n.raw && !recipes.length && <p className="note">Nguyên liệu thô: thu thập, khai thác hoặc trồng, không chế tạo.</p>}
      {ways.length > 0 && <div className="ways">{ways.map((w) => WAYS[w] && <span key={w} className={`way way-${w}`}><i>{WAYS[w][0]}</i>{lang === 'vi' ? WAYS[w][1] : w}</span>)}</div>}
      {n.where && <p className="where">{lang === 'vi' ? 'Nguồn: ' : 'Source: '}{n.where.map(([en, vi]) => (lang === 'vi' && vi ? `${vi} (${en})` : en)).join(', ')}</p>}
      {stations.length > 0 && <div className="sub"><h3>Chế tạo tại <span className="count">{stations.length}</span></h3><div className="chips">{stations.map((s) => <Chip key={s} data={data} id={s} lang={lang} />)}</div></div>}
      {keys.map((k) => grp(k))}
      {empty && <p className="muted">Wiki chưa ghi nơi kiếm món này. Có thể nhặt được khi khám phá hoặc nhận trong cốt truyện.</p>}
    </section>
  )
}
const QUEST_KEYS = ['in:gives', 'in:next', 'out:requires', 'out:rewards', 'out:qunlocks', 'out:next']

function QuestList({ data, ids, lang }) {
  const qs = ids.map((i) => data.byId.get(i)).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  return (
    <ol className="qlist">
      {qs.map((q) => {
        const need = (data.out.get(q.id) || []).filter((e) => e.type === 'requires')
        return (
          <li key={q.id}>
            <Chip data={data} id={q.id} lang={lang} />
            {(need.length > 0 || q.happiness) && <span className="qmeta">{need.length > 0 && <>cần {need.map((e) => `${e.qty > 1 ? e.qty + '× ' : ''}${nameOf(data.byId.get(e.to), lang)}`).join(', ')}</>}{q.happiness ? <span className="heart"> · +{q.happiness} ♥</span> : null}</span>}
          </li>
        )
      })}
    </ol>
  )
}

function QuestInfo({ data, n, lang, groups, grp }) {
  return (
    <>
      <section className="big need">
        <h2><span className="ico">!</span> {lang === 'vi' ? 'Cần làm gì' : 'What to do'}</h2>
        {['in:gives', 'in:next', 'out:requires'].filter((k) => groups.has(k)).map((k) => grp(k))}
        {n.text && <div className="sub"><h3>Hướng dẫn trên wiki (tiếng Anh)</h3><div className="qtext" lang="en">{n.text.split('\n\n').map((p, i) => <p key={i}>{p}</p>)}</div></div>}
      </section>
      <section className="big use">
        <h2><span className="ico">★</span> {lang === 'vi' ? 'Phần thưởng' : 'Rewards'}</h2>
        {n.happiness ? <div className="sub"><h3>Thiện cảm (♥) với {n.giver}</h3><span className="heart big">+{n.happiness} ♥</span></div> : null}
        {n.techpoints && Object.keys(n.techpoints).length > 0 && <div className="sub"><h3>Điểm nghiên cứu</h3><div>{pts(n.techpoints)}</div></div>}
        {['out:rewards', 'out:qunlocks', 'out:next'].filter((k) => groups.has(k)).map((k) => grp(k, k === 'out:rewards' ? 'Vật phẩm nhận được' : null))}
        {!n.happiness && !groups.has('out:rewards') && !groups.has('out:qunlocks') && <p className="muted">Wiki không ghi phần thưởng cụ thể, xem phần hướng dẫn.</p>}
      </section>
    </>
  )
}
function NeedsUses({ data, n, lang, compact, rows = 0 }) {
  const t = T[lang]
  const groups = neighbours(data, n.id)
  const all = data.recipesOf.get(n.id) || []
  const recipes = all.filter((r) => !r.build), build = all.filter((r) => r.build)
  const isItem = n.type === 'item'
  const needs = NEED_KEYS.filter((k) => groups.has(k) && !(isItem && FIND_KEYS.includes(k)))
  const uses = USE_KEYS.filter((k) => groups.has(k))
  const other = [...groups.keys()].filter((k) => k !== 'in:ingredient' && k !== 'in:crafted_at' && !NEED_KEYS.includes(k) && !USE_KEYS.includes(k) && !(isItem && FIND_KEYS.includes(k)))
  const hasNeed = recipes.length || build.length || needs.length || (n.type === 'tech' && n.techpoints && Object.keys(n.techpoints).length)
  const grp = (k, label) => (
    <div className="sub" key={k}>
      <h3>{label || SLOT_LABEL[k] || k} <span className="count">{groups.get(k).size}</span></h3>
      <ChipGroup data={data} members={groups.get(k)} lang={lang} qtyOut={QTY_KEYS.includes(k)} cap={compact ? 10 : 14} />
    </div>
  )
  if (n.type === 'quest') return <QuestInfo data={data} n={n} lang={lang} groups={groups} grp={grp} />
  if (n.type === 'npc') {
    const quests = groups.has('out:gives') ? [...groups.get('out:gives').keys()] : []
    const rest = [...groups.keys()].filter((k) => k !== 'out:gives')
    return (
      <>
        <section className="big need">
          <h2><span className="ico">!</span> Nhiệm vụ giao <span className="count">{quests.length}</span></h2>
          {quests.length ? <QuestList data={data} ids={quests} lang={lang} /> : <p className="muted">Không giao nhiệm vụ nào (theo wiki).</p>}
        </section>
        {rest.length > 0 && <section className="big use"><h2><span className="ico">⇄</span> Mua bán và nơi ở</h2>{rest.map((k) => grp(k))}</section>}
      </>
    )
  }
  return (
    <>
      {isItem && <WhereToGet data={data} n={n} lang={lang} groups={groups} grp={grp} recipes={recipes} />}
      {!(isItem && !hasNeed) && (
      <section className="big need">
        <h2><span className="ico">⚒</span> {isItem ? (lang === 'vi' ? 'Cần gì để làm ra' : 'How to make it') : (lang === 'vi' ? 'Cần gì để có' : 'How to get it')}</h2>
        {n.type === 'tech' && n.techpoints && Object.keys(n.techpoints).length > 0 && <div className="sub"><h3>Điểm nghiên cứu cần</h3><div>{pts(n.techpoints)}</div></div>}
        {build.length > 0 && <div className="sub"><h3>Chi phí xây dựng</h3><Recipes data={data} list={build} lang={lang} /></div>}
        {recipes.length > 0 && <div className="sub"><h3>{t.how} <span className="count">{recipes.length}</span></h3><Recipes data={data} list={recipes} lang={lang} rows={compact ? 3 : rows} /></div>}
        {needs.map((k) => grp(k))}
        {!hasNeed && !(n.type === 'item' && n.raw) && <p className="muted">{n.type === 'item' ? 'Không chế tạo được, xem phần Kiếm ở đâu.' : 'Không cần gì đặc biệt.'}</p>}
      </section>
      )}
      <section className="big use">
        <h2><span className="ico">➜</span> {lang === 'vi' ? 'Dùng để làm gì' : 'What it is for'}</h2>
        {uses.map((k) => grp(k, USE_LABEL[k]))}
        {!uses.length && <p className="muted">{n.type === 'item' ? 'Không dùng làm nguyên liệu cho công thức nào. Thường để bán, dùng trực tiếp hoặc nộp nhiệm vụ.' : 'Chưa có dữ liệu.'}</p>}
      </section>
      {!compact && other.length > 0 && <section className="big"><h2>Thông tin khác</h2>{other.map((k) => grp(k))}</section>}
    </>
  )
}

function Detail({ data, n, lang, side }) {
  const t = T[lang]
  return (
    <div className="detail">
      <div className="dhead">
        {n.icon ? <img src={icon(n.id)} alt="" /> : <span className="bigdot" style={{ background: TYPES[n.type].color }} />}
        <div>
          <div className="type" style={{ color: TYPES[n.type].color }}>{TYPES[n.type][lang]}{n.tree ? ` · ${lang === 'vi' ? 'Cây ' + TREES[n.tree] : n.tree + ' tree'}` : ''}</div>
          <h1>{nameOf(n, lang)}</h1>
          {subName(n, lang) && <div className="en">{subName(n, lang)}</div>}
        </div>
      </div>
      <dl className="facts">
        {n.techpoints && Object.keys(n.techpoints).length > 0 && <><dt>{n.type === 'tech' ? 'Chi phí nghiên cứu' : t.points}</dt><dd>{pts(n.techpoints)}</dd></>}
        {n.requirement && <><dt>Điều kiện</dt><dd>{n.requirement}</dd></>}
        {n.cost && <><dt>{t.cost}</dt><dd>{n.cost}</dd></>}
        {n.role && <><dt>Vai trò</dt><dd>{n.role}</dd></>}
        {n.vendor && <><dt>Buôn bán</dt><dd>{n.vendor}</dd></>}
        {n.footprint && <><dt>Kích thước</dt><dd>{n.footprint}</dd></>}
        {n.stack && <><dt>Xếp tối đa</dt><dd>{n.stack} / ô</dd></>}
      </dl>
      <NeedsUses data={data} n={n} lang={lang} rows={side ? 4 : 0} />
      {n.summary && n.type !== 'quest' && <details className="summary"><summary>Mô tả trên wiki (tiếng Anh)</summary><p lang="en">{n.summary}</p></details>}
      <p className="src">{n.url && <a href={n.url} target="_blank" rel="noreferrer">{t.wiki} ↗</a>}{lang === 'vi' && n.vi && <span className="muted small"> · {t.machine}</span>}</p>
    </div>
  )
}

function pickRecipe(data, id) {
  const rs = (data.recipesOf.get(id) || []).filter((r) => !r.build || data.byId.get(id).type === 'workstation')
  return rs.find((r) => r.build) || rs.find((r) => r.time) || rs[0]
}
function CraftTree({ data, id, lang }) {
  const t = T[lang]
  const raw = new Map()
  const walk = (iid, qty, path, depth) => {
    const r = depth < 7 && !path.has(iid) && !(depth > 0 && data.byId.get(iid).raw) ? pickRecipe(data, iid) : null
    if (!r) { raw.set(iid, (raw.get(iid) || 0) + qty); return { iid, qty } }
    const times = Math.ceil(qty / (r.qty || 1))
    const p = new Set(path).add(iid)
    return { iid, qty, r, alts: (data.recipesOf.get(iid) || []).length - 1, kids: r.inputs.map((x) => walk(x.item, x.qty * times, p, depth + 1)) }
  }
  const root = walk(id, 1, new Set(), 0)
  if (!root.r) return <p className="muted pad">Mục này không chế tạo được: thu thập, mua hoặc rơi ra.</p>
  const Node = ({ x, top }) => (
    <li>
      <Chip data={data} id={x.iid} lang={lang} qty={top ? null : x.qty} />
      {x.r?.station && <small className="muted"> {t.at} {nameOf(data.byId.get(x.r.station), lang)}</small>}
      {x.alts > 0 && <small className="muted"> · {x.alts} {t.alt}</small>}
      {x.kids && <ul>{x.kids.map((k, i) => <Node key={i} x={k} />)}</ul>}
    </li>
  )
  return (
    <div className="pad">
      <h2>{t.raw}</h2>
      <div className="chips">{[...raw].sort((a, b) => b[1] - a[1]).map(([iid, q]) => <Chip key={iid} data={data} id={iid} qty={q} lang={lang} />)}</div>
      <h2>Các bước</h2>
      <ul className="tree"><Node x={root} top /></ul>
      <p className="muted small">Mỗi bước dùng công thức đầu tiên trên wiki. Mở từng mục để xem các cách khác.</p>
    </div>
  )
}

function UnlockPath({ data, id, lang }) {
  const t = T[lang]
  const n = data.byId.get(id)
  const starts = n.type === 'tech' ? [id] : (data.inc.get(id) || []).filter((e) => e.type === 'unlocks').map((e) => e.from)
  if (!starts.length) return <p className="muted pad">Không cần nghiên cứu công nghệ nào (hoặc wiki chưa ghi).</p>
  const order = [], seen = new Set()
  const visit = (tid) => {
    if (seen.has(tid)) return; seen.add(tid)
    for (const e of data.inc.get(tid) || []) if (e.type === 'prereq') visit(e.from)
    order.push(tid)
  }
  starts.forEach(visit)
  const total = {}
  for (const tid of order) for (const [k, v] of Object.entries(data.byId.get(tid).techpoints || {})) total[k] = (total[k] || 0) + v
  return (
    <div className="pad">
      <p className="total">{t.total}: {Object.keys(total).length ? pts(total) : <span className="muted">miễn phí</span>}</p>
      <ol className="path">
        {order.map((tid) => {
          const tn = data.byId.get(tid)
          return <li key={tid}><Chip data={data} id={tid} lang={lang} /> {pts(tn.techpoints)}<div className="muted small">{lang === 'vi' ? 'Cây ' + TREES[tn.tree] : tn.tree}{tn.requirement ? ` · ${tn.requirement}` : ''}</div></li>
        })}
      </ol>
      <p className="muted small">Học từ trên xuống. Điểm: <span className="pt pt-red">đỏ</span> <span className="pt pt-green">xanh lá</span> <span className="pt pt-blue">xanh dương</span></p>
    </div>
  )
}

function Browse({ data, lang, type }) {
  const [f, setF] = useState('')
  const list = useMemo(() => {
    const ff = fold(f.trim())
    return data.nodes.filter((n) => n.type === type && (!ff || fold(n.vi || '').includes(ff) || fold(n.title).includes(ff) || fold(n.giver || '').includes(ff)))
      .sort((a, b) => type === 'quest' ? a.giver.localeCompare(b.giver) || a.order - b.order : nameOf(a, lang).localeCompare(nameOf(b, lang), 'vi'))
  }, [data, type, f, lang])
  const groups = new Map()
  for (const n of list) { const k = type === 'tech' ? (lang === 'vi' ? TREES[n.tree] : n.tree) : type === 'quest' ? n.giver : fold(nameOf(n, lang))[0]?.toUpperCase() || '#'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(n) }
  return (
    <main className="browse">
      <nav className="typetabs">{Object.entries(TYPES).map(([k, v]) => <a key={k} href={`#/list/${k}`} className={k === type ? 'on' : ''} style={{ '--c': v.color }}>{v[lang]}</a>)}</nav>
      <input className="filter" id="filter" value={f} onChange={(e) => setF(e.target.value)} placeholder={`Lọc ${TYPES[type][lang].toLowerCase()}…`} aria-label="Lọc" />
      <p className="muted small">{list.length} mục</p>
      {[...groups].map(([k, ns]) => (
        <section key={k}><h2>{k}</h2><div className="chips">{ns.map((n) => <Chip key={n.id} data={data} id={n.id} lang={lang} />)}</div></section>
      ))}
    </main>
  )
}

function Home({ data, lang, recent }) {
  const counts = {}
  for (const n of data.nodes) counts[n.type] = (counts[n.type] || 0) + 1
  const starters = ['iron-ingot', 'furnace', 'nails', 'flitch', 'beer', 'corpse', 'gerry', 'krezvold', 'quest-bishop-bowls-for-the-soup-kitchen', 'the-graveyard'].filter((i) => data.byId.has(i))
  return (
    <main className="home">
      <section className="hero">
        <h1>Sổ tay Người giữ mộ</h1>
        <p>Tra nhanh mọi thứ trong <b>Graveyard Keeper</b>: làm từ gì, chế ở bàn nào, cần học công nghệ gì, ai bán, nhiệm vụ của từng NPC. Bấm vào bất kỳ ô nào để xem cần gì để có và dùng để làm gì.</p>
        <Search data={data} lang={lang} big />
        <div className="chips center"><span className="muted small">Thử:</span>{starters.map((i) => <Chip key={i} data={data} id={i} lang={lang} />)}</div>
      </section>
      {recent.length > 0 && (
        <section><h2>{T[lang].recent}</h2><div className="chips">{recent.filter((i) => data.byId.has(i)).map((i) => <Chip key={i} data={data} id={i} lang={lang} />)}</div></section>
      )}
      <section>
        <h2>{T[lang].browse}</h2>
        <div className="cats">
          {Object.entries(TYPES).map(([k, v]) => (
            <a key={k} href={`#/list/${k}`} className="cat" style={{ '--c': v.color }}><b>{counts[k] || 0}</b><span>{v[lang]}</span></a>
          ))}
        </div>
      </section>
      <section>
        <h2>Cây công nghệ</h2>
        <div className="trees">
          {Object.keys(TREES).filter((tr) => data.nodes.some((n) => n.tree === tr)).map((tr) => {
            const roots = data.nodes.filter((n) => n.tree === tr && !(data.inc.get(n.id) || []).some((e) => e.type === 'prereq'))
            return (
              <div key={tr} className="treebox">
                <b>{lang === 'vi' ? TREES[tr] : tr}</b> <span className="muted small">{data.nodes.filter((n) => n.tree === tr).length} công nghệ</span>
                <div className="chips">{roots.slice(0, 4).map((n) => <Chip key={n.id} data={data} id={n.id} lang={lang} />)}</div>
              </div>
            )
          })}
        </div>
      </section>
      <section className="howto">
        <h2>Cách dùng</h2>
        <ol>
          <li><b>Bấm vào bất kỳ ô nào</b> để chuyển sang trang của món đó. Cột bên phải cho biết <b>cần gì để có</b> nó và nó <b>dùng để làm gì</b> (trên điện thoại là tab Thông tin).</li>
          <li>Gõ tên vào ô tìm kiếm, tiếng Việt có dấu, không dấu hay tiếng Anh đều được. Bấm <kbd>/</kbd> để tìm nhanh từ bất kỳ trang nào.</li>
          <li><b>Sơ đồ</b>: nguyên liệu bên trái, thứ làm ra bên phải, bàn và công nghệ ở trên, NPC và địa điểm ở dưới.</li>
          <li><b>Cây chế tạo</b>: tổng nguyên liệu thô cần gom. <b>Mở khóa</b>: các công nghệ phải học theo thứ tự.</li>
        </ol>
      </section>
    </main>
  )
}

export default function App() {
  const [data, setData] = useState(null)
  const [err, setErr] = useState(null)
  const [lang, setLang] = useState(() => store.get('lang', 'vi'))
  const [recent, setRecent] = useState(() => store.get('recent', []))
  const [trail, setTrail] = useState([])
  const route = useRoute()
  const wide = useWide()
  useEffect(() => { loadData().then(setData, setErr) }, [])
  useEffect(() => { store.set('lang', lang); document.documentElement.lang = lang }, [lang])
  const n = data && route.kind === 'n' ? data.byId.get(route.id) : null
  useEffect(() => {
    if (!n) return
    setRecent((r) => { const x = [n.id, ...r.filter((i) => i !== n.id)].slice(0, 12); store.set('recent', x); return x })
    setTrail((tr) => { const i = tr.indexOf(n.id); return i >= 0 ? tr.slice(0, i + 1) : [...tr, n.id].slice(-6) })
  }, [n])
  useEffect(() => { document.title = n ? `${nameOf(n, lang)} – Sổ tay Graveyard Keeper` : 'Sổ tay Graveyard Keeper – tra cứu dạng mindmap' }, [n, lang])
  const onPick = useCallback((id) => go(id), [])
  const views = wide ? ['map', 'tree', 'unlock'] : ['info', 'map', 'tree', 'unlock']
  const view = views.includes(route.view) ? route.view : views[0]
  const canCraft = n && (data.recipesOf.get(n.id) || []).length > 0
  const canUnlock = n && (n.type === 'tech' || (data.inc.get(n.id) || []).some((e) => e.type === 'unlocks'))
  return (
    <div className="app">
      <header>
        <a href="#/" className="logo" aria-label="Trang chủ"><img src="favicon.svg" alt="" /> <span>Sổ tay <b>Graveyard Keeper</b></span></a>
        {data && route.kind !== 'home' && <Search data={data} lang={lang} />}
        <div className="lang" role="group" aria-label="Ngôn ngữ">
          <button className={lang === 'vi' ? 'on' : ''} onClick={() => setLang('vi')}>VI</button>
          <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button>
        </div>
      </header>
      {err && <p className="pad">Không tải được dữ liệu. Thử tải lại trang.</p>}
      {!data && !err && <div className="loading"><span className="spin" /> Đang tải dữ liệu…</div>}
      {data && route.kind === 'home' && <Home data={data} lang={lang} recent={recent} />}
      {data && route.kind === 'list' && TYPES[route.id] && <Browse data={data} lang={lang} type={route.id} />}
      {data && route.kind === 'n' && !n && <p className="pad">Không tìm thấy mục này. <a href="#/">Về trang chủ</a></p>}
      {n && (
        <main className="node">
          {trail.length > 1 && (
            <nav className="trail" aria-label={T[lang].trail}>
              {trail.map((id, i) => <span key={id}>{i > 0 && <i>›</i>}{id === n.id ? <b>{nameOf(data.byId.get(id), lang)}</b> : <a href={`#/n/${id}`}>{nameOf(data.byId.get(id), lang)}</a>}</span>)}
            </nav>
          )}
          <div className="cols">
            <div className="left">
              <nav className="tabs">
                {views.map((v) => {
                  const off = (v === 'tree' && !canCraft) || (v === 'unlock' && !canUnlock)
                  return <a key={v} href={`#/n/${n.id}?view=${v}`} className={`${view === v ? 'on' : ''}${off ? ' off' : ''}`}>{T[lang][v]}</a>
                })}
              </nav>
              {view === 'info' && <Detail data={data} n={n} lang={lang} />}
              {view === 'map' && <EgoMap data={data} id={n.id} lang={lang} onPick={onPick} wide={wide} />}
              {view === 'tree' && <CraftTree data={data} id={n.id} lang={lang} />}
              {view === 'unlock' && <UnlockPath data={data} id={n.id} lang={lang} />}
            </div>
            {wide && <aside className="side"><Detail data={data} n={n} lang={lang} side /></aside>}
          </div>
        </main>
      )}
      <footer>
        Dữ liệu từ <a href="https://graveyardkeeper.fandom.com/wiki/" target="_blank" rel="noreferrer">Graveyard Keeper Wiki</a> (Fandom), giấy phép <a href="https://creativecommons.org/licenses/by-nc-sa/3.0/" target="_blank" rel="noreferrer">CC BY-NC-SA</a>. Bản dịch tiếng Việt chia sẻ theo cùng giấy phép.
        Hình ảnh trong game © Lazy Bear Games / tinyBuild. Trang phi lợi nhuận, không liên kết với nhà phát triển. Hiện có nội dung game gốc, DLC sẽ bổ sung sau. <a href="https://github.com/paulquyenn/graveyard-keeper-wiki" target="_blank" rel="noreferrer">Mã nguồn</a>
      </footer>
    </div>
  )
}
