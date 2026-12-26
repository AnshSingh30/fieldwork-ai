// Parametric illustrations. Each plate is drawn at its final aspect ratio.
const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('')
const r = (n) => +n.toFixed(2)
const xy = (x, y) => r(x) + ',' + r(y)
const path = (d, attr = '') => `<path d="${d}" ${attr}/>`
const polygon = (points, fill) => `<polygon points="${points}" fill="${fill}"/>`
const curve = (n, fn) => 'M' + range(n, (i) => fn(i) + ' ')
const tau = Math.PI * 2

export function landscape() {
  function point(i, j) {
    const x = i / 72,
      y = j / 39
    const peak = (a, b, w, h) => Math.exp(-(((x - a) / w) ** 2 + ((y - b) / h) ** 2))
    const z =
      105 * peak(0.54, 0.38, 0.16, 0.255) +
      55 * peak(0.8, 0.54, 0.135, 0.28) +
      36 * peak(0.25, 0.59, 0.13, 0.32) +
      16 * peak(0.48, 0.8, 0.24, 0.25)
    return [44 + 390 * x + 92 * y, 91 + 99 * y - 25 * x - z]
  }
  const plot = (i, j) => xy(...point(i, j))
  const [x, y] = point(39, 15)
  return `<svg class="landscape" viewBox="0 -8 560 212" aria-hidden="true">
  <defs><linearGradient id="fade"><stop stop-color="white" stop-opacity="0"/><stop offset=".26" stop-color="white"/><stop offset=".78" stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient>
  <mask id="veil"><rect x="-5" y="-8" width="570" height="226" fill="url(#fade)"/></mask></defs>
  <g stroke="#353631" stroke-width=".7" mask="url(#veil)" fill="var(--paper)" stroke-linejoin="round">
  ${range(
    39,
    (j) =>
      path(curve(73, (i) => plot(i, j)) + 'L' + range(73, (i) => plot(72 - i, j + 1) + ' ') + 'Z') +
      path(
        range(73, (i) => 'M' + plot(i, j) + 'L' + plot(i, j + 1)),
        'fill="none" stroke-width=".48"',
      ),
  )}
  </g><g stroke="var(--accent)" fill="var(--accent)">
  <path d="M${xy(x, y)}v-16M${xy(x, y)}v112" stroke-dasharray="3 3"/>
  <circle cx="${x}" cy="${y}" r="4"/><circle cx="${x}" cy="${y}" r="8" fill="none"/>
  ${[
    [18, 23],
    [59, 22],
  ]
    .map(([a, b]) => {
      const [u, v] = point(a, b)
      return `<circle cx="${u}" cy="${v}" r="3.5"/><path stroke-dasharray="2 3" d="M${xy(u, v)}v42"/>`
    })
    .join('')}
  </g>${path('M89 42h10m-5-5v10M478 24h10m-5-5v10M66 170h10m-5-5v10M475 182h10m-5-5v10', 'stroke="#7a7a71"')}</svg>`
}

function atlas() {
  return range(12, (i) => {
    const cy = 120 - i * 7.1,
      x = 180 + 6 * Math.sin(i * 0.5)
    const plane = (u, v) => xy(x + u * 74 - v * 63, cy + u * 25 + v * 18)
    const pts = [plane(-1, -1), plane(1, -1), plane(1, 1), plane(-1, 1)].join(' ')
    return (
      polygon(pts, i === 11 ? 'var(--light)' : i % 4 === 0 ? 'var(--ink)' : 'var(--color)') +
      (i === 11
        ? range(16, (j) => path('M' + plane(j / 8 - 1, -1) + 'L' + plane(j / 8 - 1, 1))) +
          range(13, (j) => path('M' + plane(-1, j / 6 - 1) + 'L' + plane(1, j / 6 - 1)))
        : '')
    )
  })
}
function relay() {
  // A coiled loop projected onto an oblique plane.
  return range(78, (i) => {
    const t = (i / 77 - 0.12) * tau * 0.94,
      a = 180 + 80 * Math.cos(t),
      b = 84 + 31 * Math.sin(t) - 18 * Math.cos(t)
    const w = 31 + 11 * Math.sin(2 * t)
    return (
      `<ellipse cx="${r(a)}" cy="${r(b)}" rx="${r(w)}" ry="43" transform="rotate(${r(48 * Math.cos(t))} ${r(a)} ${r(b)})" fill="${i === 77 ? 'var(--light)' : 'var(--color)'}" />` +
      (i === 77
        ? range(
            12,
            (j) =>
              `<ellipse cx="${r(a)}" cy="${r(b)}" rx="${r((w * (j + 1)) / 14)}" ry="${r((43 * (j + 1)) / 14)}" transform="rotate(${r(48 * Math.cos(t))} ${r(a)} ${r(b)})"/>`,
          )
        : '')
    )
  })
}
function ledger() {
  return range(5, (i) =>
    range(5, (j) => {
      const x = 180 + 23 * (i - j),
        y = 68 + 10 * (i + j)
      const h = 14 + Math.max(0, (4 - i - j) * 12) + (i === 3 && j === 2 ? 40 : 0)
      return (
        `<g transform="translate(${x} ${y})">` +
        path(`M-20 0l20 9v-${h}l-20-9z`, 'fill="var(--color)"') +
        path(`M20 0L0 9v-${h}l20-9z`, 'fill="var(--ink)"') +
        path(`M-20 -${h}l20-9 20 9-20 9z`, 'fill="var(--light)"') +
        range(6, (k) => path(`M${-18 + 3 * k} ${(2 + 3 * k) * 0.45}v-${h}`, 'stroke-width=".6"')) +
        '</g>'
      )
    }),
  )
}
function pulse() {
  return range(34, (j) =>
    path(
      curve(160, (i) => {
        const x = (i - 80) / 80
        return xy(
          181 + 1.45 * (i - 80) + j * 0.78,
          75 + j * 1.25 + Math.sin(8 * x + j * 0.091) * Math.exp(-x * x * 3.8) * 58,
        )
      }),
      'stroke-width="1.1"',
    ),
  )
}
function bench() {
  return range(
    15,
    (i) =>
      `<g transform="translate(${83 + i * 14} ${100 - i * 2}) skewY(-23)">` +
      path('M0-52L17-34V55L0 37Z', 'fill="var(--light)"') +
      path(`M0 ${20 - 4 * i}l17 18V55L0 37Z`, 'fill="var(--ink)"') +
      '</g>',
  )
}
export function plate(id) {
  return `<svg viewBox="0 0 360 170" class="plate" aria-hidden="true"><g transform="translate(180 85) scale(.81) translate(-180 -81)" stroke="var(--ink)" stroke-linejoin="round" stroke-width="1.15" fill="none">${{ atlas, relay, ledger, pulse, bench }[id]()}</g></svg>`
}
