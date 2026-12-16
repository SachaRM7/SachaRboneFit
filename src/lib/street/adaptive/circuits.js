import { makeItem, good } from './common.js'
import { missing } from '../catalog.js'
import { rule } from './rules.js'

// Explicit opt-in. Repeat each rung on two different dates before changing one variable.
// None of these volumes are used as thresholds for the general training programme.
export function advanced(h, plan, available, estimate) {
  const { pref, byMove, day, stage, weekly } = h
  const goal = pref.challenge
  if (
    !goal ||
    stage < 4 ||
    plan.d !== 4 ||
    !day.recovered ||
    h.light ||
    h.stop ||
    h.limit < 30
  )
    return
  const pair = goal === 'pair'
  if (!pair && goal !== 'distance') return
  const ids = pair ? [20, 15] : [20, 10]
  if (
    ids.some(
      (id) =>
        !available.some((c) => c.r.id === id) ||
        byMove[id].proof < (id === 10 ? 40 : id === 15 ? 12 : 18) ||
        byMove[id].last.age > 14,
    )
  )
    return
  if (
    (weekly.pull || 0) < 4 ||
    (weekly.leg || 0) < 3 ||
    (weekly.hinge || 0) < 3 ||
    !weekly.core
  )
    return
  const cap = pair ? 25 : 50
  let cycles = 2
  const base = ids.map((id) => (id === 10 ? 40 : id === 15 ? 12 : 18))
  const recent = h.days.filter((s) => s.challenge === goal)
  const load = byMove[10].last?.first
  const stable = (l) =>
    l.eid !== 10 ||
    (+l.leftKg === +load?.leftKg && +l.rightKg === +load?.rightKg)
  const passed = (l) =>
    good(l) &&
    stable(l) &&
    l.target === l.count &&
    (!l.restGoal || l.rest <= l.restGoal + 30)
  const prev = recent[0]
  if (prev && h.now - prev.date < 15 * 86400000) {
    if (prev.partial || !prev.logs.every(passed)) return
    if (
      prev.logs.length === prev.rounds * 2 &&
      ids.every(
        (id) => prev.logs.filter((l) => l.eid === id).length === prev.rounds,
      )
    ) {
      cycles = prev.rounds
      if (!Number.isInteger(cycles) || cycles < 2 || cycles > (pair ? 5 : 10))
        return
      for (const [i, id] of ids.entries())
        base[i] = Math.min(
          cap,
          ...prev.logs
            .filter((l) => l.eid === id)
            .map((l) => Math.min(+l.target, +l.count)),
        )
      if (base.some((n) => !Number.isFinite(n) || n < 1)) return
      const matched = recent.slice(0, 2).every(
        (s) =>
          s.rounds === cycles &&
          !s.partial &&
          s.logs.length === cycles * 2 &&
          ids.every((id, i) => {
            const sets = s.logs.filter((l) => l.eid === id)
            return (
              sets.length === cycles &&
              sets.every((l) => l.count === base[i] && passed(l))
            )
          }),
      )
      if (
        recent.length >= 2 &&
        matched &&
        prev.date - recent[1].date >= 86400000 &&
        prev.date - recent[1].date <= 14 * 86400000
      ) {
        if (base[0] < cap) base[0]++
        else if (base[1] < cap)
          base[1] = Math.min(cap, base[1] + (pair ? 1 : 5))
        else cycles = Math.min(cycles + 1, pair ? 5 : 10)
      }
    }
  }
  const items = ids.map((id, i) => ({
    ...makeItem(id, base[i]),
    reason: 'Défi facultatif · conserver la technique sur tous les tours',
    step: 6,
    ...(id === 10 ? { leftKg: load.leftKg, rightKg: load.rightKg } : {}),
  }))
  if (
    !pair &&
    (!load?.leftKg ||
      !load?.rightKg ||
      missing(rule[10], h.data, Math.max(load.leftKg, load.rightKg)).length)
  )
    return
  const x = {
    ...plan,
    items,
    cycles,
    rest: 180,
    warm: 600,
    challenge: goal,
    title: pair ? 'Pompes et dips' : 'Pompes et portage',
    why: 'Défi avancé choisi, après validation du volume et du reste de la semaine.',
    advice:
      'Garde de la marge à chaque tour et arrête dès que la technique se dégrade.',
  }
  x.min = Math.ceil(estimate(x) / 60)
  if (x.min <= h.limit) return x
}

// A moderate circuit uses well-rehearsed movements, without introducing new equipment or loads.
export function circuit(h, plan, available, estimate) {
  if (
    plan.d !== 4 ||
    h.stage < 2 ||
    h.light ||
    plan.type !== 'force' ||
    h.limit < 25
  )
    return
  const challenge = advanced(h, plan, available, estimate)
  if (challenge) return challenge
  if (h.stage === 3 || h.credit % 2 !== 0) return
  const items = []
  for (const slot of ['leg', 'push', 'pull', 'hinge', 'core']) {
    const candidate = available.find(
      ({ r, state }) =>
        r.slot === slot &&
        state.mastered &&
        state.last.age <= 21 &&
        state.last.sets >= 2 &&
        !r.side &&
        !r.weighted &&
        !r.ballistic &&
        r.risk <= 2 &&
        (r.unit === 'rep' || r.id === 4),
    )
    if (!candidate) return
    const { r, state } = candidate
    items.push({
      ...makeItem(r.id, Math.max(1, Math.floor(0.7 * state.proof))),
      kg: state.last.kg,
      reason: 'Travailler l’endurance sur un geste confirmé',
      step: 5,
    })
  }
  const result = {
    ...plan,
    items,
    title: 'Circuit complet',
    cycles: 2,
    rest: 150,
    why: 'Deux tours à dose réduite sur cinq gestes maîtrisés.',
    advice:
      'Récupère entre les tours. Garde au moins deux répétitions de marge.',
  }
  result.min = Math.ceil(estimate(result) / 60)
  if (result.min <= h.limit) return result
}
