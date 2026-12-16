import { it, expect, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { dotGrants, users, dotActions } from "@/db/schema";
import { hash, oauth, metadata } from "@/lib/dot/oauth";
import { POST } from "@/app/mcp/route";
const uid = randomUUID(),
  other = randomUUID();
vi.mock("@/lib/supabase/auth-helper", () => ({
  getAuthenticatedUserId: async () => uid,
}));
it("client MCP HTTP, PKCE, portée, rotation, deux utilisateurs, révocation et rejeu", async () => {
  const http = createServer(async (req, res) => {
    try {
      const chunks = [];
      for await (const part of req) chunks.push(part);
      const request = new Request(base + req.url, {
        method: req.method,
        headers: req.headers as Record<string, string>,
        body: chunks.length ? Buffer.concat(chunks) : undefined,
      });
      const response =
        req.url === "/mcp"
          ? await POST(request)
          : req.url?.startsWith("/.well-known/")
            ? metadata()
            : await oauth(
                request,
                new URL(request.url).pathname.split("/").at(-1)!,
              );
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch {
      res.writeHead(500);
      res.end();
    }
  });
  http.listen(0, "127.0.0.1");
  await once(http, "listening");
  const addr = http.address();
  if (typeof addr !== "object" || !addr) throw Error();
  const base = "http://127.0.0.1:" + addr.port,
    redirect = "https://dot.example/callback",
    resource = base + "/mcp";
  vi.stubEnv("FIT_MCP_ORIGIN", base);
  vi.stubEnv("FIT_DOT_REDIRECTS", redirect);
  const send = (path: string, data: Record<string, string>) =>
    fetch(base + path, {
      method: "POST",
      body: new URLSearchParams(data),
      headers: { Origin: base },
      redirect: "manual",
    });
  try {
    for (const id of [uid, other])
      await db.insert(users).values({ id, email: id + "@t.invalid" });
    expect((await send("/mcp", {})).status).toBe(401);
    const register = (url: string) =>
      fetch(base + "/oauth/register", {
        method: "POST",
        body: JSON.stringify({ redirect_uris: [url] }),
      });
    expect((await register(redirect + "x")).status).toBe(400);
    const { client_id } = await (await register(redirect)).json();
    const verifier = hash(randomUUID());
    const login = async (write: boolean) => {
      const qs = new URLSearchParams({
        response_type: "code",
        code_challenge: hash(verifier),
        code_challenge_method: "S256",
        state: "abc",
        client_id,
        redirect_uri: redirect,
        resource,
        scope: "fit.read fit.write",
      });
      const loc = (
        await send("/oauth/authorize?" + qs, {
          decision: "ok",
          write: write ? "yes" : "no",
        })
      ).headers.get("location")!;
      const code = new URL(loc).searchParams.get("code")!;
      const args = {
        grant_type: "authorization_code",
        code,
        client_id,
        redirect_uri: redirect,
        resource,
        code_verifier: verifier,
      };
      expect(
        (await send("/oauth/token", { ...args, code_verifier: hash("wrong") }))
          .status,
      ).toBe(400);
      const response = await send("/oauth/token", args);
      expect(response.status).toBe(200);
      expect((await send("/oauth/token", args)).status).toBe(400);
      return response.json();
    };
    async function connect(token: string) {
      const c = new Client({ name: "recette", version: "1" });
      await c.connect(
        new StreamableHTTPClientTransport(new URL(resource), {
          requestInit: { headers: { Authorization: "Bearer " + token } },
        }),
      );
      return c;
    }
    const ro = await login(false),
      read = await connect(ro.access_token);
    expect((await read.listTools()).tools).toHaveLength(14);
    const op = {
      name: "mettre_a_jour_objectif",
      arguments: {
        cle: randomUUID(),
        explicit: true,
        objectif: "Objectif de recette",
      },
    };
    expect((await read.callTool(op)).isError).toBe(true);
    await read.close();
    const rw = await login(true);
    await db
      .update(dotGrants)
      .set({ expires: 0 })
      .where(eq(dotGrants.accessHash, hash(rw.access_token)));
    const refresh = {
      grant_type: "refresh_token",
      client_id,
      refresh_token: rw.refresh_token,
      resource,
    };
    const renewed = await (await send("/oauth/token", refresh)).json();
    expect((await send("/oauth/token", refresh)).status).toBe(400);
    const write = await connect(renewed.access_token);
    expect((await write.listTools()).tools).toHaveLength(21);
    expect((await write.callTool(op)).isError).toBeFalsy();
    expect((await write.callTool(op)).isError).toBeFalsy();
    expect(
      (
        await write.callTool({
          ...op,
          arguments: { ...op.arguments, objectif: "Autre" },
        })
      ).isError,
    ).toBe(true);
    expect(
      (await db.query.users.findFirst({ where: eq(users.id, uid) }))
        ?.objectifChiffre,
    ).toBe("Objectif de recette");
    expect(
      (await db.query.users.findFirst({ where: eq(users.id, other) }))
        ?.objectifChiffre,
    ).toBeNull();
    expect(
      await db.$count(dotActions, eq(dotActions.cle, op.arguments.cle)),
    ).toBe(1);
    await send("/oauth/revoke", { token: renewed.refresh_token });
    expect(
      (
        await fetch(resource, {
          method: "POST",
          headers: { Authorization: "Bearer " + renewed.access_token },
        })
      ).status,
    ).toBe(401);
    await write.close();
  } finally {
    http.close();
    vi.unstubAllEnvs();
  }
});
