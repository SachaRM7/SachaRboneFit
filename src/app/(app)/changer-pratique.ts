"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAuthenticatedUserId } from "@/lib/supabase/auth-helper";
import { clePratique, type Pratique } from "@/lib/pratique";

// Préférence de consultation uniquement. Ni activation de programme, ni création de séance.
export async function changerPratique(
  pratique: Pratique,
  origine?: "programme-salle" | "programme-street",
) {
  const userId = await getAuthenticatedUserId();
  if (!userId) redirect("/login");
  if (pratique !== "salle" && pratique !== "street") throw Error("Pratique inconnue");

  (await cookies()).set(clePratique(userId), pratique, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    maxAge: 365 * 86400,
  });

  // Sortir d’une consultation explicite (?programme=… ou /programme/street).
  if (origine === "programme-salle") redirect("/sessions/new");
  if (origine === "programme-street") redirect("/dashboard");
}
