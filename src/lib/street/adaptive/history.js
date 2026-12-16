import { identify, measured, missing, gear } from '../catalog.js'
import { rules, rule, checks, gateText } from './rules.js'
import { dayKey, good, readiness } from './common.js'

export const DAY = 86400000
export const learning = [
  'Découverte',
  'Apprentissage',
  'Première série',
  'Évaluation',
  'Confirmation',
  'Pratique régulière',
  'Progression avancée',
]
const minimum = (list, key) => Math.min(...list.map((x) => +x[key] || 0))
const plus = (obj, key, n = 1) => (obj[key] = (obj[key] || 0) + n)
const high = (r) => r.risk === 3 || r.weighted || r.ballistic
const overloaded = (l) => l.pain || l.quality === 'Dégradée' || +l.rpe >= 9
export function history(data, now = Date.now()) {
  const pref = data.coaching || {},
    day = data.days?.[dayKey(now)] || {}
  const stage = data.stage || 0
  const byMove = {},
    muscles = Array(18).fill(0),
    lastSlot = {},
    weekly = {},
    quarter = {},
    year = {},
    joints = new Set(),
    recentDays = new Set(),
    strength = [],
    days = [],
    hardDays = new Set()
  let prior = 0,
    load = 0,
    previousLoad = 0,
    bad = 0,
    latestHurt = Infinity
  let lastStrength = Infinity,
    afterBreak = 0,
    breakFound = false
  for (const session of data.log) {
    const age = (now - session.date) / DAY
    if (age < 0 || !session.logs?.length) continue
    if (age > 365) {
      if (!strength.length || prior > 0) breakFound = true
      break
    }
    const key = dayKey(session.date)
    const grouped = new Map()
    for (const l of session.logs) {
      if (!(l.count > 0)) continue
      const id = identify(l),
        r = rule[id]
      if (!r) continue
      if (!grouped.has(id)) grouped.set(id, [])
      grouped.get(id).push(l)
      const score =
        (l.rpe >= 9 ? 1.5 : 1) *
        (r.risk === 3 ? 1.4 : 1) *
        (r.slot === 'mob' || id === 77 ? 0.2 : 1)
      if (age < 7) {
        load += score
        plus(weekly, r.slot)
        for (const i of r.main) muscles[i]++
        for (const i of r.secondary) muscles[i] += 0.45
      } else if (age < 35) previousLoad += score / 4
      if (age < 91) plus(quarter, r.slot)
      plus(year, r.slot)
      if (age <= 7 && l.pain) {
        latestHurt = Math.min(age, latestHurt)
        r.joints.forEach((j) => joints.add(j))
      }
      if (age < 2 && overloaded(l)) bad++
      if (age < 7 && r.weighted) hardDays.add(key)
    }
    const primary = [...grouped.keys()].filter((k) =>
      ['push', 'pull', 'leg', 'hinge', 'core'].includes(rule[k].slot),
    )
    if (primary.length) {
      lastStrength = Math.min(lastStrength, age)
      if (!breakFound) {
        if (age - prior >= 21) breakFound = true
        else afterBreak++
        prior = age
      }
      if (age < 42) recentDays.add(key)
      if (age < 91) strength.push(session)
    }
    if (age < 91) days.push(session)
    if (age > 183 || breakFound || session.rounds || session.reduced) continue
    for (const [id, rows] of grouped) {
      const r = rule[id]
      const state = (byMove[id] ??= { entries: [], seen: new Set() })
      if (state.seen.has(key)) continue
      state.seen.add(key)
      const first = rows[0]
      const complete =
        !session.partial &&
        rows.length >= (first.planned || 1) &&
        rows.every(
          (l) =>
            measured(l, id) &&
            good(l) &&
            l.count >= (l.target || 1) &&
            (!l.restGoal || (l.rest != null && l.rest <= l.restGoal + 30) || l === first),
        )
      const entry = {
        age,
        complete,
        kg: minimum(rows, 'kg'),
        dose: minimum(rows, 'count'),
        sets: rows.length,
        first,
        rows,
        failed: rows.some(
          (l) =>
            overloaded(l) ||
            l.quality === 'À revoir' ||
            l.count < 0.8 * (l.target || 1),
        ),
        hurt: rows.some((l) => l.pain),
      }
      state.entries.push(entry)
      if (lastSlot[r.slot] == null) lastSlot[r.slot] = id
    }
  }
  // A break is measured from strength work, so a walk cannot erase a long layoff.
  const returning =
    (lastStrength >= 21 &&
      data.log.some(
        (s) =>
          s.logs?.length &&
          s.logs.some((l) =>
            ['push', 'pull', 'leg', 'hinge'].includes(rule[identify(l)]?.slot),
          ),
      )) ||
    (breakFound && afterBreak < 3)
  const readinessLevel = readiness(data, now)
  const recent = strength.filter((s) => now - s.date <= 5 * DAY).slice(0, 3)
  const falling =
    recent.length >= 2 &&
    recent
      .slice(0, 2)
      .every((s) =>
        s.logs.some((l) => overloaded(l) || l.count < 0.8 * (l.target || 1)),
      )
  const spike = load > Math.max(52, 1.5 * previousLoad) && previousLoad >= 12
  const strain = readinessLevel > 0 || bad > 0 || spike || falling
  for (const r of rules) {
    const state = (byMove[r.id] ??= { entries: [] })
    const [a, b, c] = state.entries
    state.last = a
    state.decline = !!(
      a &&
      b &&
      a.age <= 21 &&
      a.kg <= b.kg &&
      a.dose < 0.8 * b.dose
    )
    state.stalled = !!(
      c &&
      a.age < 21 &&
      a.dose <= b.dose &&
      b.dose <= c.dose &&
      a.kg <= c.kg &&
      !a.complete &&
      !b.complete
    )
    state.retreat =
      state.decline || state.stalled || !!(a?.failed && a.age <= 14)
    state.clean = 0
    for (const e of state.entries) {
      if (!e.complete) break
      state.clean++
    }
    state.familiar =
      state.entries.filter((e) => e.complete && e.age <= 60).length >= 2
    state.mastered =
      state.clean >= 2 && a.age <= 84 && b.age <= 90 && !state.retreat
    state.proof = state.mastered ? Math.min(a.dose, b.dose) : 0
    state.advance =
      state.mastered &&
      a.age <= 28 &&
      a.dose === b.dose &&
      a.kg === b.kg &&
      a.sets === b.sets &&
      [a, b].every((e) =>
        e.rows.every(
          (l) =>
            (+l.kg || 0) === a.kg &&
            (+l.leftKg || 0) === (+a.first.leftKg || 0) &&
            (+l.rightKg || 0) === (+a.first.rightKg || 0),
        ),
      )
    state.step = !a
      ? 0
      : a.age > 42 || state.retreat
        ? 1
        : !a.complete
          ? 3
          : state.clean < 2
            ? 4
            : state.clean < 6
              ? 5
              : 6
  }
  const late = recentDays.size < 3 && stage > 1
  const credit = data.log.reduce(
    (n, s) => n + Number(s.date <= now && s.adaptiveCredit === true),
    0,
  )
  const limit = Math.min(
    120,
    Math.max(
      0,
      day.minutes === 0 || (pref.minutes === 0 && day.minutes == null)
        ? 0
        : +(day.minutes || pref.minutes) || 40,
    ),
    day.available === 'Courte' ? 15 : 120,
  )
  const note = data.profile?.pain?.trim()
  const caution =
    note &&
    !/^(aucun[e]?|non|rien|ras|néant|0)[. !]*$/i.test(note) &&
    pref.reviewed !== note
  return {
    data,
    pref,
    day,
    stage,
    now,
    limit,
    byMove,
    weekly,
    quarter,
    year,
    lastSlot,
    muscles,
    load,
    previousLoad,
    joints,
    strength,
    days,
    credit,
    returning,
    late,
    spike,
    falling,
    strain,
    readinessLevel,
    caution,
    latestHurt,
    weightedDays: hardDays.size,
    light: !!(returning || strain || late || caution),
    stop:
      limit < 5 ||
      readinessLevel === 2 ||
      latestHurt < 1 ||
      +day.fatigue === 5 ||
      bad >= 4,
  }
}

