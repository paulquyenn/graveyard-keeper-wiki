import { useEffect, useRef } from 'react'
import cytoscape from 'cytoscape'
import { TYPES, nameOf, icon } from './data.js'

// Where each neighbour goes around the centre, by edge type and direction.
const SLOT = {
  'in:ingredient': 'left', 'out:ingredient': 'right',
  'in:crafted_at': 'top', 'out:crafted_at': 'right',
  'in:unlocks': 'top', 'out:unlocks': 'right',
  'in:prereq': 'left', 'out:prereq': 'right',
  'in:sells': 'bottom', 'in:buys': 'bottom', 'out:sells': 'right', 'out:buys': 'right',
  'out:located_in': 'bottom', 'in:located_in': 'right',
  'out:exit': 'bottom', 'in:exit': 'bottom',
  'in:gives': 'top', 'out:gives': 'right', 'in:next': 'left', 'out:next': 'right',
  'out:requires': 'left', 'in:requires': 'right', 'out:rewards': 'bottom', 'in:rewards': 'left',
  'out:qunlocks': 'bottom', 'in:qunlocks': 'top',
  'out:found_in': 'bottom', 'in:found_in': 'right', 'in:provides': 'bottom', 'out:provides': 'right',
}
export const SLOT_LABEL = {
  'in:ingredient': 'Nguyên liệu', 'out:ingredient': 'Dùng để làm',
  'in:crafted_at': 'Chế tại', 'out:crafted_at': 'Chế ra được',
  'in:unlocks': 'Mở khóa bởi công nghệ', 'out:unlocks': 'Mở khóa',
  'in:prereq': 'Cần học trước', 'out:prereq': 'Học tiếp được',
  'in:sells': 'Mua được từ', 'in:buys': 'Bán được cho', 'out:sells': 'Bán', 'out:buys': 'Thu mua',
  'out:located_in': 'Ở tại', 'in:located_in': 'Có ở đây',
  'out:exit': 'Đi tới', 'in:exit': 'Đi tới',
  'in:gives': 'Người giao', 'out:gives': 'Giao nhiệm vụ', 'in:next': 'Nhiệm vụ trước', 'out:next': 'Nhiệm vụ tiếp theo',
  'out:requires': 'Cần nộp', 'in:requires': 'Cần cho nhiệm vụ', 'out:rewards': 'Phần thưởng', 'in:rewards': 'Thưởng từ nhiệm vụ',
  'out:qunlocks': 'Mở khóa công nghệ', 'in:qunlocks': 'Mở khóa nhờ nhiệm vụ',
  'out:found_in': 'Tìm thấy ở', 'in:found_in': 'Kiếm được ở đây', 'in:provides': 'Nhận hoặc mua từ NPC', 'out:provides': 'Có thể đưa hoặc bán',
}
const CAP = 16
const W = 168, H = 46, GAP_X = 186, GAP_Y = 58

export function neighbours(data, id) {
  const groups = new Map()
  const add = (key, other, e) => {
    if (!groups.has(key)) groups.set(key, new Map())
    const g = groups.get(key)
    if (!g.has(other)) g.set(other, e)
  }
  for (const e of data.out.get(id) || []) add('out:' + e.type, e.to, e)
  for (const e of data.inc.get(id) || []) add('in:' + e.type, e.from, e)
  const g = groups.get('out:gives')
  if (g) groups.set('out:gives', new Map([...g].sort(([a], [b]) => (data.byId.get(a)?.order ?? 0) - (data.byId.get(b)?.order ?? 0))))
  return groups
}

