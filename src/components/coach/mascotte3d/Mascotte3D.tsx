"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Lecteur } from "./lecteur";
import type { Etat3D, Geste } from "./regie";
import { declarerVisible } from "./scene";

/** L'appareil sait-il, et l'athlète veut-il ? Sinon l'image fixe reste seule. */
export function peutJouer3D() {
  return typeof WebGL2RenderingContext !== "undefined" && typeof DecompressionStream !== "undefined"
    && !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    && !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
}
const GESTES: readonly Geste[] = ["surprise", "hochement", "saut", "salut"];
let aSalue = false, dejaOuvert = false;

/**
 * LE COACH EN 3D, posé par-dessus son image fixe.
 *
 * L'image vient du même modèle, au même cadrage : quand la 3D est prête, elle la
 * remplace sans que rien ne bouge. Si la 3D ne peut pas s'ouvrir, l'image reste.
 */
export function Mascotte3D({ etat, cote, className, style, onPret, compagnon, children }: { etat: Etat3D; compagnon: boolean; cote: number; className: string; style: CSSProperties; onPret: () => void; children: ReactNode }) {
  const cadre = useRef<HTMLSpanElement>(null), toile = useRef<HTMLCanvasElement>(null), lecteur = useRef<Lecteur | null>(null), tour = useRef(0);
  const courant = useRef(etat), signaler = useRef(onPret); const [pret, setPret] = useState(false);
  useEffect(() => { signaler.current = onPret; }, [onPret]);
  useEffect(() => { courant.current = etat; lecteur.current?.changer(etat); }, [etat]);

  // Vue ou non, 3D ou non : le bouton de la barre a besoin de savoir si la page montre déjà le Coach.
  useEffect(() => {
    const boite = cadre.current; if (compagnon || !boite) return;
    const jeton = {}; if (typeof IntersectionObserver === "undefined") declarerVisible(jeton, true);
    const vue = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([x]) => declarerVisible(jeton, !!x?.isIntersecting)); vue?.observe(boite);
    return () => { vue?.disconnect(); declarerVisible(jeton, false); };
  }, [compagnon]);

  useEffect(() => {
    const boite = cadre.current, surface = toile.current; if (!boite || !surface || !peutJouer3D()) return;
    let parti = false, ouvert: Lecteur | null = null, retour = 0, salut = 0; let vue: IntersectionObserver | null = null;
    // Le regard suit le doigt ou la souris, puis redevient libre.
    const suivre = (e: PointerEvent) => { if (!ouvert) return; const r = boite.getBoundingClientRect(); ouvert.regarder((e.clientX - r.left - r.width / 2) / 220, (r.top + r.height * 0.3 - e.clientY) / 220); clearTimeout(retour); retour = window.setTimeout(() => ouvert?.regarderLibrement(), 1600); };
    const ouvrir = () => import("./lecteur").then(({ creerLecteur, moteurPret }) => { dejaOuvert ||= moteurPret(); const p = Math.round(boite.clientWidth * Math.min(3, window.devicePixelRatio || 1)); if (p) surface.width = surface.height = p; return parti ? null : creerLecteur(surface, courant.current); }).then((l) => {
      dejaOuvert = true;
      if (!l) return; if (parti) return l.liberer(); ouvert = lecteur.current = l; if (l.etat !== courant.current) l.changer(courant.current);
      vue = new IntersectionObserver(([x]) => l.visible(!!x?.isIntersecting)); vue.observe(boite); setPret(true); signaler.current();
      window.addEventListener("pointermove", suivre, { passive: true }); window.addEventListener("pointerdown", suivre, { passive: true });
      if (!aSalue && courant.current === "ready") { aSalue = true; salut = window.setTimeout(() => l.jouer("salut"), 700); }
    }).catch(() => { /* l'image fixe suffit */ });
    // Après l'essentiel de la page : la mascotte ne retarde jamais un écran.
    const attendre = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 250)), annuler = window.cancelIdleCallback ?? window.clearTimeout; const file = dejaOuvert ? 0 : attendre(() => void ouvrir(), { timeout: 1500 }); if (dejaOuvert) void ouvrir();
    return () => { parti = true; if (file) annuler(file); clearTimeout(retour); clearTimeout(salut); vue?.disconnect(); window.removeEventListener("pointermove", suivre); window.removeEventListener("pointerdown", suivre); ouvert?.liberer(); lecteur.current = null; };
  }, []);

  const pixels = Math.round(cote * Math.min(3, typeof window === "undefined" ? 2 : window.devicePixelRatio || 1));
  return (
    <span ref={cadre} className={`mascotte mascotte-3d ${className}`} style={style} data-pret={pret || undefined}
      onPointerDown={() => lecteur.current?.jouer(GESTES[tour.current++ % GESTES.length]!)}>
      {children}
      <canvas ref={toile} width={pixels} height={pixels} suppressHydrationWarning aria-hidden />
    </span>
  );
}
