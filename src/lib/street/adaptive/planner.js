import { circuit } from './circuits.js'
import { missing } from '../catalog.js'
import { makeItem, good } from './common.js'
import { goals, rules, rule } from './rules.js'
import { history, evaluate } from './history.js'
const foundational = new Set([20, 7, 15, 2, 3, 4, 10, 14, 12, 9, 1, 27])
const simple = new Set([33, 64, 2, 3, 4, 11, 12, 77, 13])
const seasons = [
  'Apprentissage',
  'Construction',
  'Développement',
  'Consolidation',
]
const allClean = (s) =>
  !s.partial && s.logs.every((l) => good(l) && l.count >= (l.target || 1))
const sum = (list, get) => list.reduce((v, x) => v + get(x), 0)
const clamp = (v, min, max) => Math.max(min, Math.min(max, v))

// Ignore empty calendar weeks. One block needs successful training days.
export function period(h, d) {
  const { pref, stage, quarter, year } = h
  const validated = h.strength.filter(allClean)
  const credit = h.credit || validated.length
  const active = Math.max(1, Math.floor(+pref.block || 4)) * 3
  const block = Math.floor(credit / active)
  const longTerm =
    (year.pull || 0) < 0.8 * (year.push || 0)
      ? 'pull'
      : (year.hinge || 0) < 0.65 * (year.leg || 0)
        ? 'hinge'
        : null
  const priorities = ['push', 'pull', 'leg', 'hinge', 'core'].sort(
    (a, b) => (quarter[a] || 0) - (quarter[b] || 0),
  )
  const focus = longTerm || priorities[0]
  const goalsForStage =
    stage === 0
      ? ['T', 'S', 'H']
      : stage === 1
        ? ['H', 'E', 'T', 'S']
        : ['H', 'F', 'E', 'T', 'X', 'S']
  const primary =
    goals[pref.goal] && pref.goal !== 'R'
      ? pref.goal
      : goalsForStage[block % goalsForStage.length]
  const consolidation =
    h.light ||
    h.stop ||
    h.strength
      .filter((l) => h.now - l.date <= 5 * 86400000)
      .slice(0, 3)
      .filter(
        (l) =>
          !allClean(l) &&
          l.logs.some((x) => x.quality === 'Dégradée' || x.rpe >= 9),
      ).length >= 2
  const axis = consolidation
    ? 'R'
    : d === 3
      ? 'M'
      : d === 6
        ? 'R'
        : d === 1
          ? 'C'
          : d === 5
            ? stage >= 2 && primary === 'X'
              ? 'X'
              : 'C'
            : d === 2 && stage >= 2
              ? primary === 'F'
                ? 'H'
                : 'F'
              : d === 4 && stage >= 1
                ? primary === 'E'
                  ? 'S'
                  : 'E'
                : primary
  return {
    axis,
    primary,
    focus,
    credit,
    block,
    season: seasons[consolidation ? 3 : stage === 0 ? 0 : stage === 1 ? 1 : 2],
    consolidation,
  }
}