export function evaluate(r, h) {
  const { data, pref, day, stage, byMove } = h
  const state = byMove[r.id],
    reasons = []
  const requested = data.targets?.[r.id]
  const recent = state.last?.age <= 42
  const previous = recent ? state.last.first : null
  const pending =
    state.mastered &&
    recent &&
    requested?.accepted > h.now - state.last.age * DAY
  const kg =
    r.id === 10
      ? Math.max(
          +((pending && requested.leftKg) || previous?.leftKg || 1),
          +((pending && requested.rightKg) || previous?.rightKg || 1),
        )
      : Math.max(
          r.weighted ? 1 : 0,
          +(pending ? requested.kg : previous?.kg) || 0,
        )
  const absent = missing(r, data, kg)
  if (absent.length)
    reasons.push('Vérifier ' + absent.map((k) => gear[k]).join(', '))
  if (r.check && !pref.checks?.[r.check]) reasons.push(checks[r.check])
  if (pref.exclude?.includes(r.id))
    reasons.push('Mouvement écarté dans tes préférences')
  if (stage + 1 < r.phase) reasons.push('À partir de la phase ' + r.phase)
  const proven = ([k, n]) => byMove[k].proof >= n
  // A proven movement keeps its own qualification. Preparation alone never certifies it.
  if (!state.mastered)
    for (const g of r.gates)
      if (!g.some(proven)) reasons.push('Valider deux fois · ' + gateText(g))
  if (h.caution) reasons.push('Vérifier les limitations du profil')
  if (h.stop) reasons.push('Repos aujourd’hui')
  const irritated = r.joints.filter(
    (j) => h.joints.has(j) || pref.avoid?.includes(j),
  )
  if (irritated.length) reasons.push('Zone à ménager · ' + irritated.join(', '))
  if (h.light && (high(r) || r.phase > 1))
    reasons.push('Retour progressif ou consolidation')
  if (high(r) && !day.recovered)
    reasons.push('Confirmer la récupération du jour')
  if (r.weighted && h.weightedDays >= 2)
    reasons.push('Deux journées lestées sur sept jours')
  if (state.retreat && (r.phase > 1 || r.gates.length))
    reasons.push('Revenir provisoirement à une variante préparatoire')
  if (
    r.ballistic &&
    r.slot === 'run' &&
    h.days.some(
      (s) =>
        h.now - s.date < 2 * DAY &&
        s.logs.some((l) => rule[identify(l)]?.slot === 'impact'),
    )
  )
    reasons.push('Espacer les sauts et les accélérations')
  if (high(r) && state.last?.age < 2)
    reasons.push('Espacer les efforts exigeants')
  return { r, state, reasons, kg, eligible: !reasons.length }
}

