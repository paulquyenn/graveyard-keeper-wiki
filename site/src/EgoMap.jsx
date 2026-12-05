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
}
export const SLOT_LABEL = {
  'in:ingredient': 'Nguyên liệu', 'out:ingredient': 'Dùng để làm',
  'in:crafted_at': 'Chế tại', 'out:crafted_at': 'Chế ra',
  'in:unlocks': 'Mở khóa bởi', 'out:unlocks': 'Mở khóa',
  'in:prereq': 'Cần học trước', 'out:prereq': 'Dẫn tới',
  'in:sells': 'Bán bởi', 'in:buys': 'Mua bởi', 'out:sells': 'Bán', 'out:buys': 'Mua',
  'out:located_in': 'Ở tại', 'in:located_in': 'Có ở đây',
  'out:exit': 'Đi tới', 'in:exit': 'Đi tới',
}
const CAP = 21

export function neighbours(data, id) {
  const groups = new Map()
  const add = (key, other, e) => {
    if (!groups.has(key)) groups.set(key, new Map())
    const g = groups.get(key)
    if (!g.has(other)) g.set(other, e)
  }
  for (const e of data.out.get(id) || []) add('out:' + e.type, e.to, e)
  for (const e of data.inc.get(id) || []) add('in:' + e.type, e.from, e)
  return groups
}

export default function EgoMap({ data, id, lang, onPick }) {
  const ref = useRef(null)
  useEffect(() => {
    const center = data.byId.get(id)
    const groups = neighbours(data, id)
    const els = [{ data: { id, label: nameOf(center, lang), type: center.type, icon: center.icon ? icon(id) : '' }, classes: 'center', position: { x: 0, y: 0 } }]
    const slots = { left: [], right: [], top: [], bottom: [] }
    for (const [key, members] of groups) {
      const slot = SLOT[key] || 'bottom'
      for (const [other, e] of members) slots[slot].push({ other, key, e })
    }
    const seen = new Set([id])
    const place = (list, slot) => {
      const uniq = list.filter((x) => !seen.has(x.other) && seen.add(x.other))
      const shown = uniq.slice(0, CAP)
      const vertical = slot === 'left' || slot === 'right'
      const perCol = vertical ? 7 : 5
      shown.forEach((x, i) => {
        const n = data.byId.get(x.other)
        const col = Math.floor(i / perCol), row = i % perCol
        const count = Math.min(perCol, shown.length - col * perCol)
        let pos
        if (vertical) {
          const dir = slot === 'left' ? -1 : 1
          pos = { x: dir * (330 + col * 180), y: (row - (count - 1) / 2) * 62 }
        } else {
          const dir = slot === 'top' ? -1 : 1
          pos = { x: (row - (count - 1) / 2) * 170, y: dir * (300 + col * 64) }
        }
        els.push({ data: { id: x.other, label: nameOf(n, lang) + (x.e.qty > 1 ? ` ×${x.e.qty}` : ''), type: n.type, icon: n.icon ? icon(n.id) : '' }, position: pos })
        const fromCenter = x.key.startsWith('out:')
        els.push({ data: { id: `${x.key}-${x.other}`, source: fromCenter ? id : x.other, target: fromCenter ? x.other : id, kind: x.e.type } })
      })
      if (uniq.length > CAP) {
        const pos = vertical ? { x: (slot === 'left' ? -1 : 1) * 300, y: 4 * 62 } : { x: 0, y: (slot === 'top' ? -1 : 1) * 440 }
        els.push({ data: { id: `more-${slot}`, label: `+${uniq.length - CAP} nữa (xem bảng bên cạnh)` }, classes: 'more', position: pos })
      }
    }
    for (const s of ['top', 'left', 'right', 'bottom']) place(slots[s], s)

    const cy = cytoscape({
      container: ref.current,
      elements: els,
      layout: { name: 'preset', fit: true, padding: 30 },
      minZoom: 0.2, maxZoom: 2.5, wheelSensitivity: 0.25,
      style: [
        { selector: 'node', style: {
          'shape': 'round-rectangle', 'width': 150, 'height': 44, 'background-color': '#24281f',
          'border-width': 1.5, 'border-color': (n) => TYPES[n.data('type')]?.color || '#666',
          'label': 'data(label)', 'color': '#e8e4d8', 'font-family': 'Be Vietnam Pro, sans-serif', 'font-size': 12,
          'text-valign': 'center', 'text-halign': 'center', 'text-wrap': 'ellipsis', 'text-max-width': 100,
          'text-margin-x': 14,
          'background-image': (n) => n.data('icon') || 'none', 'background-fit': 'none', 'background-width': 30, 'background-height': 30,
          'background-position-x': 8, 'background-position-y': 7, 'background-clip': 'none',
        } },
        { selector: 'node[icon = ""]', style: { 'text-margin-x': 0, 'text-max-width': 136 } },
        { selector: 'node.center', style: { 'width': 200, 'height': 56, 'font-size': 15, 'font-weight': 600, 'border-width': 3, 'background-color': '#2f3527', 'text-max-width': 140, 'background-width': 38, 'background-height': 38, 'background-position-y': 9 } },
        { selector: 'node.more', style: { 'background-opacity': 0, 'border-width': 0, 'color': '#9a9688', 'font-size': 11, 'width': 220, 'text-margin-x': 0, 'text-max-width': 220 } },
        { selector: 'edge', style: { 'curve-style': 'bezier', 'width': 1.2, 'line-color': '#55594c', 'target-arrow-color': '#55594c', 'target-arrow-shape': 'triangle', 'arrow-scale': 0.8 } },
        { selector: 'node:active, node.hover', style: { 'background-color': '#3a4230' } },
      ],
    })
    cy.on('tap', 'node', (ev) => { const nid = ev.target.id(); if (nid !== id && data.byId.has(nid)) onPick(nid) })
    cy.on('mouseover', 'node', (ev) => { ev.target.addClass('hover'); ref.current.style.cursor = 'pointer' })
    cy.on('mouseout', 'node', (ev) => { ev.target.removeClass('hover'); ref.current.style.cursor = '' })
    return () => cy.destroy()
  }, [data, id, lang, onPick])
  return <div className="map" ref={ref} aria-label="Sơ đồ quan hệ" />
}
