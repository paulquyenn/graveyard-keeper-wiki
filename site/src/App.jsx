import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { icon, loadData, TYPES, TREES, POINTS, nameOf, subName, fold } from './data.js'
import EgoMap, { neighbours, SLOT_LABEL } from './EgoMap.jsx'

const T = {
  vi: { search: 'Tìm vật phẩm, bàn chế tạo, công nghệ, NPC… (gõ không dấu cũng được)', map: 'Sơ đồ', tree: 'Cây chế tạo', unlock: 'Đường mở khóa',
        wiki: 'Xem trên wiki gốc', how: 'Cách làm', none: 'Chưa có dữ liệu', home: 'Trang chủ', machine: 'Tên tiếng Việt là bản dịch nháp, chưa duyệt', raw: 'Tổng nguyên liệu thô', at: 'tại', time: 'thời gian', alt: 'cách khác', points: 'Điểm nghiên cứu khi nghiên cứu', cost: 'Giá gốc', total: 'Tổng điểm cần để mở khóa' },
  en: { search: 'Search items, workstations, technologies, NPCs…', map: 'Map', tree: 'Crafting tree', unlock: 'Unlock path',
        wiki: 'View on the original wiki', how: 'How to make', none: 'No data yet', home: 'Home', machine: '', raw: 'Total raw materials', at: 'at', time: 'time', alt: 'alternatives', points: 'Tech points from studying', cost: 'Base price', total: 'Total points to unlock' },
}
const pts = (p) => Object.entries(p || {}).map(([k, v]) => <span key={k} className={`pt pt-${k}`} title={POINTS[k]}>{v}</span>)

function useRoute() {
  const parse = () => {
    const [path, q] = location.hash.replace(/^#\/?/, '').split('?')
    const [kind, id] = path.split('/')
    return { kind: kind || 'home', id, view: new URLSearchParams(q).get('view') || 'map' }
  }
  const [r, setR] = useState(parse)
  useEffect(() => { const f = () => { setR(parse()); window.scrollTo(0, 0) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  return r
}
const go = (id, view) => { location.hash = `/n/${id}${view && view !== 'map' ? `?view=${view}` : ''}` }

function Chip({ data, id, lang, qty, note }) {
  const n = data.byId.get(id)
  if (!n) return null
  return (
    <a className="chip" href={`#/n/${id}`} style={{ '--c': TYPES[n.type].color }}>
      {n.icon ? <img src={icon(id)} alt="" loading="lazy" /> : <span className="dot" />}
      <span>{qty ? <b>{qty}× </b> : null}{nameOf(n, lang)}{note ? <small> {note}</small> : null}</span>
    </a>
  )
}

function Search({ data, lang, autoFocus }) {
  const [q, setQ] = useState('')
  const [hi, setHi] = useState(0)
  const inp = useRef(null)
  const res = useMemo(() => (q.trim() ? data.search.search(fold(q)).slice(0, 12).map((r) => data.byId.get(r.id)) : []), [q, data])
  useEffect(() => {
    const k = (e) => { if (e.key === '/' && document.activeElement !== inp.current) { e.preventDefault(); inp.current.focus() } }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  }, [])
  const pick = (n) => { setQ(''); inp.current.blur(); go(n.id) }
  return (
    <div className="search">
      <input ref={inp} value={q} autoFocus={autoFocus} placeholder={T[lang].search} aria-label="Tìm kiếm"
        onChange={(e) => { setQ(e.target.value); setHi(0) }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(h + 1, res.length - 1)) }
          if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)) }
          if (e.key === 'Enter' && res[hi]) pick(res[hi])
          if (e.key === 'Escape') setQ('')
        }} />
      {res.length > 0 && (
        <ul className="results">
          {res.map((n, i) => (
            <li key={n.id} className={i === hi ? 'on' : ''} onMouseDown={() => pick(n)} onMouseEnter={() => setHi(i)}>
              {n.icon ? <img src={icon(n.id)} alt="" /> : <span className="dot" style={{ background: TYPES[n.type].color }} />}
              <span className="nm">{nameOf(n, lang)}{subName(n, lang) && <small>{subName(n, lang)}</small>}</span>
              <span className="ty" style={{ color: TYPES[n.type].color }}>{TYPES[n.type][lang]}{n.tree ? ` · ${lang === 'vi' ? TREES[n.tree] : n.tree}` : ''}</span>
            </li>
          ))}
        </ul>
      )}
      {q.trim() && res.length === 0 && <ul className="results"><li className="empty">Không tìm thấy “{q}”.</li></ul>}
    </div>
  )
}