export default function EgoMap({ data, id, lang, onPick, wide }) {
  const ref = useRef(null)
  useEffect(() => {
    let cy = null, dead = false
    // Build after the web font is ready, otherwise labels are measured with the fallback font and get clipped.
    const build = () => {
    if (dead) return
    const center = data.byId.get(id)
    const groups = neighbours(data, id)
    const els = [{ data: { id, label: nameOf(center, lang), type: center.type, icon: center.icon ? icon(id) : '' }, classes: 'center', position: { x: 0, y: 0 } }]
    // Collect neighbours per slot, keeping each relation together and labelled.
    const slots = { top: [], left: [], right: [], bottom: [] }
    const seen = new Set([id])
    for (const [key, members] of groups) {
      const list = [...members].filter(([o]) => !seen.has(o) && seen.add(o))
      if (list.length) slots[SLOT[key] || 'bottom'].push({ key, list })
    }
    const node = (other, key, e, pos) => {
      const n = data.byId.get(other)
      els.push({ data: { id: other, label: nameOf(n, lang) + (e.qty > 1 && /ingredient|requires|rewards/.test(key) ? ` ×${e.qty}` : ''), type: n.type, icon: n.icon ? icon(n.id) : '' }, position: pos })
      const out = key.startsWith('out:')
      els.push({ data: { id: `${key}-${other}`, source: out ? id : other, target: out ? other : id, kind: key.split(':')[1] } })
    }
    const label = (lid, text, pos, align) => els.push({ data: { id: lid, label: text }, classes: `glabel ${align || ''}`, position: pos })

    if (wide) {
      // Laptop: columns left/right of the centre, rows above/below.
      for (const side of ['left', 'right']) {
        const dir = side === 'left' ? -1 : 1
        let col = 0
        for (const g of slots[side]) {
          const shown = g.list.slice(0, CAP), per = 7
          const cols = Math.ceil(shown.length / per)
          for (let c = 0; c < cols; c++) {
            const part = shown.slice(c * per, c * per + per)
            const x = dir * (290 + (col + c) * GAP_X)
            if (c === 0) label(`l-${g.key}`, `${g.key === 'in:ingredient' || g.key === 'out:ingredient' ? '' : ''}${labelOf(g, lang)}`, { x, y: -((Math.min(per, shown.length) - 1) / 2) * GAP_Y - 40 })
            part.forEach(([o, e], i) => node(o, g.key, e, { x, y: (i - (part.length - 1) / 2) * GAP_Y }))
          }
          if (g.list.length > CAP) label(`m-${g.key}`, `+${g.list.length - CAP} mục nữa ở bảng bên phải`, { x: dir * (290 + col * GAP_X), y: (Math.min(7, CAP) / 2) * GAP_Y + 10 }, 'more')
          col += cols
        }
      }
      for (const side of ['top', 'bottom']) {
        const dir = side === 'top' ? -1 : 1
        const all = slots[side].flatMap((g) => g.list.slice(0, 8).map(([o, e]) => ({ o, e, key: g.key })))
        const per = 4, rows = Math.ceil(all.length / per)
        for (let r = 0; r < rows; r++) {
          const part = all.slice(r * per, r * per + per)
          const y = dir * (200 + r * GAP_Y)
          part.forEach((x, i) => node(x.o, x.key, x.e, { x: (i - (part.length - 1) / 2) * GAP_X, y }))
        }
        if (all.length) label(`l-${side}`, slots[side].map((g) => labelOf(g, lang)).join(' · '), { x: 0, y: dir * (200 + (dir < 0 ? (rows - 1) * GAP_Y : 0)) + (dir < 0 ? -40 : -40) })
      }
    } else {
      // Phone: one column of bands, read top to bottom: top, left, CENTRE, right, bottom.
      let y = 0
      const band = (gs, dir) => {
        for (const g of (dir < 0 ? [...gs].reverse() : gs)) {
          const shown = g.list.slice(0, 10), rows = Math.ceil(shown.length / 2)
          const h = rows * GAP_Y + 36
          const y0 = dir < 0 ? y - h : y + 40
          label(`l-${g.key}`, labelOf(g, lang) + (g.list.length > 10 ? ` (+${g.list.length - 10})` : ''), { x: 0, y: y0 + 4 })
          shown.forEach(([o, e], i) => node(o, g.key, e, { x: (i % 2 ? 1 : -1) * 92 * (shown.length > 1 || i ? 1 : 0), y: y0 + 40 + Math.floor(i / 2) * GAP_Y }))
          y = dir < 0 ? y0 - 20 : y0 + h - 10
        }
      }
      y = -40; band([...slots.left, ...slots.top].reverse(), -1)
      y = 30; band([...slots.right, ...slots.bottom], 1)
    }

    cy = cytoscape({
      container: ref.current,
      elements: els,
      layout: { name: 'preset', fit: true, padding: wide ? 24 : 12 },
      minZoom: 0.25, maxZoom: 2.2, wheelSensitivity: 0.25, autoungrabify: true,
      style: [
        { selector: 'node', style: {
          'shape': 'round-rectangle', 'width': W, 'height': H, 'background-color': '#23271d',
          'border-width': 1.5, 'border-color': (n) => TYPES[n.data('type')]?.color || '#666',
          'label': 'data(label)', 'color': '#ece8dc', 'font-family': 'Be Vietnam Pro, sans-serif', 'font-size': 12.5,
          'text-valign': 'center', 'text-halign': 'center', 'text-wrap': 'wrap', 'text-max-width': W - 54, 'line-height': 1.15,
          'text-margin-x': 16, 'text-overflow-wrap': 'whitespace',
          'background-image': (n) => n.data('icon') || 'none', 'background-fit': 'none', 'background-width': 30, 'background-height': 30,
          'background-position-x': 8, 'background-position-y': 8, 'background-clip': 'none', 'background-image-smoothing': 'no',
        } },
        { selector: 'node[icon = ""]', style: { 'text-margin-x': 0, 'text-max-width': W - 20 } },
        { selector: 'node.center', style: { 'width': 210, 'height': 60, 'font-size': 16, 'font-weight': 700, 'border-width': 3, 'background-color': '#323a27', 'text-max-width': 140, 'background-width': 40, 'background-height': 40, 'background-position-y': 10, 'text-margin-x': 20 } },
        { selector: 'node.glabel', style: { 'background-opacity': 0, 'border-width': 0, 'color': '#c9a45c', 'font-size': 12, 'font-weight': 600, 'width': 300, 'height': 20, 'text-margin-x': 0, 'text-max-width': 300, 'events': 'no' } },
        { selector: 'node.more', style: { 'color': '#9a9688', 'font-weight': 400 } },
        { selector: 'edge', style: { 'curve-style': 'bezier', 'width': 1.1, 'line-color': '#4a5040', 'target-arrow-color': '#4a5040', 'target-arrow-shape': 'triangle', 'arrow-scale': 0.7, 'opacity': 0.8 } },
        { selector: 'edge.hl', style: { 'line-color': '#c9a45c', 'target-arrow-color': '#c9a45c', 'width': 2, 'opacity': 1 } },
        { selector: 'node.hover', style: { 'background-color': '#38402c', 'border-width': 2.5 } },
      ],
    })
    cy.on('tap', 'node', (ev) => { const nid = ev.target.id(); if (nid !== id && data.byId.has(nid)) onPick(nid) })
    cy.on('mouseover', 'node', (ev) => { if (!data.byId.has(ev.target.id())) return; ev.target.addClass('hover'); ev.target.connectedEdges().addClass('hl'); ref.current.style.cursor = 'pointer' })
    cy.on('mouseout', 'node', (ev) => { ev.target.removeClass('hover'); ev.target.connectedEdges().removeClass('hl'); ref.current.style.cursor = '' })
    if (!wide) {
      // Phone: no pan/zoom (page scroll stays natural); the box grows to the drawing's height.
      cy.userZoomingEnabled(false); cy.userPanningEnabled(false)
      const bb = cy.elements().boundingBox(), z = Math.min(1.1, (ref.current.clientWidth - 24) / bb.w)
      ref.current.style.height = `${Math.ceil(bb.h * z + 24)}px`; cy.resize(); cy.fit(undefined, 12)
    }
    }
    if (document.fonts?.ready) document.fonts.ready.then(build); else build()
    return () => { dead = true; cy?.destroy() }
  }, [data, id, lang, onPick, wide])
  return <div className={`map${wide ? '' : ' narrow'}`} ref={ref} aria-label="Sơ đồ quan hệ" />
}
const labelOf = (g) => SLOT_LABEL[g.key] || g.key
