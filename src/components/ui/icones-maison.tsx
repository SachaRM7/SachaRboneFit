import type { SVGProps } from "react";

/** Les pictogrammes de la charte absents de Tabler. Même usage : `size`, `strokeWidth`, `currentColor`. */
type Props = SVGProps<SVGSVGElement> & { size?: number | string };

function Trait({ size = 24, strokeWidth = 2, children, ...props }: Props) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" {...props}>
      {children}
    </svg>
  );
}

/** Le jour : calendrier au bandeau plein, jours en points. */
export function CalendrierJour(props: Props) {
  return <Trait {...props}>
    <rect x="2.5" y="3" width="19" height="18" rx="3.6" />
    <path d="M2.5 8.6V6.6A3.6 3.6 0 0 1 6.1 3h11.8a3.6 3.6 0 0 1 3.6 3.6v2z" fill="currentColor" />
    <path d="M10 12.4h.01M13.6 12.4h.01M17.2 12.4h.01M6.8 15.2h.01M10 15.2h.01M13.6 15.2h.01M17.2 15.2h.01M6.8 18h.01M10 18h.01M13.6 18h.01" strokeWidth={1.7} />
  </Trait>;
}

/** Le Street Workout : portique et anneaux. */
export function Portique(props: Props) {
  return <Trait {...props}>
    <path d="M3 21V4M21 21V4M1.8 5h20.4M9 5v4.4M15 5v4.4" />
    <circle cx="9" cy="11.6" r="2.2" /><circle cx="15" cy="11.6" r="2.2" />
  </Trait>;
}

/** Les progrès : une courbe dans son cadre. */
export function CourbeCadre(props: Props) {
  return <Trait {...props}>
    <rect x="2.5" y="2.5" width="19" height="19" rx="4.2" />
    <path d="m6.8 14.8 3.3-3.4 2.9 2.7 4.2-4.7M13.7 9h3.6v3.6" />
  </Trait>;
}

/** Le Coach : trois éclats pleins. */
export function Eclats({ size = 24, ...props }: Props) {
  const eclat = (x: number, y: number, r: number) =>
    `M${x} ${y - r}C${x + r * 0.14} ${y - r * 0.3} ${x + r * 0.3} ${y - r * 0.14} ${x + r} ${y}C${x + r * 0.3} ${y + r * 0.14} ${x + r * 0.14} ${y + r * 0.3} ${x} ${y + r}C${x - r * 0.14} ${y + r * 0.3} ${x - r * 0.3} ${y + r * 0.14} ${x - r} ${y}C${x - r * 0.3} ${y - r * 0.14} ${x - r * 0.14} ${y - r * 0.3} ${x} ${y - r}Z`;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth={0.5} strokeLinejoin="round" {...props}>
      <path d={eclat(14.2, 14.6, 8)} /><path d={eclat(5.4, 8.2, 3.7)} /><path d={eclat(11.4, 3.5, 2.6)} />
    </svg>
  );
}

/** Les courbatures : un bras fléchi. */
export function Biceps(props: Props) {
  return <Trait {...props}>
    <path d="M4 19.5c-.9-3.3-.9-6.2.1-9.300L6 4.600c.300-.9 1.1-1.4 2-1.200l2.7.6c.9.2 1.3 1.1 1 1.900l-.5 1.300c-.300.8-1 1.2-1.8 1.100l-1-.1-.5 3.6" />
    <path d="M7.9 11.800c1.6.7 2.8 1.8 3.5 3.2 1-2.6 3.3-4 5.9-3.7 2 .200 3.6 1.3 4.5 3M4 19.500c4.8 2.3 11.3 2 16.6-1.300M9.3 17.300c1.1-.1 1.8-.9 2.1-2.3" />
  </Trait>;
}

/** Les symptômes : une croix dans son bouclier. */
export function BouclierCroix(props: Props) {
  return <Trait {...props}>
    <path d="M12 2.3c2.6 1.9 5.4 2.8 8.7 2.9.9 7.3-1.3 13-8.7 16.5C4.6 18.2 2.4 12.5 3.3 5.2 6.6 5.1 9.4 4.2 12 2.3Z" />
    <path d="M10.3 7.6h3.4v2.9h2.9v3.4h-2.9v2.9h-3.4v-2.9H7.4v-3.4h2.9z" />
  </Trait>;
}

/** Repas et horaire : une fourchette, une horloge. */
export function RepasHeure(props: Props) {
  return <Trait {...props}>
    <path d="M2 3v4.200a2.3 2.3 0 0 0 4.6 0V3M4.3 3v13.5" />
    <path d="M9.8 5.200A8.3 8.3 0 0 1 21.5 10.700M14.2 6.900v4.300l2.2 1.600M8 14.600a8.3 8.3 0 0 0 4.9 4.7" />
    <circle cx="18.2" cy="17.6" r="3.9" fill="currentColor" stroke="none" />
    <path d="M18.2 15.600v2.100h1.7" stroke="var(--carte)" strokeWidth={1.2} />
  </Trait>;
}
