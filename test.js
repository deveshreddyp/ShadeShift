'use strict'
// Run with node test.js. No downloads, live services or city data required.
const assert = require('node:assert/strict')
const m = require('./model.js')
function near(actual, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) <= tolerance,
    `Expected ${expected} ± ${tolerance}, got ${actual}`)
}

// Coordinate and dimension checks for the 4 × 2 m footprint.
assert.throws(() => m.sun(0), RangeError)
assert.ok(m.sun(12).x < 0 && m.sun(13).x > 0)
near(m.sun(12 + 20 / 60).altitude, 86.5, 0.15)
near(m.sun(15).altitude, 50.6, 0.15)
for (const t of [7, 12, 13, 15, 17]) {
  const {x, y, altitude} = m.sun(t)
  near(Math.hypot(x, y), 1 / Math.tan(altitude * Math.PI / 180))
  const [roof] = m.shadow(t, 'roof', 1.5)
  near(roof.x, 3 * x - 1.5)
  near(roof.y, 3 * y)
}
near(m.area(12.33, 'roof'), 8)
near(m.area(17, 'roof', 1.5), 0)
assert.ok(m.area(15, 'roof', 1.5) > m.area(15, 'roof'))

// Independent overlap formula. The roof is wider than the waiting area
// by 0.5 m along each axis. Beyond a 0.25 m margin, overlap falls linearly.
function roofArea(t, west) {
  const {x, y} = m.sun(t)
  const overlap = (length, d) => Math.max(0, length - Math.max(0, Math.abs(d) - 0.25))
  return overlap(4, 3 * x - west) * overlap(2, 3 * y)
}

// Independent spatial integral for an equal-radius pair of tree crowns.
// A horizontal cut through both disks has one shared midpoint. The larger
// chord contains the smaller, so the intersection is counted exactly once.
function treeArea(t, mature, rows = 2048) {
  const {x, y} = m.sun(t)
  const height = mature ? 3.5 : 2, radius = mature ? 2.1 : 0.65
  const cx = height * x - 2.4, cy = height * y
  let sum = 0
  for (let row = 0; row < rows; row++) {
    const dy = Math.abs((row + 0.5) * 2 / rows - 1 - cy) - 1.1
    if (Math.abs(dy) >= radius) continue
    const half = Math.sqrt(radius ** 2 - dy ** 2)
    sum += Math.max(0, Math.min(2, cx + half) - Math.max(-2, cx - half))
  }
  return sum * 2 / rows
}

// Dense trapezoidal reference, distinct from the model's midpoint rule.
function reference(area, steps = 1280) {
  let sum = (area(12) + area(17)) / 2
  for (let i = 1; i < steps; i++) sum += area(12 + i * 5 / steps)
  return sum * 5 / steps
}
const offsets = Array.from({length: 9}, (_, i) => i / 4)
const dense = offsets.map(west => reference(t => roofArea(t, west)))
for (const [i, west] of offsets.entries()) {
  for (let t = 12; t <= 17; t += 0.125) near(m.area(t, 'roof', west), roofArea(t, west))
  near(m.integrate('roof', west), dense[i], 0.04)
  near(m.integrate('roof', west, false, 16, 160), dense[i], 0.002)
  const fit = m.design(west)
  assert.equal(fit.west, offsets[dense.indexOf(Math.max(...dense.slice(0, i + 1)))])
  near(fit.hours, m.integrate('roof', fit.west))
}
near(m.centered, dense[0], 0.01)
assert.equal(m.design(1.6).west, 1.5)
const denseTrees = [false, true].map(mature => {
  const target = reference(t => treeArea(t, mature))
  for (let t = 12; t <= 17; t += 0.125) {
    const area = m.area(t, 'trees', 0, mature)
    assert.ok(area >= 0 && area <= 8)
    near(area, treeArea(t, mature), 0.08)
  }
  near(m.tree[+mature], target, 0.01)
  near(m.integrate('trees', 0, mature, 64, 80), target, 0.003)
  return target
})
console.log('Shade in m²·h for noon to 17:00 IST')
console.table([
  ['Centered roof', m.centered, dense[0]],
  ['Roof 1.5 m west', m.design(1.5).hours, dense[6]],
  ['Young pair', m.tree[0], denseTrees[0]],
  ['Mature pair', m.tree[1], denseTrees[1]]
].map(([shape, model, ref]) => ({shape, model: model.toFixed(5),
  reference: ref.toFixed(5), absoluteError: Math.abs(model - ref).toFixed(5)})))