function Recipes({ data, list, lang }) {
  const t = T[lang]
  if (!list?.length) return null
  return (
    <ul className="recipes">
      {list.map((r, i) => (
        <li key={i}>
          <div className="rhead">
            {r.station ? <>{t.at} <Chip data={data} id={r.station} lang={lang} /></> : <span className="muted">{r.build ? 'Chi phí xây' : 'Không rõ bàn'}</span>}
            {r.time && <span className="muted"> · {t.time} {r.time}</span>}
            {r.qty > 1 && <span className="muted"> · ra {r.qty}</span>}
          </div>
          <div className="chips">{r.inputs.map((x) => <Chip key={x.item} data={data} id={x.item} qty={x.qty} lang={lang} />)}</div>
        </li>
      ))}
    </ul>
  )
}

function Detail({ data, n, lang }) {
  const t = T[lang]
  const groups = neighbours(data, n.id)
  const recipes = (data.recipesOf.get(n.id) || []).filter((r) => !r.build)
  const build = (data.recipesOf.get(n.id) || []).filter((r) => r.build)
  const skip = new Set(['in:ingredient', 'in:crafted_at'])
  return (
    <aside className="detail">
      <div className="dhead">
        {n.icon && <img src={icon(n.id)} alt="" />}
        <div>
          <div className="type" style={{ color: TYPES[n.type].color }}>{TYPES[n.type][lang]}{n.tree ? ` · ${lang === 'vi' ? 'Cây ' + TREES[n.tree] : n.tree + ' tree'}` : ''}{n.category ? ` · ${n.category}` : ''}</div>
          <h1>{nameOf(n, lang)}</h1>
          {subName(n, lang) && <div className="en">{subName(n, lang)}</div>}
        </div>
      </div>
      <dl className="facts">
        {n.techpoints && Object.keys(n.techpoints).length > 0 && <><dt>{n.type === 'tech' ? 'Chi phí nghiên cứu' : t.points}</dt><dd>{pts(n.techpoints)}</dd></>}
        {n.requirement && <><dt>Điều kiện</dt><dd>{n.requirement}</dd></>}
        {n.cost && <><dt>{t.cost}</dt><dd>{n.cost}</dd></>}
        {n.stack && <><dt>Số lượng tối đa mỗi ô</dt><dd>{n.stack}</dd></>}
        {n.role && <><dt>Vai trò</dt><dd>{n.role}</dd></>}
        {n.vendor && <><dt>Buôn bán</dt><dd>{n.vendor}</dd></>}
        {n.footprint && <><dt>Kích thước</dt><dd>{n.footprint}</dd></>}
      </dl>
      {n.summary && <p className="summary" lang="en">{n.summary}</p>}
      {build.length > 0 && <section><h2>Chi phí xây dựng</h2><Recipes data={data} list={build} lang={lang} /></section>}
      {recipes.length > 0 && <section><h2>{t.how} <span className="count">{recipes.length}</span></h2><Recipes data={data} list={recipes} lang={lang} /></section>}
      {[...groups].filter(([k]) => !skip.has(k)).map(([k, m]) => (
        <section key={k}>
          <h2>{SLOT_LABEL[k] || k} <span className="count">{m.size}</span></h2>
          <div className="chips">{[...m].map(([id, e]) => <Chip key={id} data={data} id={id} lang={lang} qty={k === 'out:ingredient' ? e.qty : null} />)}</div>
        </section>
      ))}
      {n.url && <p className="src"><a href={n.url} target="_blank" rel="noreferrer">{t.wiki} ↗</a></p>}
      {lang === 'vi' && n.vi && <p className="muted small">{t.machine}.</p>}
    </aside>
  )
}

