import { maintien, type Signal } from "@/lib/video/signal";
import { z } from "zod";
import { rules, phases, gateText } from "./adaptive/rules";
import { evaluate, history, progression } from "./adaptive/history";
import { program } from "./adaptive/planner";
import { gear, names } from "./catalog";
import type { FormatEffort, Mesure } from "@/lib/engine/mesures";

export const preferencesSchema = z.strictObject({
  minutes: z.number().int().min(5).max(120).optional(),
  goal: z.enum(["F", "H", "E", "T", "M", "C", "X", "S"]).optional(),
  checks: z.record(z.string().max(30), z.boolean()).optional(),
  inventory: z
    .record(
      z.enum(Object.keys(gear) as [string, ...string[]]),
      z.strictObject({
        owned: z.boolean(),
        safe: z.boolean(),
        capacity: z.number().positive().max(2000).optional(),
        weighted: z.boolean().optional(),
      }),
    )
    .optional(),
  advanced: z.boolean().optional(),
  exclude: z.array(z.number().int()).max(73).optional(),
});
export type Preferences = z.infer<typeof preferencesSchema>;
type Movement = (typeof import("./library.json"))[number] & {
  slot: string;
  side: boolean;
  base: number;
  cap: number;
  phase: number;
  weighted: boolean;
  ballistic: boolean;
  cue: string;
  gates: number[][][];
  alternatives: number[];
  check?: string;
};
export const catalogue = rules as Movement[];
const commun: Record<number, string> = {
  20: "push-up",
  7: "pull-up",
  26: "chin-up",
  46: "neutral-grip-pull-up",
  48: "weighted-pull-up",
  44: "weighted-dip",
  15: "dip",
  27: "inverted-row",
  28: "hanging-leg-raise",
  53: "nordic-hamstring-curl",
};
export function slug(id: number) {
  return commun[id] ?? (id === 11 ? "dead-bug-alterne" : "street-" + id);
}
export const parSlug = new Map(catalogue.map((x) => [slug(x.id), x]));
export function mouvement(id: number) {
  const r = catalogue.find((x) => x.id === id);
  if (!r) throw Error("Mouvement inconnu");
  return r;
}
export function format(r: Movement): FormatEffort | null {
  if (r.id === 10) return "portage";
  if (r.id === 65) return "portage_cote";
  if (r.id === 66) return "marche_lestee";
  if (r.id === 68) return "maintien";
  if ([32, 69, 70, 71].includes(r.id)) return "fractionne";
  if (r.unit === "s") return r.side ? "duree_cote" : "duree";
  return r.side ? "unilateral" : null;
}
export function convention(r: Movement) {
  if ([10, 65, 67, 68].includes(r.id)) return "poids_par_main";
  return [1, 17, 38, 44, 48, 66].includes(r.id) ? "poids_total" : "sans_charge";
}
export function quantite(m: Mesure | null, reps: number | null) {
  if (!m) return reps;
  if ("secondes" in m) return m.secondes;
  if ("metres" in m) return m.metres;
  if ("metresGauche" in m) return Math.min(m.metresGauche, m.metresDroite);
  if ("repsGauche" in m) return Math.min(m.repsGauche, m.repsDroite);
  return Math.min(m.secondesGauche, m.secondesDroite);
}
export type Item = {
  eid: number;
  sets: number;
  range: string;
  half?: number;
  kg?: number;
  leftKg?: number;
  rightKg?: number;
  recovery?: number;
  reason?: string;
};
export type Plan = {
  title: string;
  why: string;
  type: string;
  min: number;
  items: Item[];
  cycles?: number;
  rest: number;
  warm: number;
  reduced?: boolean;
};
export function dose(item: Item) {
  return item.half ?? Number(item.range);
}
export function cible(item: Item) {
  const r = mouvement(item.eid);
  return (
    dose(item) +
    " " +
    (r.unit === "rep" ? "rép." : r.unit) +
    (r.side ? " par côté" : "") +
    (item.kg
      ? " · " + item.kg + " kg"
      : item.leftKg && item.rightKg
        ? " · " + item.leftKg + " / " + item.rightKg + " kg"
        : "")
  );
}
export function semaine(
  data: Parameters<typeof history>[0],
  week: number,
  now: number,
  signals: Signal[] = [],
) {
  const h = history(data, now);
  const library = catalogue.map((r) => {
    const e = evaluate(r, h);
    const reasons: string[] = [...e.reasons];
    if ((r.phase >= 4 || r.ballistic || r.weighted) && !data.advanced)
      reasons.push("Objectifs avancés facultatifs");
    return {
      id: r.id,
      name: r.fr,
      family: r.family,
      reasons,
      main: names(r.main),
      secondary: names(r.secondary),
      stabilizers: names(r.stabilizers),
      gates: r.gates.map(gateText),
      alternatives: r.alternatives.map((id) => mouvement(id).fr),
      steps: r.steps,
      start: r.start,
      safety: r.safety,
      cue: r.cue,
      breath: r.breath,
      errors: r.errors,
      base: r.base,
      unit: r.unit,
      cap: r.cap,
    };
  });
  const plans = Array.from({ length: 7 }, (_, i) => {
    const p = program(data, week, i, now) as Plan;
    p.items = p.items.filter((x) =>
      library.some((r) => r.id === x.eid && !r.reasons.length),
    );
    return {
      ...p,
      items: p.items.map((it) => {
        const signal = signals.find(
          (s) => s.mouvement === it.eid && maintien(s, now),
        );
        const last = (h.byMove as Record<number, {last?: {age:number; dose:number}}>)[it.eid]?.last;
        const limite =
          signal && last && last.age < 42 && last.dose > 0 && !p.cycles
            ? Math.floor(last.dose)
            : null;
        const adapted =
          limite && dose(it) > limite
            ? {
                ...it,
                range: String(limite),
                reason:
                  "Consolidation vidéo acceptée · plafond de " +
                  limite +
                  " répétitions",
              }
            : it;
        return {
          ...adapted,
          label: cible(adapted),
          sets: p.cycles ?? it.sets,
          maintien: adapted !== it ? adapted.reason : null,
        };
      }),
    };
  });
  return {
    library,
    plans,
    week,
    stage: h.stage as number,
    phase: phases[h.stage],
    progress: progression(data, now),
    stop: h.stop,
  };
}
