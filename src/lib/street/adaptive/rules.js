import { exercises, byId } from '../catalog.js'

export const goals = {
  F: 'Force',
  H: 'Hypertrophie',
  E: 'Endurance musculaire',
  X: 'Explosivité',
  T: 'Maîtrise technique',
  S: 'Stabilité',
  M: 'Mobilité',
  C: 'Cardio',
  R: 'Récupération',
}
export const slots = {
  push: 'Poussée',
  pull: 'Tirage',
  leg: 'Jambes',
  hinge: 'Chaîne postérieure',
  core: 'Gainage',
  carry: 'Portage et prise',
  extra: 'Complément',
  impact: 'Appuis et sauts',
  run: 'Cardio',
  mob: 'Mobilité',
}
export const joints = {
  p: 'poignets',
  e: 'épaules',
  c: 'coudes',
  g: 'genoux',
  h: 'hanches',
  a: 'chevilles',
  d: 'dos',
}
export const checks = {
  inversion:
    'Équilibre au mur, entrée et sortie maîtrisés avec parade compétente sur place',
  neutral: 'Poignées parallèles prévues pour la suspension',
  rings: 'Ancrage des anneaux homologué pour cet usage',
  sprint: 'Piste dégagée et freinage maîtrisé',
  band: 'Point fixe adapté à la bande',
  assist: 'Appui des pieds possible sur les barres de dips',
  row: 'Barres stables pour le tirage horizontal',
  nordic: 'Chevilles immobilisées et sol rembourré',
}
export const phases = [
  'Fondations',
  'Construction',
  'Développement athlétique',
  'Intensification',
  'Street workout avancé',
  'Maîtrise et longévité',
]
// id, role, first phase (1-based), objectives, discovery dose, regular cap,
// joint stress 1–3, joints, preparation gates (spaces = AND, | = OR),
// fallback order, technique cue, optional environment check.
// prettier-ignore
const config=[
[33,'push',1,'THE',6,16,1,'pec','',[34,20],'Bloc tête-bassin stable au mur'],
[34,'push',1,'THE',5,15,1,'pec','33:8',[33],'Appui haut, tronc aligné'],
[0,'push',1,'THE',4,15,2,'pec','34:8|33:12',[34,33],'Descente freinée sur support haut'],
[20,'push',1,'FHEXT',3,25,2,'pec','0:8|34:12|33:14',[0,34,33],'Poitrine et bassin remontent ensemble'],
[24,'push',2,'FHT',3,14,2,'pec','20:8',[20,0],'Coudes proches et poignets confortables'],
[35,'push',2,'HE',4,16,2,'pe','20:8',[20,0],'Épaules stables en bas'],
[25,'push',2,'FHT',3,14,2,'pe','20:10 4:20',[20,0],'Pieds surélevés sans creuser le dos'],
[6,'push',2,'FHT',3,12,2,'pec','20:6 4:15',[20,34],'Bassin haut et tête dégagée'],
[41,'push',3,'FTS',2,10,3,'pec','6:8 4:25',[6,20],'Épaules contrôlées sans appui sur la tête'],
[42,'push',5,'FT',1,5,3,'pec','41:6 55:20',[41,6],'Sortie contrôlée et amplitude très partielle','inversion'],
[36,'push',3,'X',2,5,3,'pec','20:12 4:25',[20,0],'Réception souple, aucune recherche de hauteur'],
[38,'push',4,'FH',3,10,3,'pec','20:12 4:25',[20,0],'Sac léger immobilisé et répétitions strictes'],
[37,'push',3,'FTS',2,8,3,'pec','20:12 54:15',[35,20],'Décalage partiel et symétrique sans rotation'],
[39,'push',4,'FTS',1,6,3,'pec','37:5 54:20',[37,20],'Maintien du bassin avec aide active'],
[40,'push',5,'FTS',1,5,3,'pec','39:5 54:25',[39,37,20],'Main libre immédiatement disponible pour revenir en appui'],
[43,'push',2,'TH',3,12,2,'ec','20:5|0:10',[0,33],'Garder un appui ferme des pieds','assist'],
[15,'push',2,'FHE',2,18,2,'ec','43:8',[43,20],'Appui haut et descente sans antéprojection des épaules'],
[44,'push',4,'FH',2,8,3,'ec','15:10',[15,43],'Profondeur maîtrisée avant de charger'],
[29,'extra',1,'HT',6,18,1,'e','',[73,64],'Élastique léger, élévation sans hausser les épaules'],
[64,'pull',1,'TSEHR',6,16,1,'ed','',[78,1],'Omoplates mobiles sans extension lombaire'],
[1,'pull',1,'FHE',6,16,2,'edc','',[78,64],'Charnière de hanche et sac contrôlé'],
[78,'pull',1,'THE',6,16,1,'ec','',[1,64],'Ancrage stable et retour lent','band'],
[27,'pull',1,'FHE',4,15,2,'ec','64:8|1:8|78:8',[1,78,64],'Buste gainé, appuis permettant un tirage facile','row'],
[63,'pull',2,'STH',3,14,2,'ecp','27:6|1:10|78:10|64:12',[27,1,64],'Anneaux à même hauteur, inclinaison faible','rings'],
[47,'pull',2,'TS',3,10,2,'ec','64:10|1:8|27:5|78:8',[64,78],'Départ en suspension contrôlée, bras longs'],
[45,'pull',2,'TFH',3,10,2,'ec','47:4|27:8',[27,1,64],'Assistance des jambes et descente freinée'],
[7,'pull',2,'FHE',1,16,2,'ec','45:6|27:10|63:10 47:4',[45,27,64],'Premier essai sans élan, revenir à l’aide si nécessaire'],
[26,'pull',2,'FH',1,12,2,'ecp','45:6|27:10|7:3 47:4',[45,27,64],'Supination confortable sans balancement'],
[46,'pull',2,'FHE',1,14,2,'ec','45:6|27:10|7:3 47:4',[45,27,64],'Prise neutre prévue par le support','neutral'],
[48,'pull',4,'F',2,8,3,'ec','7:8 47:6',[7,45,64],'Suspension active et lest compatible avec le support'],
[30,'extra',1,'HE',6,16,1,'cp','',[64,1],'Garder le coude près du flanc'],
[31,'extra',2,'HST',6,16,1,'e','64:8|78:8|1:8',[64,73],'Finir le tirage sans lever les épaules','band'],
[2,'leg',1,'FHEMT',6,22,1,'gha','',[8,49],'Pied entier en appui et genou dans son axe'],
[8,'leg',1,'HES',4,14,2,'gh','2:6',[2,49],'Pas arrière contrôlé des deux côtés'],
[61,'leg',2,'HES',3,14,2,'gha','8:6',[8,2],'Freiner sans faire de pas de rattrapage'],
[49,'leg',1,'HES',4,14,2,'gha','2:6',[8,2],'Marche basse et retour contrôlé'],
[16,'leg',2,'FHS',3,12,2,'gh','8:8|49:8',[8,2],'Appui arrière stable, bassin de face'],
[50,'leg',2,'TMS',2,9,2,'gha','8:8|16:6|61:8 2:10',[8,2],'Appui mural et profondeur maîtrisée de chaque côté'],
[51,'leg',4,'FTS',1,6,3,'gha','50:6 2:12',[50,8,2],'Talon posé, retour contrôlé en amplitude réduite'],
[3,'hinge',1,'HESR',6,20,1,'hd','',[62,17],'Extension des hanches sans cambrure'],
[62,'hinge',2,'HST',4,14,2,'hd','3:10',[3],'Bassin horizontal sur une jambe'],
[17,'hinge',2,'FH',5,14,2,'hd','3:10',[3,62],'Hanches en arrière et dos neutre, charge proche'],
[52,'hinge',3,'FT',2,7,3,'gh','62:8 3:12',[62,3],'Inclinaison minime, mains prêtes et aide suffisante','nordic'],
[53,'hinge',5,'FT',1,5,3,'gh','52:6 62:10',[52,62,3],'Retour strict sur faible amplitude, mains prêtes','nordic'],
[9,'extra',1,'ES',8,20,1,'a','',[76,12],'Monter sans rebond et contrôler la descente'],
[60,'impact',2,'XT',5,15,2,'ag','9:12 2:10',[9,2],'Contacts bas et silencieux'],
[59,'impact',3,'X',3,6,3,'agh','60:10 2:12',[60,2],'Réception stable avant chaque nouveau saut'],
[11,'core',1,'TSR',4,12,1,'dh','',[4],'Expirer en gardant le bassin immobile'],
[4,'core',1,'SET',10,60,1,'ed','',[11],'Respirer sans creuser le dos'],
[54,'core',2,'ST',8,40,2,'ed','4:15|11:8',[11,4],'Bassin haut et épaule stable des deux côtés'],
[55,'core',2,'ST',8,35,2,'dh','11:8|4:20',[11,4],'Bas du dos stable et jambes groupées au besoin'],
[56,'core',2,'STH',3,14,2,'eh','47:4 4:20',[55,11],'Épaules actives et absence de balancement'],
[28,'core',4,'FT',2,10,3,'eh','56:9 55:15',[56,55],'Descente lente sans oscillation'],
[57,'core',2,'ST',4,20,2,'eph','43:6|15:3 4:20',[55,11],'Épaules basses et genoux groupés en appui'],
[58,'core',4,'FTS',2,18,3,'eph','57:12 55:18',[57,55,11],'Extension brève des jambes sans effondrement des épaules'],
[68,'carry',1,'FSE',10,50,1,'pc','',[64,4],'Prise sûre pendant toute la tenue'],
[10,'carry',1,'FESC',10,50,2,'pdh','',[68,77],'Trajet dégagé et pose contrôlée des charges'],
[65,'carry',2,'SF',8,40,2,'pdh','10:15',[10,68],'Tronc vertical et demi-tour après dépose'],
[66,'carry',3,'EC',40,300,2,'ghd','12:600 2:10',[12,77],'Sac plaqué, pas réguliers et respiration facile'],
[67,'extra',2,'FH',6,15,1,'ec','68:15|10:15',[68,64],'Élévation verticale sans rouler les épaules'],
[77,'run',1,'CRM',300,1800,1,'ah','',[13,12],'Allure indolore et conversation facile'],
[12,'run',1,'CER',420,1800,1,'agh','',[77],'Marche dynamique à allure parlée'],
[69,'run',2,'CE',40,180,2,'agh','12:540',[12,77],'Trottiner sans s’essouffler et marcher entre les efforts'],
[14,'run',2,'CE',120,2400,2,'agh','69:60|12:840',[69,12],'Course lente sur terrain régulier, conversation possible'],
[70,'run',3,'XC',6,12,2,'agh','14:1200',[14,69],'Accélération progressive et décélération fluide'],
[71,'run',4,'X',4,8,3,'agh','70:9 14:1200',[70,14],'Freinage maîtrisé et récupération complète','sprint'],
[32,'run',5,'XC',5,10,3,'agh','71:6 70:9',[71,70,69],'Relâchement à chaque répétition, récupération complète','sprint'],
[13,'mob',1,'MRT',120,480,1,'ehga','',[77,75],'Mobiliser progressivement sans forcer'],
[72,'mob',1,'MR',20,60,1,'p','',[13,73],'Transférer peu de poids sur les mains'],
[73,'mob',1,'MR',30,90,1,'e','',[13,74],'Garder les côtes basses et respirer'],
[74,'mob',1,'MR',25,90,1,'de','',[13,73],'Mobiliser le thorax sans entraîner le bassin'],
[75,'mob',1,'MR',30,90,1,'hg','',[13,74],'Transitions de hanches contrôlées'],
[76,'mob',1,'MR',25,90,1,'ag','',[13,75],'Garder le talon au sol pendant la flexion'],
]
export const weighted = [38, 44, 48, 66]
export const ballistic = [36, 59, 60, 70, 71, 32]
const sides = [
  8, 11, 16, 37, 39, 40, 49, 50, 51, 54, 61, 62, 65, 72, 74, 75, 76,
]
export const units = { rep: 'rép.', s: 's', m: 'm' }
export const rules = config.map(
  ([
    id,
    slot,
    phase,
    axes,
    base,
    cap,
    risk,
    stress,
    needs,
    alternatives,
    cue,
    check,
  ]) => {
    const x = byId[id]
    const gates = needs
      ? needs
          .split(' ')
          .map((g) => g.split('|').map((v) => v.split(':').map(Number)))
      : []
    const prep = gates.flatMap((g) => g.map(([k]) => k))
    const place = ballistic.includes(id)
      ? 'Après échauffement'
      : slot === 'mob'
        ? 'Mobilité'
        : slot === 'run'
          ? 'Bloc cardio'
          : slot === 'extra' || slot === 'carry' || slot === 'core'
            ? 'Fin de séance'
            : 'Bloc principal'
    return {
      ...x,
      slot,
      phase,
      axes,
      base,
      cap,
      risk,
      joints: [...stress].map((k) => joints[k]),
      gates,
      prep,
      alternatives,
      cue,
      check,
      place,
      side: sides.includes(id),
      weighted: weighted.includes(id),
      ballistic: ballistic.includes(id),
    }
  },
)
export const rule = Object.fromEntries(rules.map((r) => [r.id, r]))
if (
  Object.keys(rule).length !== exercises.length ||
  exercises.some((x) => !rule[x.id])
)
  throw Error('Référentiel incomplet')
export const paths = Object.fromEntries(
  [...new Set(exercises.map((x) => x.family))].map((f) => [
    f,
    Object.keys(goals).map((a) =>
      rules
        .filter((r) => r.family === f && r.axes.includes(a))
        .map((r) => r.id),
    ),
  ]),
)
export const doseText = (r, n) =>
  n + ' ' + units[r.unit] + (r.side ? ' par côté' : '')
export const gateText = (g) =>
  g.map(([id, n]) => byId[id].fr + ' × ' + doseText(rule[id], n)).join(' ou ')