function score(c, h, cycle, d) {
  const { r, state } = c
  const { slot, id } = r
  const { axis, primary } = cycle
  const last = state.last
  const anchor = foundational.has(id)
  const newest = h.lastSlot[slot] === id
  const least = Math.min(...r.main.map((i) => h.muscles[i]))
  const recent = state.entries.filter((e) => e.age < 21).length
  const need = rules.some(
    (k) =>
      k.phase <= h.stage + 1 &&
      k.prep.includes(id) &&
      !h.byMove[k.id].mastered &&
      k.gates.some((g) => g.some(([i, n]) => i === id && state.proof < n)),
  )
  let value = 0,
    reason = 'Maintenir un travail équilibré'
  if (anchor) {
    value += 12
    reason = 'Entretenir les bases'
  }
  if (r.axes.includes(axis)) {
    value += 16
    reason = 'Priorité du jour · ' + goals[axis].toLowerCase()
  }
  if (r.axes.includes(primary)) value += 7
  if (cycle.focus === slot) value += 6
  if (!last) {
    value += h.stage === 0 ? 3 : 19
    if (r.gates.length && r.axes.includes(axis)) value += 16
  }
  if (r.risk === 3 && recent >= 3) value -= 32
  if (last) value += Math.min(22, last.age * 0.7) - recent * 3
  if (r.gates.length && !state.mastered) value += 7
  if (need) {
    value += 12
    reason = 'Préparer le prochain geste'
  }
  if (r.phase > 1) value += Math.min(8, r.phase * 2)
  if (least < 2) value += 8
  value -= Math.min(18, least * 1.6)
  if (r.slot === 'run') {
    if (id === 14) value += d === 1 ? 34 : 5
    if (id === 12) value += state.proof < 540 ? 35 : 0
    if (id === 69 && h.byMove[12].proof >= 540 && state.proof < 60) value += 34
    if (r.ballistic && d === 5) value += 24
  }
  if (slot === 'carry' && id === 10) value += 14
  // Keep one consistent vertical pushing slot until the current milestone is verified.
  if (
    d === 2 &&
    h.stage >= 1 &&
    (['F', 'H'].includes(primary) || h.pref.challenge === 'pair')
  ) {
    const dips = h.byMove[15],
      assisted = h.byMove[43]
    const goal = h.pref.challenge === 'pair' ? 12 : 10
    const target =
      dips.proof >= goal ? 44 : dips.mastered || assisted.proof >= 8 ? 15 : 43
    if (id === target && (!state.mastered || id !== 44) && !state.retreat) {
      value += 95
      reason = 'Consolider la poussée verticale avant de changer de variante'
    }
  }
  if (
    id === 68 &&
    ((!h.byMove[10].last && !state.mastered) ||
      (h.byMove[10].last?.first.limit === 'grip' && (!last || last.age >= 7)) ||
      (!last && h.byMove[10].mastered))
  ) {
    value += 45
    reason = 'Préparer la préhension et la dépose contrôlée des charges'
  }
  if ([5, 1].includes(d) && id === 66 && h.weightedDays) value -= 100
  if (r.weighted && axis === 'F') value += 21
  if (r.ballistic && axis === 'X') value += 15
  if (!last && r.level > 1 && h.stage >= 2 && r.axes.includes(primary))
    value += 14
  if (r.risk === 3 && h.byMove[id].clean > 4 && last.age < 7) value -= 15
  if ([7, 20].includes(id) && d === 0) value += 22
  if (h.stage === 0 && [33, 64, 2, 3, 4].includes(id)) value += 8
  if (id === 20 && +h.data.profile.push >= 10) value += 6
  if (id === 7 && +h.data.profile.pull >= 6) value += 6
  if (need && last && state.proof < r.cap) value += 9
  if (h.stage >= 1 && d === 0 && slot === 'push' && !h.byMove[20].mastered) {
    if (id === 0 || (id === 34 && h.byMove[34].proof < 8)) value += 30
    if (primary === 'H' && id === 0 && state.proof < 8) value += 60
  }
  if (
    newest &&
    last &&
    last.age < 16 &&
    recent < (anchor ? 5 : 3) &&
    !state.retreat
  ) {
    value += 38
    reason = 'Répéter le geste pour mesurer ta progression'
  }
  if (
    last &&
    !state.mastered &&
    last.age <= 14 &&
    recent < 4 &&
    !state.retreat
  ) {
    value += 23
    reason = 'Confirmer le mouvement à faible volume'
  }
  if (state.mastered && last.age >= 28) value += 8
  if (h.light && simple.has(id)) value += 55
  if (r.slot === 'run' && id === 77 && h.light) value += 85
  if (
    d === 0 &&
    h.stage >= 1 &&
    id === 20 &&
    !state.retreat &&
    (state.proof < 10 || h.pref.challenge)
  )
    value += 90
  if (d === 2 && id === 10 && h.pref.challenge === 'distance') value += 100
  if (d === 2 && id === 15 && h.pref.challenge === 'pair') value += 100
  if (d === 0 && id === 7 && primary === 'F' && state.proof < 8) value += 70
  if (d === 0 && id === 48 && primary === 'F' && h.byMove[7].proof >= 8)
    value += 85
  if (r.id === 20 && h.pref.challenge) value += 20
  if (r.id === 15 && h.pref.challenge === 'pair') value += 15
  if (state.retreat) value -= 36
  if (h.pref.favorites?.includes(id)) {
    value += 24
    reason = 'Variante que tu préfères'
  }
  if (
    Object.entries(h.data.swaps || {}).some(
      ([base, to]) => to === id && rule[base]?.slot === slot,
    )
  ) {
    value += 52
    reason = 'Variante choisie pour ton programme'
  }
  if (h.data.targets?.[id]?.accepted > h.now - 21 * 86400000) value += 12
  if (
    !last &&
    r.gear.length &&
    r.gear.some((k) => h.data.inventory?.[k]?.since > h.now - 21 * 86400000)
  ) {
    value += 24
    reason = 'Ton nouveau matériel permet cet essai'
  }
  if (!last && r.gates.length)
    reason = 'Prérequis validés · commencer par une série'
  if (slot === 'pull' && h.weekly.push > (h.weekly.pull || 0) + 1)
    reason = 'Rééquilibrer le dos après les poussées'
  return { ...c, value, reason }
}