// Apply after a completed adaptive session only. The session itself retains its original stage.
export function progression(data, now = Date.now()) {
  const h = history(data, now),
    stage = h.stage
  const needed = [8, 18, 24, 26, 30, 30][stage]
  const work = h.strength.filter(
    (l) =>
      l.date > (data.stageAt || 0) &&
      !l.partial &&
      l.logs.filter((x) => rule[identify(x)]?.unit === 'rep').length >= 3,
  )
  const valid = work.filter(
    (l) =>
      !l.reduced &&
      l.logs.every(
        (x) =>
          good(x) &&
          x.count >= (x.target || 1) &&
          l.logs.filter((y) => identify(x) === identify(y)).length >=
            (x.planned || 1),
      ),
  )
  const days = new Set(valid.map((l) => dayKey(l.date))).size
  const last = work.slice(0, 3)
  const slots = new Set(
    last.flatMap((l) => l.logs.map((x) => rule[identify(x)]?.slot)),
  )
  const landmarks = [
    ['push', 'pull', 'leg', 'hinge', 'core'],
    ['push', 'pull', 'leg', 'core'],
    ['push', 'pull', 'leg', 'hinge', 'core'],
    ['push', 'pull', 'leg', 'core'],
    ['push', 'pull', 'leg', 'hinge', 'core'],
    [],
  ][stage]
  const countRequired = [1, 1, 1, 1, 1, 0][stage]
  const unmet = landmarks.filter(
    (slot) =>
      rules.filter(
        (r) =>
          r.slot === slot &&
          h.byMove[r.id].proof >=
            Math.min(r.cap, stage === 0 ? r.base : r.base + stage) &&
          h.byMove[r.id].clean >= Math.min(5, 2 + stage),
      ).length < countRequired,
  )
  // The advanced phases also need confirmed work beyond the easiest variations.
  if (stage >= 2 && stage < 5) {
    const threshold = stage === 2 ? 5 : stage === 3 ? 8 : 10
    const controlled = rules.some(
      (r) =>
        r.slot === 'push' &&
        ![33, 34, 0, 43].includes(r.id) &&
        h.byMove[r.id].proof >= Math.min(threshold, r.cap),
    )
    if (!controlled && !unmet.includes('push')) unmet.push('push')
  }
  const qualified =
    unmet.length === 0 &&
    stage < 5 &&
    days >= needed &&
    last.length === 3 &&
    last.every((l) => valid.includes(l)) &&
    ['push', 'pull', 'leg', 'hinge', 'core'].every((k) => slots.has(k)) &&
    !h.light &&
    !h.stop &&
    h.day.recovered === true
  return { days, needed, qualified, stage, unmet }
}
export function promote(data, now = Date.now()) {
  if (
    data.classic ||
    data.coaching?.manual ||
    data.log[0]?.partial ||
    !data.log[0]?.logs?.length
  )
    return {}
  const { qualified, stage } = progression(data, now)
  return qualified
    ? {
        stage: stage + 1,
        stageAt: now,
        decisions: [
          ...(data.decisions || []),
          { date: now, stage: stage + 1, auto: true },
        ],
      }
    : {}
}

export function credited(s) {
  return !!(
    !s.partial &&
    s.logs?.length &&
    s.logs.every((l) => good(l) && l.count >= (l.target || 1)) &&
    s.logs.some((l) =>
      ['push', 'pull', 'leg', 'hinge'].includes(rule[identify(l)]?.slot),
    )
  )
}