// Exhaustively explore skip, roof and paired trees at every eligible site.
// This checks the optimizer against the same discrete model coefficients.
let cases = 0, plans = 0
function compare(sites, options, blocked = new Set()) {
  const o = {...m.defaults, ...options}
  const pool = sites.filter(s => !blocked.has(s.id))
  const priority = s => s.sp + o.heat / 100 * (s.hp - s.sp)
  const hours = {roof: m.design(o.limit).hours, trees: m.tree[+o.mature] * o.survival / 100}
  let maxScore = 0, minCost = 0
  function visit(i, cost, score) {
    if (cost > o.budget) return
    if (i === pool.length) {
      plans++
      if (score > maxScore + 1e-9 || (Math.abs(score - maxScore) <= 1e-9 && cost < minCost)) {
        maxScore = score
        minCost = cost
      }
      return
    }
    visit(i + 1, cost, score)
    for (const kind of ['roof', 'trees']) {
      visit(i + 1, cost + o[kind], score + priority(pool[i]) * hours[kind])
    }
  }
  visit(0, 0, 0)
  const r = m.solve(sites, options, blocked)
  near(r.score, maxScore)
  assert.equal(r.used, minCost)
  assert.equal(new Set(r.picks.map(p => p.id)).size, r.picks.length)
  assert.equal(r.roofs, r.picks.filter(p => p.kind === 'roof').length)
  let cost = 0, total = 0, score = 0
  for (const p of r.picks) {
    const s = pool.find(s => s.id === p.id)
    assert.ok(s && p.value > 0)
    assert.equal(p.cost, o[p.kind])
    near(p.hours, hours[p.kind])
    near(p.priority, priority(s))
    near(p.value, priority(s) * p.hours)
    cost += p.cost
    total += p.hours
    score += p.value
  }
  assert.equal(cost, r.used)
  near(r.hours, total)
  near(r.score, score)
  near(r.extra, r.roofs * (hours.roof - m.centered))
  const busy = pool.sort((a, b) => b.routes - a.routes || a.id - b.id).slice(0, r.picks.length)
  assert.deepEqual(r.busy.map(s => s.id), busy.map(s => s.id))
  near(r.baseline, busy.reduce((sum, s, i) => sum + priority(s) * r.picks[i].hours, 0))
  assert.ok(r.baseline <= r.score + 1e-8)
  cases++
  return r
}

const pair = [
  {id: 0, sp: 1, hp: 0, routes: 50},
  {id: 1, sp: 0, hp: 1, routes: 3}
]
assert.throws(() => m.solve([pair[0], {...pair[0]}]), RangeError)
for (const options of [
  {budget: -1}, {budget: 2.5}, {roof: 0}, {trees: -1}, {roof: 2.5},
  {survival: 110}, {survival: -1}, {heat: -20}, {heat: 101}, {limit: -1}, {limit: 4}
]) {
  assert.throws(() => m.solve(pair, options), RangeError)
}
compare([], {})
compare(pair, {budget: 0})
compare(pair, {budget: 7})
compare(pair, {budget: 8, survival: 0})
compare(pair, {}, new Set([0, 1]))
compare([{id: 7, sp: 0, hp: 0, routes: 0}], {})
assert.equal(compare(pair, {budget: 25, heat: 0}).picks[0].id, 0)
assert.equal(compare(pair, {budget: 25, heat: 100}).picks[0].id, 1)
assert.equal(compare(pair, {budget: 25, heat: 50}).picks[0].id, 0)
assert.equal(compare(pair, {budget: 25}, new Set([1])).picks[0].id, 0)
// Two mature pairs can beat a single roof. The same young pairs cannot.
assert.equal(compare(pair, {budget: 25, heat: 50, mature: true}).roofs, 0)
assert.equal(compare(pair, {budget: 25, heat: 50, mature: false}).roofs, 1)

// Seeded synthetic inputs make ties, exclusions and differing costs reproducible.
let seed = 314159
function draw(n) {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
  return Math.floor(seed * n / 2 ** 32)
}
for (let i = 0; i < 300; i++) {
  const sites = Array.from({length: 3 + draw(6)}, (_, id) =>
    ({id, sp: draw(21) / 20, hp: draw(21) / 20, routes: draw(15)}))
  const blocked = new Set(sites.filter(() => draw(5) === 0).map(s => s.id))
  compare(sites, {
    budget: draw(81), roof: 1 + draw(25), trees: 1 + draw(20),
    heat: draw(11) * 10, survival: draw(11) * 10, limit: draw(9) / 4, mature: !!draw(2)
  }, blocked)
}
console.log(`PASS. Geometry and convergence checked. ${cases} solver cases, ${plans} feasible plans enumerated.`)