const cost = (x) => {
  const r = rule[x.eid]
  const seconds =
    r.unit === 's'
      ? x.half || x.seconds
      : r.unit === 'm'
        ? +x.range * 1.5
        : +x.range * (r.risk === 3 ? 5 : 4)
  return Math.ceil(seconds * (r.side ? 2 : 1)) + 12
}
export function estimate(plan) {
  const rows = plan.items
  if (!rows.length) return 0

  const effort = sum(rows, (x) => cost(x) * x.sets)
  if (plan.cycles)
    return plan.warm + effort * plan.cycles + (plan.cycles - 1) * plan.rest
  return (
    plan.warm +
    effort +
    sum(rows, (x) => (x.recovery ?? plan.rest) * x.sets) -
    (rows.at(-1).recovery ?? plan.rest)
  )
}
function prescription(c, h, cycle) {
  const { r, state } = c,
    { last } = state
  const intro = !last || last.age > 42 || !state.familiar
  const easy = h.light || state.retreat
  const target = h.data.targets?.[r.id]
  const reliable = last && last.age <= 42
  const normalSets =
    (r.slot === 'run' && ![69, 70, 71, 32].includes(r.id)) || r.slot === 'mob'
      ? 1
      : r.ballistic
        ? 3
        : h.stage === 0 && !h.data.extra
          ? 2
          : 3
  let sets = intro && !simple.has(r.id) ? 1 : normalSets
  let n = r.base,
    kg = c.kg,
    reason = c.reason
  let left = last?.first.leftKg ?? 1,
    right = last?.first.rightKg ?? 1
  const recovery = r.ballistic
    ? 150
    : r.risk === 3 || r.weighted
      ? 120
      : r.slot === 'mob'
        ? 10
        : r.slot === 'run'
          ? 90
          : cycle.axis === 'F'
            ? 105
            : 75
  if (reliable && !easy) {
    n = clamp(last.dose, 1, r.cap)
    sets = Math.min(sets, last.sets)
    if (state.advance && !(target?.accepted > h.now - last.age * 86400000)) {
      if (sets < normalSets) {
        sets++
        reason = 'Une série de plus à dose identique'
      } else if (
        r.weighted &&
        n >= Math.min(8, r.cap) &&
        cycle.axis === 'F' &&
        kg === last.kg &&
        !missing(r, h.data, kg + 0.5).length
      ) {
        kg += 0.5
        reason = 'Deux réussites · essayer 0,5 kg de plus'
      } else if (
        r.id === 10 &&
        h.pref.challenge !== 'distance' &&
        n >= 30 &&
        cycle.axis === 'F' &&
        left < 20 &&
        right < 20
      ) {
        left = +left + 0.5
        right = +right + 0.5
        reason = 'Même distance, 0,5 kg de plus par main'
      } else if (n < r.cap) {
        const step =
          r.unit === 'rep'
            ? 1
            : r.unit === 'm'
              ? 5
              : r.ballistic
                ? 1
                : r.slot === 'run'
                  ? Math.max(5, Math.round(n * 0.12))
                  : 5
        n = Math.min(r.cap, n + step)
        reason = 'Deux réussites · augmenter seulement la dose'
      }
    }
  }
  if (
    target &&
    state.mastered &&
    !easy &&
    target.accepted > h.now - last.age * 86400000
  ) {
    n = Math.min(r.cap, target.dose || n)
    sets = Math.min(normalSets, target.sets || sets)
    left = target.leftKg ?? left
    right = target.rightKg ?? right
    reason = 'Cible validée dans ton parcours'
  }
  if (state.stalled && !h.light && !last.failed) {
    sets = Math.min(normalSets, Math.max(1, last.sets - 1))
    n = Math.max(1, Math.min(last.dose, r.cap))
    reason =
      'Marge limitée à plusieurs reprises. Garder la dose et limiter les séries.'
  } else if (easy) {
    sets = 1
    n = Math.max(1, Math.floor(Math.min(last?.dose || n, r.base) * 0.8))
    kg = 0
    left = 1
    right = 1
    reason = h.returning
      ? 'Reprise à volume réduit'
      : 'Alléger la charge récente'
  }
  if (!reliable && r.weighted) kg = 1
  if (intro && r.weighted) kg = Math.min(1, kg)
  if (
    r.id === 10 &&
    reliable &&
    cycle.axis === 'F' &&
    n >= 30 &&
    state.advance &&
    sets === last.sets &&
    left > last.first.leftKg
  ) {
    const tryLoad = Math.max(left, right)
    const capacity = ['cans', 'dumbbells'].some((k) => {
      const a = h.data.inventory?.[k]
      return a?.owned && a.safe && +a.capacity >= tryLoad
    })
    if (!capacity) {
      left = last.first.leftKg
      right = last.first.rightKg
      reason = 'Vérifier la capacité avant d’augmenter la charge'
    }
  }
  if (!reliable && r.id === 10) {
    left = 1
    right = 1
  }
  if (intro && !simple.has(r.id)) {
    sets = 1
    n = Math.min(n, r.base)
  }
  const stateIndex = !last ? 2 : state.step
  const x = makeItem(r.id, n, sets)
  if (r.side) x.unit += ' / côté'
  if (r.side && r.unit === 's') {
    x.seconds = 2 * n
    x.range = String(x.seconds)
    x.unit = 's'
    x.half = n
  }
  return {
    ...x,
    baseId: r.id,
    recovery,
    kg,
    ...(r.id === 10 ? { leftKg: left, rightKg: right } : {}),
    reason,
    step: stateIndex,
    tip:
      r.cue +
      '. ' +
      (r.side ? 'Effectue la dose de chaque côté. ' : '') +
      x.tip +
      ' ' +
      r.safety,
  }
}
function fit(plan, limit) {
  const over = () => estimate(plan) > limit
  while (over()) {
    const byTime = plan.items.slice().sort((a, b) => cost(b) - cost(a))
    const extra = byTime.find((x) => x.sets > 1)
    if (extra) {
      extra.sets--
      continue
    }
    const longer = byTime.find(
      (x) => rule[x.eid].unit === 's' && !x.half && x.seconds >= 90,
    )
    if (longer) {
      longer.seconds = Math.max(
        45,
        Math.floor(longer.seconds - (estimate(plan) - limit)),
      )
      longer.range = String(longer.seconds)
      continue
    }
    if (!plan.items.length) break
    plan.items.pop()
  }
  return plan
}
function asRest(base, why) {
  return {
    ...base,
    items: [],
    warm: 0,
    rest: 0,
    min: 0,
    type: 'repos',
    title: 'Repos',
    advice: why,
    why,
  }
}

