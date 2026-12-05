import MiniSearch from 'minisearch'

export const TYPES = {
  item: { vi: 'Vật phẩm', en: 'Item', color: '#c9a45c' },
  workstation: { vi: 'Bàn chế tạo', en: 'Workstation', color: '#7fa7c9' },
  tech: { vi: 'Công nghệ', en: 'Technology', color: '#a98bd1' },
  npc: { vi: 'NPC', en: 'NPC', color: '#d98a6c' },
  location: { vi: 'Địa điểm', en: 'Location', color: '#8fae7a' },
  quest: { vi: 'Nhiệm vụ', en: 'Quest', color: '#62bfae' },
}
export const TREES = {
  'Building': 'Xây dựng', 'Smithing': 'Rèn', 'Anatomy and Alchemy': 'Giải phẫu và Giả kim',
  'Farming and Nature': 'Nông nghiệp và Thiên nhiên', 'Theology': 'Thần học', 'Book Writing': 'Viết sách',
  'Cookery': 'Nấu ăn', 'Spiritualism': 'Tâm linh',
}
export const POINTS = { red: 'đỏ', green: 'xanh lá', blue: 'xanh dương', soul: 'linh hồn' }

export const fold = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()

// Icons come from one sprite sheet; each is cut out on demand into a data URL and cached.
let sheet = null, sprite = null
const cache = new Map()
export function icon(id) {
  if (cache.has(id)) return cache.get(id)
  const i = sprite?.index[id]
  if (i === undefined || !sheet) return null
  const c = document.createElement('canvas'); c.width = c.height = sprite.size
  c.getContext('2d').drawImage(sheet, (i % sprite.cols) * sprite.size, Math.floor(i / sprite.cols) * sprite.size, sprite.size, sprite.size, 0, 0, sprite.size, sprite.size)
  const url = c.toDataURL(); cache.set(id, url); return url
}

export async function loadData() {
  const [g, sp] = await Promise.all([fetch('data/graph.json').then((r) => r.json()), fetch('data/icons.json').then((r) => r.json()).catch(() => null)])
  if (sp) {
    sprite = sp
    sheet = await new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = 'data/icons.webp' })
  }
  for (const n of g.nodes) n.icon = sprite && sprite.index[n.id] !== undefined ? 1 : 0
  // Phase 1: base game only. DLC content is kept in the data and switched on in a later phase.
  const nodes = g.nodes.filter((n) => !n.dlc)
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const edges = g.edges.filter((e) => byId.has(e.from) && byId.has(e.to))
  const recipes = g.recipes.filter((r) => byId.has(r.output) && r.inputs.every((i) => byId.has(i.item)) && (!r.station || byId.has(r.station)))
  const out = new Map(), inc = new Map()
  for (const e of edges) {
    if (!out.has(e.from)) out.set(e.from, [])
    if (!inc.has(e.to)) inc.set(e.to, [])
    out.get(e.from).push(e); inc.get(e.to).push(e)
  }
  const recipesOf = new Map(), usedIn = new Map()
  for (const r of recipes) {
    if (!recipesOf.has(r.output)) recipesOf.set(r.output, [])
    recipesOf.get(r.output).push(r)
    for (const i of r.inputs) {
      if (!usedIn.has(i.item)) usedIn.set(i.item, [])
      usedIn.get(i.item).push(r)
    }
  }
  const search = new MiniSearch({
    fields: ['vi', 'title', 'tree'],
    storeFields: ['id'],
    processTerm: (t) => fold(t),
    searchOptions: { prefix: true, fuzzy: 0.2, boost: { vi: 2, title: 1.5 }, combineWith: 'AND' },
  })
  search.addAll(nodes.map((n) => ({ id: n.id, vi: n.vi || '', title: n.title, tree: n.tree ? `${n.tree} ${TREES[n.tree] || ''}` : n.giver || '' })))
  return { nodes, byId, edges, out, inc, recipes, recipesOf, usedIn, search }
}

export const nameOf = (n, lang) => (lang === 'vi' ? n.vi || n.title : n.title)
export const subName = (n, lang) => (lang === 'vi' ? (n.vi ? n.title : null) : n.vi || null)
