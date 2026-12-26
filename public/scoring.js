// Shared by CI and the on-device replay. Never silently drop an old check.
export function compare(id, before, after) {
  if (
    !before.checks?.length ||
    after.checks?.length !== before.checks.length ||
    JSON.stringify(before.targets) !== JSON.stringify(after.targets)
  )
    throw Error(id + ' needs identical nonempty evaluation sets.')
  const seen = new Set()
  const checks = after.checks.map((row, i) => {
    const previous = before.checks[i]
    if (
      !row.id ||
      seen.has(row.id) ||
      row.id !== previous.id ||
      row.group !== previous.group ||
      row.expected !== previous.expected ||
      !Object.hasOwn(after.targets, row.group) ||
      typeof previous.pass !== 'boolean' ||
      typeof row.pass !== 'boolean'
    )
      throw Error(id + ' has duplicate, changed or incomplete labels at ' + i)
    seen.add(row.id)
    return { ...row, oldPass: previous.pass, oldActual: previous.actual }
  })
  function summarize(rows) {
    return {
      total: rows.length,
      before: rows.filter((r) => r.oldPass).length,
      after: rows.filter((r) => r.pass).length,
      regressions: rows.filter((r) => r.oldPass && !r.pass).length,
    }
  }
  const groups = Object.entries(after.targets).map(([name, target]) => {
    const scores = summarize(checks.filter((c) => c.group === name))
    if (!scores.total || !Number.isFinite(target) || target <= 0 || target > 1)
      throw Error(id + ' has an invalid target or an empty group: ' + name)
    return {
      name,
      target,
      ...scores,
      passed: scores.regressions === 0 && scores.after / scores.total >= target,
    }
  })
  return {
    id,
    description: after.description,
    ...summarize(checks),
    passed: groups.every((g) => g.passed),
    groups,
    checks,
  }
}
export function totals(projects) {
  return projects.reduce(
    (s, p) => ({
      before: s.before + p.before,
      after: s.after + p.after,
      total: s.total + p.total,
      regressions: s.regressions + p.regressions,
      passed: s.passed && p.passed,
    }),
    { before: 0, after: 0, total: 0, regressions: 0, passed: projects.length > 0 },
  )
}
export const rate = (count, total) => ((100 * count) / total).toFixed(1) + '%'