// ---- crafting tree: expand the first recipe of each item down to raw materials ----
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
  if (!root.r) return <p className="muted pad">{t.none}: vật phẩm này không chế tạo được (thu thập, mua hoặc rơi ra).</p>
  const Node = ({ x, top }) => (
    <li>
      <Chip data={data} id={x.iid} lang={lang} qty={top ? null : x.qty} note={x.r?.station ? `— ${t.at} ${nameOf(data.byId.get(x.r.station), lang)}` : ''} />
      {x.alts > 0 && <small className="muted"> ({x.alts} {t.alt})</small>}
      {x.kids && <ul>{x.kids.map((k, i) => <Node key={i} x={k} />)}</ul>}
    </li>
  )
  return (
    <div className="pad">
      <ul className="tree"><Node x={root} top /></ul>
      <h2>{t.raw}</h2>
      <div className="chips">{[...raw].sort((a, b) => b[1] - a[1]).map(([iid, q]) => <Chip key={iid} data={data} id={iid} qty={q} lang={lang} />)}</div>
      <p className="muted small">Mỗi bước dùng công thức đầu tiên trên wiki; mở từng vật phẩm để xem các cách khác.</p>
    </div>
  )
}

// ---- unlock path: techs that unlock this, and their prerequisite chain ----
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
      <p>{t.total}: {pts(total)}</p>
      <ol className="path">
        {order.map((tid) => {
          const tn = data.byId.get(tid)
          return <li key={tid}><Chip data={data} id={tid} lang={lang} /> <span className="muted small">{lang === 'vi' ? TREES[tn.tree] : tn.tree}</span> {pts(tn.techpoints)} {tn.requirement && <span className="muted small">— {tn.requirement}</span>}</li>
        })}
      </ol>
      <p className="muted small">Học theo thứ tự từ trên xuống.</p>
    </div>
  )
}

function Home({ data, lang }) {
  const counts = {}
  for (const n of data.nodes) counts[n.type] = (counts[n.type] || 0) + 1
  const trees = Object.keys(TREES).filter((tr) => data.nodes.some((n) => n.tree === tr))
  const starters = ['iron-ingot', 'furnace', 'nails', 'flitch', 'beer', 'corpse', 'gerry', 'krezvold', 'the-concept-of-wood-tech', 'graveyard'].filter((i) => data.byId.has(i))
  return (
    <main className="home">
      <section className="hero">
        <h1>Sổ tay Người giữ mộ</h1>
        <p>Tra cứu mọi thứ trong <b>Graveyard Keeper</b>: thứ gì làm từ gì, chế ở bàn nào, cần nghiên cứu công nghệ gì, ai bán. Mỗi kết quả là một sơ đồ, bấm vào nút bất kỳ để đi tiếp.</p>
        <Search data={data} lang={lang} autoFocus />
        <div className="chips center">{starters.map((i) => <Chip key={i} data={data} id={i} lang={lang} />)}</div>
      </section>
      <section className="cats">
        {Object.entries(TYPES).map(([k, v]) => (
          <div key={k} className="cat" style={{ '--c': v.color }}><b>{counts[k] || 0}</b><span>{v[lang]}</span></div>
        ))}
      </section>
      <section>
        <h2>Cây công nghệ</h2>
        <div className="trees">
          {trees.map((tr) => (
            <details key={tr} className="treebox">
              <summary>{lang === 'vi' ? TREES[tr] : tr} <span className="muted">{data.nodes.filter((n) => n.tree === tr).length}</span></summary>
              <div className="chips">{data.nodes.filter((n) => n.tree === tr && !(data.inc.get(n.id) || []).some((e) => e.type === 'prereq')).map((n) => <Chip key={n.id} data={data} id={n.id} lang={lang} note="(gốc)" />)}
                {data.nodes.filter((n) => n.tree === tr && (data.inc.get(n.id) || []).some((e) => e.type === 'prereq')).map((n) => <Chip key={n.id} data={data} id={n.id} lang={lang} />)}</div>
            </details>
          ))}
        </div>
      </section>
    </main>
  )
}

