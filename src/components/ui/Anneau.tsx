import { useId, type ReactNode } from "react";

/**
 * Le petit cadran de la charte : un arc autour d'un pictogramme.
 *
 * `part` va de 0 à 1. `null` dit « pas encore de mesure » : l'arc reste une
 * esquisse éteinte, et ne prétend rien.
 */
export function Anneau({ part, children }: { part: number | null; children: ReactNode }) {
  const id = useId();
  const longueur = 100 * Math.min(1, Math.max(0, part ?? 0.3));
  return (
    <span className="anneau" data-vide={part === null || undefined} aria-hidden>
      <svg viewBox="0 0 36 36">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--anneau)" />
            <stop offset="1" stopColor="var(--anneau-fin)" />
          </linearGradient>
        </defs>
        <circle cx="18" cy="18" r="16" stroke="var(--anneau-fond)" />
        {longueur > 0 && (
          <circle cx="18" cy="18" r="16" stroke={`url(#${id})`} strokeLinecap="round"
            pathLength={100} strokeDasharray={`${longueur} 100`} transform="rotate(-90 18 18)" />
        )}
      </svg>
      {children}
    </span>
  );
}
