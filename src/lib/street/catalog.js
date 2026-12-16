import library from './library.json'
export const muscles = [
  'Pectoraux',
  'Deltoïdes antérieurs',
  'Deltoïdes latéraux',
  'Deltoïdes postérieurs',
  'Biceps',
  'Triceps',
  'Avant-bras',
  'Trapèzes',
  'Dorsaux',
  'Rhomboïdes',
  'Lombaires',
  'Abdominaux',
  'Obliques',
  'Fessiers',
  'Quadriceps',
  'Ischio-jambiers',
  'Adducteurs',
  'Mollets',
]
export const levels = ['Tous niveaux', 'Fondations', 'Intermédiaire', 'Avancé']
export const gear = {
  door: 'Barre de traction',
  bag: 'Sac à dos',
  cans: 'Deux jerricans',
  band: 'Élastique',
  bars: 'Barres parallèles',
  tower: 'Chaise romaine',
  rings: 'Anneaux',
  dumbbells: 'Haltères',
  vest: 'Gilet lesté',
  step: 'Support stable',
  anchor: 'Ancrage des pieds',
}
export const exercises = library
export const byId = Object.fromEntries(library.map((x) => [x.id, x]))
export const families = [...new Set(library.map((x) => x.family))]
export const roleKeys = ['main', 'secondary', 'stabilizers']
export const names = (ids) => ids.map((id) => muscles[id]).join(', ')
export const tools = (x) =>
  x.gear.map((k) => gear[k]).join(' + ') || 'Sans matériel'
export function missing(x, data, load = 0) {
  const ok = (k) => {
    const item = data.inventory?.[k]
    if (!item)
      return k === 'door'
        ? data.profile.bar && x.id !== 48 && !+load
        : k === 'bars'
          ? data.profile.dips && x.id !== 44 && !+load
          : false
    if (!item.owned || !item.safe) return false
    if (+item.capacity && +load > +item.capacity) return false
    if (['door', 'tower', 'bars', 'rings'].includes(k)) {
      if (
        (+load > 0 ||
          (k === 'door' && x.id === 48) ||
          (k === 'tower' && [44, 48].includes(x.id)) ||
          (k === 'bars' && x.id === 44)) &&
        (!item.weighted || !+item.capacity)
      )
        return false
      if (+load > 0 && !(+data.profile.weight > 0)) return false
      if (
        +item.capacity &&
        +item.capacity < +data.profile.weight + Number(load)
      )
        return false
    }
    return true
  }
  return x.gear.filter(
    (k) =>
      !(
        ok(k) ||
        (['door', 'bars'].includes(k) && x.id !== 27 && ok('tower')) ||
        (k === 'cans' && ok('dumbbells')) ||
        (k === 'bag' && [38, 66].includes(x.id) && ok('vest'))
      ),
  )
}
export function identify(x) {
  if (x.eid != null) return x.eid
  const t = (x.title || '').toLowerCase()
  if (t.includes('pompes lest')) return 38
  if (t.includes('traction') && t.includes('assist')) return 45
  if (t.includes('strictes ou lestées')) return 7
  if (t.includes('traction') && t.includes('lest')) return 48
  if (t.includes('accélération')) return 70
  if (t.includes('tranquille') || t.includes('promenade')) return 77
  if (x.img != null) return x.img
  if (t.includes('ou classiques') || t.includes('ou lestées')) return undefined
  return (
    library.find((e) => e.fr.toLowerCase() === t)?.id ??
    [
      [/farmer|fermier/, 10],
      [/inclin/, 0],
      [/pompe/, 20],
      [/traction/, 7],
      [/dips/, 15],
      [/bulgare/, 16],
      [/squat/, 2],
      [/planche|gainage/, 4],
      [/course|footing/, 14],
      [/marche/, 12],
      [/rowing/, 1],
      [/pont fessier/, 3],
      [/mobilit/, 13],
      [/fente/, 8],
      [/mollet/, 9],
      [/dead bug/, 11],
      [/terre roumain/, 17],
    ].find(([re]) => re.test(t))?.[1]
  )
}
export const artId = (id) =>
  id <= 17 || id === 20 || (id >= 24 && id <= 32)
    ? id
    : ({
        33: 0,
        34: 0,
        35: 20,
        36: 20,
        37: 20,
        38: 20,
        39: 20,
        40: 20,
        41: 6,
        42: 6,
        43: 15,
        44: 15,
        45: 7,
        46: 7,
        47: 7,
        48: 7,
        49: 8,
        50: 2,
        51: 2,
        52: 13,
        53: 13,
        54: 4,
        55: 11,
        56: 28,
        57: 15,
        58: 15,
        59: 2,
        60: 9,
        61: 8,
        62: 3,
        63: 27,
        64: 13,
        65: 10,
        66: 12,
        67: 10,
        68: 10,
        69: 14,
        70: 32,
        71: 32,
        77: 12,
        78: 31,
      }[id] ?? 13)
export function imageFor(item) {
  const id = identify(item)
  return byId[id] && id !== item.img
    ? 'region' + byId[id].main[0]
    : 'ex' + item.img
}
export function measured(row, id) {
  if (identify(row) !== id) return false
  const x = byId[id]
  if (!x) return false
  return x.unit === 's'
    ? row.timed || row.unit === 's'
    : !row.timed && row.unit !== 's'
}