export function program(data, w, d, now = Date.now()) {
  const h = history(data, now),
    mode = data.dayMode?.[w + '-' + d],
    cycle = period(h, d)
  const { stage: ph, limit } = h
  const strength = [0, 2, 4].includes(d),
    cardio = [1, 5].includes(d)
  const plan = {
    w,
    d,
    ph,
    mode: 'Adaptatif',
    type: strength ? 'force' : cardio ? 'cardio' : 'mobilite',
    level: ph === 0 ? 'Débutant' : ph < 3 ? 'Progressif' : 'Confirmé',
    warm: strength ? 300 : cardio ? 240 : 0,
    rest: 75,
    items: [],
    cycle,
    limitMinutes: limit,
  }
  if (h.stop || mode === 'rest')
    return asRest(
      plan,
      limit < 5
        ? 'Temps disponible trop court. Choisis un autre créneau ou repose-toi.'
        : h.stop
          ? 'Fatigue ou douleur signalée. Repose-toi et demande un avis si les symptômes persistent.'
          : 'Journée de repos choisie.',
    )
  if (
    d === 6 &&
    !['walk', 'mobility'].includes(mode) &&
    !(ph >= 4 && h.pref.daily && h.day.recovered && !h.light)
  )
    return asRest(
      plan,
      'Repose-toi ou choisis une marche douce si tu le souhaites.',
    )
  const relief =
    mode === 'light' || (ph === 5 && data.cycle && w % data.cycle === 0)
  if (relief) {
    h.light = true
    cycle.axis = 'R'
    cycle.consolidation = true
    cycle.season = 'Consolidation'
  }
  const recover =
    mode === 'walk' ||
    mode === 'mobility' ||
    d === 6 ||
    h.caution ||
    limit < 10 ||
    (h.strain && (!strength || h.day.fatigue >= 4 || h.falling || h.spike)) ||
    (h.returning && !strength)
  if (recover) {
    cycle.axis = mode === 'mobility' ? 'M' : 'R'
    h.light = true
    plan.type = 'mobilite'
    plan.warm = 0
  }
  const candidates = rules.map((r) => evaluate(r, h))
  // Favour a compatible fallback for the same role after a withdrawal or a failed effort.
  const fallback = new Map()
  for (const { r, state, eligible } of candidates) {
    if (eligible || h.lastSlot[r.slot] !== r.id || state.last?.age > 21)
      continue
    if (
      !state.retreat &&
      !missing(r, data, state.last?.kg).length &&
      !h.pref.exclude?.includes(r.id)
    )
      continue
    for (const [rank, id] of r.alternatives.entries()) {
      if (rule[id].slot === r.slot) fallback.set(id, { from: r.fr, rank })
    }
  }
  const all = candidates
    .filter((c) => c.eligible)
    .map((c) => {
      const result = score(c, h, cycle, d)
      const sub = fallback.get(c.r.id)
      if (sub && !c.state.retreat) {
        result.value += 55 - 8 * sub.rank
        result.reason = 'Remplacer « ' + sub.from + ' » par un geste compatible'
      }
      return result
    })
    .sort((a, b) => b.value - a.value || a.r.id - b.r.id)
  const picked = plan.items
  function add(slot, accept = () => true) {
    const first = all.find(
      (c) =>
        c.r.slot === slot &&
        accept(c.r) &&
        !picked.some((x) => x.eid === c.r.id) &&
        !(c.r.risk === 3 && picked.some((x) => rule[x.eid].risk === 3)) &&
        !(
          c.r.weighted &&
          (d === 4 || picked.some((x) => rule[x.eid].weighted))
        ) &&
        !(c.r.ballistic && picked.some((x) => rule[x.eid].ballistic)),
    )
    if (!first) return
    const x = prescription(first, h, cycle)
    picked.push(x)
    return x
  }
  let why = h.caution
    ? 'Limitation signalée au profil. Vérifie les zones à ménager avant le renforcement.'
    : h.returning
      ? 'Interruption de trois semaines ou plus. Reprends avec des gestes simples.'
      : h.spike
        ? 'Charge des sept derniers jours élevée. Préserve une journée légère.'
        : h.falling
          ? 'Tes deux dernières séances ont été difficiles. Consolide avant de reprendre.'
          : h.light
            ? 'Volume réduit pour faciliter la récupération.'
            : null
  const rounds = circuit(h, plan, all, estimate)
  if (rounds) return rounds
  if (recover || d === 3) {
    plan.title = 'Mobilité et marche'
    if (mode !== 'mobility' && !h.caution) add('run', (r) => r.id === 77)
    if (mode !== 'walk' && !h.caution) for (let i = 0; i < 3; i++) add('mob')
    if (h.caution) return asRest(plan, why)
    why ??= 'Bouger en douceur et garder une amplitude confortable.'
  } else if (cardio) {
    const run = add('run', (r) => (d === 5 && limit >= 23) || !r.ballistic)
    const fast = rule[run?.eid]?.ballistic
    if (fast) {
      plan.warm = 900
      plan.title = 'Vitesse et appuis'
    } else plan.title = 'Cardio progressif'
    if (
      !fast &&
      d === 5 &&
      limit >= 25 &&
      ph >= 1 &&
      !h.light &&
      !h.weightedDays
    )
      add('carry', (r) => r.id === 66)
    if (run?.eid !== 77) add('run', (r) => r.id === 77)
    why ??= fast
      ? 'Après un échauffement complet, récupère totalement entre les passages.'
      : 'Reste à une allure qui permet de parler.'
  } else {
    plan.title = h.light
      ? 'Séance allégée'
      : cycle.axis === 'F'
        ? 'Force complète'
        : cycle.axis === 'E'
          ? 'Endurance musculaire'
          : 'Force générale'
    plan.letter = d === 2 ? 'B' : 'A'
    const order = ['push', 'pull', 'leg', 'hinge', 'core']
    if (ph > 0 || h.weekly.push || h.weekly.pull)
      order.sort(
        (a, b) =>
          (h.weekly[a] || 0) - (h.weekly[b] || 0) ||
          Number(b === cycle.focus) - Number(a === cycle.focus),
      )
    for (const k of order) add(k)
    if (!h.light) {
      if (limit >= 25 && (d === 2 || !h.weekly.carry))
        add('carry', (r) => r.id !== 66)
      // Preserve legs for the next speed day once running is established.
      const speedBlock =
        h.byMove[14].proof >= 1200 &&
        h.stage >= 2 &&
        (cycle.block % 3 !== 0 || cycle.primary === 'X')
      if (d === 4 && ph >= 1 && limit >= 30 && !speedBlock) add('impact')
      if (limit >= 25) add('extra')
      if (ph >= 2 && limit >= 35 && h.weekly.push > (h.weekly.pull || 0) + 2)
        add('pull')
    }
    if ((h.weekly.push || 0) > (h.weekly.pull || 0) + 2)
      why ??=
        'Plus de poussée que de tirage cette semaine. Le dos devient prioritaire.'
    why ??=
      'Entretenir la poussée, le tirage, les jambes, la chaîne postérieure et le gainage.'
  }
  fit(plan, limit * 60)
  plan.reduced = h.light
  if (!picked.length)
    return asRest(
      plan,
      'Créneau ou conditions insuffisants pour un effort adapté. Repos conseillé.',
    )
  picked.sort(
    (a, b) => Number(rule[b.eid].ballistic) - Number(rule[a.eid].ballistic),
  )
  plan.why = why
  plan.advice = why + ' Les temps sont indicatifs. Arrête en cas de douleur.'
  plan.min = Math.ceil(estimate(plan) / 60)
  return plan
}
