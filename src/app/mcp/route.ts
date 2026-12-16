import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db/client";
import { dotGrants } from "@/db/schema";
import { serveur } from "@/lib/dot/tools";
import { hash, issuer } from "@/lib/dot/oauth";
export const runtime = "nodejs";
export async function POST(req: Request) {
  const base = issuer();
  if (!base) return new Response(null, { status: 503 });
  if (req.headers.has("origin") && req.headers.get("origin") !== base)
    return new Response(null, { status: 403 });
  const token = /^Bearer ([\w-]{43})$/i.exec(
    req.headers.get("authorization") ?? "",
  )?.[1];
  const grant =
    token &&
    (await db.query.dotGrants.findFirst({
      where: and(
        eq(dotGrants.accessHash, hash(token)),
        eq(dotGrants.revoked, false),
        gt(dotGrants.expires, Date.now()),
        gt(dotGrants.renewUntil, Date.now()),
      ),
    }));
  if (!grant || !grant.scope.split(" ").includes("fit.read"))
    return new Response(null, {
      status: 401,
      headers: {
        "WWW-Authenticate": `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource/mcp"`,
        "Cache-Control": "no-store",
      },
    });
  const server = serveur(grant),
    transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
  await server.connect(transport);
  try {
    return await transport.handleRequest(req);
  } finally {
    await server.close();
  }
}
export function GET() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}
