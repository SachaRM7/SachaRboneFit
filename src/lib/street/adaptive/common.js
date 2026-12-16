import { byId, artId, names } from '../catalog.js'
export function dayKey(t = Date.now()) {
  const d = new Date(t)
  return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
export function readiness(data, now = Date.now()) {
  const b = data.days?.[dayKey(now)] || {}
  if (b.pain || b.available === 'Repos') return 2
  if (
    (b.sleep !== '' && b.sleep != null && +b.sleep < 6) ||
    +b.energy <= 2 ||
    +b.fatigue >= 4 ||
    +b.soreness >= 4 ||
    +b.motivation <= 2 ||
    b.available === 'Courte'
  )
    return 1
  return 0
}
export const good = (l) =>
  l.quality === 'Propre' &&
  l.pain === false &&
  l.rir !== '' &&
  +l.rir >= 2 &&
  +l.rpe > 0 &&
  +l.rpe <= 8 &&
  l.count > 0
export function makeItem(id, dose, sets = 1) {
  const x = byId[id],
    n = +dose || (x.unit === 'rep' ? 5 : x.unit === 's' ? 20 : 10)
  return {
    eid: id,
    img: artId(id),
    sets,
    range: String(n),
    unit: x.unit === 'rep' ? 'rép.' : x.unit,
    title: x.fr,
    tip: x.steps.join(' '),
    muscles: names(x.main),
    seconds: x.unit === 's' ? n : 0,
  }
}
