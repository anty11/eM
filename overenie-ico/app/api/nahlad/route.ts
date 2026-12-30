import { NextResponse } from "next/server";
import { kv } from "@/lib/auth/kv";
import { handler } from "@/lib/auth/guard";
import { runOne } from "@/lib/scan";
import { bump } from "@/lib/metrics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const ipOf = (req: Request) => (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "neznáma";

/** Verejná ukážka pred objednávkou jednorazového overenia: ?ico= → názov, sídlo, právna forma, vznik, zánik (z RPO). 20 dopytov / IP / hod. */
export const GET = handler(async (req) => {
  if ((await kv().incr(`rl:nahlad:${ipOf(req)}`, 3600)) > 20) return NextResponse.json({ error: "Príliš veľa dopytov – skúste to o hodinu alebo pokračujte v objednávke." }, { status: 429 });
  const ico = (new URL(req.url).searchParams.get("ico") || "").replace(/\D/g, "");
  if (ico.length < 6 || ico.length > 8) return NextResponse.json({ error: "IČO má 6 až 8 číslic." }, { status: 400 });
  await bump("preview");
  const r = await runOne(ico.padStart(8, "0"), "rpo", {}).catch(() => null);
  const p = r?.profile;
  if (!p?.name || p.notFound)
    return NextResponse.json(
      { error: r?.check.status === "error" ? "Register teraz neodpovedá – objednávku môžete odoslať aj tak, firmu overíme." : "V slovenskom registri sme IČO nenašli. Ak ide o českú firmu, objednávku odošlite – overíme ju podľa českých registrov." },
      { status: r?.check.status === "error" ? 502 : 404 },
    );
  return NextResponse.json({ ico: p.ico, name: p.name, address: p.address, legalForm: p.legalForm, established: p.established, terminated: p.terminated }, { headers: { "Cache-Control": "no-store" } });
});
