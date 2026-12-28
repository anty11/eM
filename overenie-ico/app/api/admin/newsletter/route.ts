import { NextResponse } from "next/server";
import { handler, requireUser } from "@/lib/auth/guard";
import { listSubscribers } from "@/lib/newsletter";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Administrácia: odberatelia noviniek; ?format=csv = export pre marketingový nástroj. */
export const GET = handler(async (req) => {
  await requireUser({ admin: true });
  const list = await listSubscribers();
  if (new URL(req.url).searchParams.get("format") === "csv") {
    const csv = ["email;prihlásený;zdroj;súhlas", ...list.map((s) => [s.email, s.at, s.source, s.consent].map((x) => `"${String(x).replace(/"/g, '""')}"`).join(";"))].join("\n");
    return new NextResponse(`\uFEFF${csv}`, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="obozretne-odberatelia-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "no-store" } });
  }
  return NextResponse.json({ count: list.length, latest: list.slice(0, 20) });
});
