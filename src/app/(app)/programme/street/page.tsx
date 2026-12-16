import { redirect } from "next/navigation";
import { getAuthenticatedUserId } from "@/lib/supabase/auth-helper";
import { EspaceStreet } from "./EspaceStreet";

export default async function Page() {
  const id = await getAuthenticatedUserId();
  if (!id) redirect("/login");
  return <EspaceStreet userId={id} />;
}
