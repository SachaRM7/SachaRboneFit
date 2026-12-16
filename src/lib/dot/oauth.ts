import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, or } from "drizzle-orm";
import { db } from "@/db/client";
import { dotGrants } from "@/db/schema";
import { getAuthenticatedUserId } from "@/lib/supabase/auth-helper";
export const hash = (s: string) =>
  createHash("sha256").update(s).digest("base64url");
const random = () => randomBytes(32).toString("base64url");
const scopes = ["fit.read", "fit.write"];
const headers = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};
const json = (v: unknown, status = 200) =>
  Response.json(v, { status, headers });
const error = (error = "invalid_request") => json({ error }, 400);
export function issuer() {
  const origin = process.env.FIT_MCP_ORIGIN;
  if (!origin) return null;
  const uri = new URL(origin);
  if (
    uri.origin !== origin ||
    !(
      uri.protocol === "https:" ||
      (uri.hostname === "127.0.0.1" && process.env.NODE_ENV !== "production")
    )
  )
    return null;
  return origin;
}
function allowed(uri: string) {
  try {
    return (
      !!uri &&
      process.env.FIT_DOT_REDIRECTS?.split(",").includes(uri) &&
      new URL(uri).protocol === "https:" &&
      !new URL(uri).hash
    );
  } catch {
    return false;
  }
}
const client = (uri: string) => "fit_" + hash(uri);
export function metadata(resource = false) {
  const base = issuer();
  if (!base) return json({ error: "unconfigured" }, 503);
  return json(
    resource
      ? {
          resource: base + "/mcp",
          authorization_servers: [base],
          scopes_supported: scopes,
          bearer_methods_supported: ["header"],
        }
      : {
          issuer: base,
          authorization_endpoint: base + "/oauth/authorize",
          token_endpoint: base + "/oauth/token",
          registration_endpoint: base + "/oauth/register",
          revocation_endpoint: base + "/oauth/revoke",
          grant_types_supported: ["authorization_code", "refresh_token"],
          response_types_supported: ["code"],
          scopes_supported: scopes,
          code_challenge_methods_supported: ["S256"],
          token_endpoint_auth_methods_supported: ["none"],
        },
  );
}
export async function oauth(req: Request, op: string) {
  const base = issuer();
  if (!base) return json({ error: "unconfigured" }, 503);
  if (op === "register" && req.method === "POST") {
    const input = await req.json().catch(() => null);
    const r = input?.redirect_uris;
    if (
      !Array.isArray(r) ||
      r.length !== 1 ||
      !allowed(r[0]) ||
      (input.token_endpoint_auth_method &&
        input.token_endpoint_auth_method !== "none")
    )
      return error("invalid_redirect_uri");
    return json(
      {
        client_id: client(r[0]),
        redirect_uris: r,
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
      },
      201,
    );
  }
  const get = req.method === "GET";
  const p = get
    ? new URL(req.url).searchParams
    : new URLSearchParams(await req.text());
  if (!get && op === "authorize") {
    const form = new URLSearchParams(new URL(req.url).search);
    const decision = p.get("decision"),
      write = p.get("write");
    for (const key of [...p.keys()]) p.delete(key);
    form.forEach((value, k) => p.set(k, value));
    p.set("decision", decision ?? "");
    p.set("write", write ?? "");
  }
  const val = (name: string) => p.get(name) ?? "";
  const redirect = val("redirect_uri"),
    id = val("client_id"),
    resource = base + "/mcp";
  if (op === "authorize") {
    const challenge = val("code_challenge"),
      requested = (val("scope") || "fit.read").split(" ");
    if (
      !allowed(redirect) ||
      id !== client(redirect) ||
      val("resource") !== resource ||
      val("response_type") !== "code" ||
      val("code_challenge_method") !== "S256" ||
      !/^[a-zA-Z0-9_-]{43}$/.test(challenge) ||
      requested.some((x) => !scopes.includes(x)) ||
      !requested.includes("fit.read")
    )
      return error();
    const uid = await getAuthenticatedUserId();
    if (!uid)
      return new Response(
        "Connecte-toi à Fit dans ce navigateur puis relance la connexion depuis Dot.",
        { status: 401, headers },
      );
    if (get) {
      const label = new URL(redirect).hostname;
      return new Response(
        `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Accès Dot · SachaRbone Fit</title><body style="background:#f7f7f2;color:#25352c;font:17px/1.5 system-ui;max-width:28rem;margin:10vh auto;padding:24px"><strong>SachaRbone Fit</strong><h1>Connecter mon Dot</h1><p>Autoriser ${label} à lire ton profil sportif, tes séances, performances, objectifs, informations de récupération et de nutrition, ton matériel et tes rapports techniques. Les vidéos et photos restent privées.</p><form method="post">${requested.includes("fit.write") ? '<label><input type="checkbox" name="write" value="yes"> Autoriser aussi les écritures sportives et les propositions de programme</label>' : ""}<p>Accès révocable dans Fit à tout moment. Renouvellement pendant 90 jours maximum.</p><button style="padding:16px;background:#dbef91;border:0;border-radius:12px;font:inherit" name="decision" value="ok">Autoriser</button> <button style="padding:16px" name="decision" value="no">Refuser</button></form></body></html>`,
        {
          headers: {
            ...headers,
            "Content-Type": "text/html; charset=utf-8",
            "Content-Security-Policy":
              "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; form-action 'self' " +
              new URL(redirect).origin,
          },
        },
      );
    }
    if (req.headers.get("origin") !== base) return error();
    // Le formulaire ne transporte que le choix. Toutes les valeurs OAuth sont dans l’URL d’origine.
    const back = new URL(redirect);
    if (p.has("state")) back.searchParams.set("state", val("state"));
    if (val("decision") === "ok") {
      const code = random();
      await db
        .insert(dotGrants)
        .values({
          userId: uid,
          client: id,
          callback: redirect,
          challenge,
          scope:
            requested.includes("fit.write") && val("write") === "yes"
              ? "fit.read fit.write"
              : "fit.read",
          codeHash: hash(code),
          expires: Date.now() + 90000,
          renewUntil: Date.now() + 90 * 86400000,
        });
      back.searchParams.set("code", code);
    } else back.searchParams.set("error", "access_denied");
    return new Response(null, {
      status: 303,
      headers: { ...headers, Location: back.href },
    });
  }
  if (get) return error();
  if (op === "revoke") {
    const token = hash(val("token"));
    await db
      .update(dotGrants)
      .set({ revoked: true })
      .where(
        or(eq(dotGrants.accessHash, token), eq(dotGrants.refreshHash, token)),
      );
    return json({});
  }
  if (op !== "token" || (val("resource") && val("resource") !== resource))
    return error();
  const refresh = val("grant_type") === "refresh_token",
    verifier = val("code_verifier");
  if (
    !refresh &&
    (val("grant_type") !== "authorization_code" ||
      !allowed(redirect) ||
      id !== client(redirect) ||
      !/^[\w.~-]{43,128}$/.test(verifier))
  )
    return error("invalid_grant");
  const now = Date.now(),
    access = random(),
    renew = random();
  return db.transaction(async (tx) => {
    const [g] = await tx
      .select()
      .from(dotGrants)
      .where(
        and(
          eq(dotGrants.client, id),
          eq(dotGrants.revoked, false),
          gt(dotGrants.renewUntil, now),
          refresh
            ? eq(dotGrants.refreshHash, hash(val("refresh_token")))
            : and(
                eq(dotGrants.codeHash, hash(val("code"))),
                eq(dotGrants.challenge, hash(verifier)),
                eq(dotGrants.callback, redirect),
                gt(dotGrants.expires, now),
              ),
        ),
      )
      .for("update");
    if (!g || !allowed(g.callback)) return error("invalid_grant");
    if (val("scope") && val("scope") !== g.scope) return error("invalid_scope");
    await tx
      .update(dotGrants)
      .set({
        codeHash: null,
        accessHash: hash(access),
        refreshHash: hash(renew),
        expires: now + 3600000,
      })
      .where(eq(dotGrants.id, g.id));
    return json({
      access_token: access,
      token_type: "Bearer",
      refresh_token: renew,
      scope: g.scope,
      expires_in: 3600,
    });
  });
}
