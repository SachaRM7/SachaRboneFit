import { oauth } from "@/lib/dot/oauth";
export async function GET(
  req: Request,
  ctx: { params: Promise<{ operation: string }> },
) {
  return oauth(req, (await ctx.params).operation);
}
export const POST = GET;
