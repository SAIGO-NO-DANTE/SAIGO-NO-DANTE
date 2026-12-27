import { NextRequest, NextResponse } from "next/server";
import { createHmac, randomUUID } from "node:crypto";
import { z } from "zod";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkRequestRateLimit, rateLimitResponse } from "@/lib/server/rate-limit";
import { discoveryUserId } from "@/features/community/server";
import { isAllowedRequestOrigin } from "@/lib/server/request-origin";
const schema = z.object({
  kind: z.enum(["identity", "deck", "planner"]),
  id: z.string().uuid(),
});
export async function POST(request: NextRequest) {
  // Behind the tunnel nextUrl is http://<host>, so the https origin is matched by host.
  const origin = request.headers.get("origin");
  if (origin && !isAllowedRequestOrigin(origin, request.nextUrl.origin, request.headers.get("host"), []))
    return new Response(null, { status: 403 });
  const limit = checkRequestRateLimit(request, {
    scope: "discovery-visit",
    bucket: "write",
  });
  if (!limit.allowed) return rateLimitResponse(limit);
  try {
    const { kind, id } = schema.parse(await request.json());
    const secret = process.env.NEXTAUTH_SECRET;
    if (!secret) throw Error();
    const db = createAdminClient().schema("limbus");
    // The three tables all have a uuid `id`; the client types one table at a time, so the union is read as one.
    const table = {
      identity: "identities",
      deck: "decks",
      planner: "md_plans",
    }[kind] as "decks";
    const { data, error } = await db
      .from(table)
      .select("id")
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    if (!data) return new Response(null, { status: 404 });
    const old = request.cookies.get("limbus_visitor")?.value;
    const visitor =
      old && z.string().uuid().safeParse(old).success ? old : randomUUID();
    const hash = createHmac("sha256", secret)
      .update("discovery:" + visitor)
      .digest("hex");
    // Logged-in visits also feed the personal shelf. A failed lookup is logged and the visit stays anonymous.
    const email = (await getServerSession(authOptions))?.user?.email;
    const userId = email
      ? await discoveryUserId(db, email).catch((error: Error) => { console.error("[discovery/visit]", error.message); return null; })
      : null;
    const result = await db
      .from("discovery_visits")
      .upsert(
        {
          visitor_hash: hash,
          kind,
          entity_id: id,
          day: new Date().toISOString().slice(0, 10),
          ...(userId && { user_id: userId }),
        },
        {
          onConflict: "visitor_hash,kind,entity_id,day",
          ignoreDuplicates: !userId,
        },
      );
    if (result.error) throw result.error;
    const response = new NextResponse(null, {
      status: 204,
      headers: { "Cache-Control": "no-store" },
    });
    response.cookies.set("limbus_visitor", visitor, {
      httpOnly: true,
      sameSite: "lax",
      secure: request.headers.get("x-forwarded-proto") === "https" || request.nextUrl.protocol === "https:",
      maxAge: 60 * 60 * 24 * 180,
      path: "/",
    });
    return response;
  } catch (e) {
    return NextResponse.json(
      { error: "Visit unavailable" },
      // A body that is not JSON is the caller's mistake, like one that fails the schema.
      { status: e instanceof z.ZodError || e instanceof SyntaxError ? 400 : 503 },
    );
  }
}