export default function App() {
  const [data, setData] = useState(null)
  const [err, setErr] = useState(null)
  const [lang, setLang] = useState(() => { try { return localStorage.getItem('lang') || 'vi' } catch { return 'vi' } })
  const route = useRoute()
  useEffect(() => { loadData().then(setData, setErr) }, [])
  useEffect(() => { try { localStorage.setItem('lang', lang) } catch {} ; document.documentElement.lang = lang }, [lang])
  const onPick = useCallback((id) => go(id), [])
  const n = data && route.kind === 'n' ? data.byId.get(route.id) : null
  useEffect(() => { document.title = n ? `${nameOf(n, lang)} – Sổ tay Graveyard Keeper` : 'Sổ tay Graveyard Keeper – tra cứu dạng mindmap' }, [n, lang])
  return (
    <div className="app">
      <header>
        <a href="#/" className="logo"><img src="favicon.svg" alt="" /> <span>Sổ tay <b>Graveyard Keeper</b></span></a>
        {data && route.kind !== 'home' && <Search data={data} lang={lang} />}
        <div className="lang">
          <button className={lang === 'vi' ? 'on' : ''} onClick={() => setLang('vi')}>VI</button>
          <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button>
        </div>
      </header>
      {err && <p className="pad">Không tải được dữ liệu.</p>}
      {!data && !err && <p className="pad muted">Đang tải dữ liệu…</p>}
      {data && route.kind === 'home' && <Home data={data} lang={lang} />}
      {data && route.kind === 'n' && !n && <p className="pad">Không tìm thấy mục này. <a href="#/">Về trang chủ</a></p>}
      {n && (
        <main className="node">
          <div className="left">
            <nav className="tabs">
              {['map', 'tree', 'unlock'].map((v) => (
                <a key={v} href={`#/n/${n.id}${v === 'map' ? '' : `?view=${v}`}`} className={route.view === v ? 'on' : ''}>{T[lang][v]}</a>
              ))}
            </nav>
            {route.view === 'map' && <EgoMap data={data} id={n.id} lang={lang} onPick={onPick} />}
            {route.view === 'tree' && <CraftTree data={data} id={n.id} lang={lang} />}
            {route.view === 'unlock' && <UnlockPath data={data} id={n.id} lang={lang} />}
            {route.view === 'map' && (
              <div className="legend">{Object.entries(TYPES).map(([k, v]) => <span key={k}><i style={{ background: v.color }} />{v[lang]}</span>)}
                <span className="muted">Trái: nguyên liệu · Phải: làm ra / mở khóa · Trên: bàn, công nghệ · Dưới: NPC, địa điểm</span></div>
            )}
          </div>
          <Detail data={data} n={n} lang={lang} />
        </main>
      )}
      <footer>
        Dữ liệu từ <a href="https://graveyardkeeper.fandom.com/wiki/" target="_blank" rel="noreferrer">Graveyard Keeper Wiki</a> (Fandom), giấy phép <a href="https://creativecommons.org/licenses/by-nc-sa/3.0/" target="_blank" rel="noreferrer">CC BY-NC-SA</a>; bản dịch tiếng Việt chia sẻ theo cùng giấy phép.
        Hình ảnh trong game © Lazy Bear Games / tinyBuild, dùng để tham khảo. Trang phi lợi nhuận, không liên kết với nhà phát triển. Hiện có nội dung game gốc; DLC sẽ được bổ sung sau.
      </footer>
    </div>
  )
}
