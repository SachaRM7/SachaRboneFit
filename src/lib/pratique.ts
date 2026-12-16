import { cookies } from "next/headers";

export type Pratique = "salle" | "street";

export function clePratique(userId: string) {
  return `fit-pratique-${userId}`;
}

export async function lirePratique(userId: string): Promise<Pratique> {
  const choix = (await cookies()).get(clePratique(userId));
  return choix?.value === "street" ? "street" : "salle";
}
