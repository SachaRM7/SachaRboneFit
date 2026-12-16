import { redirect } from "next/navigation";
import { getAuthenticatedUserId } from "@/lib/supabase/auth-helper";
import { profilStreet } from "@/services/street";
import { EnTeteSecondaire } from "@/components/layout/EnTeteSecondaire";
import { Camera } from "@/components/ui/icons";
import { Street } from "./Street";
import "./street.css";
export default async function Page() {
  const id = await getAuthenticatedUserId();
  if (!id) redirect("/login");
  const { view } = await profilStreet(id);
  return (
    <section className="street">
      <EnTeteSecondaire titre="Street Workout" vers="/programme" />
      <a className="action gap-2" href="/programme/video"><Camera aria-hidden size={20} /> Caméra en direct</a>
      <Street view={view} />
    </section>
  );
}
