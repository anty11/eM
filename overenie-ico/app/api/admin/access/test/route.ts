import { NextResponse } from "next/server";
import { getProxyConfig, getSkProxyConfig } from "@/lib/access";
import { handler, requireUser } from "@/lib/auth/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Test proxy: výstupná IP adresa a krajina (ipinfo.io cez proxy) a dopyt do Registra diskvalifikácií cez proxy –
 * či justice.gov.sk odpovedá (200) namiesto 403.
 */
export const POST = handler(async (req) => {
  await requireUser({ admin: true });
  // ?sk=1 → slovenská (rezidenčná) proxy a test na zozname dlžníkov VšZP
  const sk = new URL(req.url).searchParams.get("sk") === "1";
  const px = sk ? await getSkProxyConfig() : await getProxyConfig();
  if (!px) return NextResponse.json({ ok: false, error: sk ? "Slovenská proxy nie je nastavená alebo je vypnutá." : "Proxy nie je nastavená alebo je vypnutá." }, { status: 409 });
  if (!/^https?:/.test(px.url)) return NextResponse.json({ ok: false, error: "Test servera podporuje len http/https proxy (socks5 použije len prehliadač)." }, { status: 400 });
  const { fetch: uf, ProxyAgent } = await import("undici");
  const dispatcher = new ProxyAgent(px.url);
  const timed = async (url: string) => {
    const t0 = Date.now();
    try {
      const r = await uf(url, { dispatcher, signal: AbortSignal.timeout(15000), headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36", "Accept-Language": "sk" } });
      const body = await r.text();
      return { status: r.status, ms: Date.now() - t0, body: body.slice(0, 4000) };
    } catch (e) {
      const msg = ((e as Error).cause as Error)?.message || (e as Error).message;
      // „Request was cancelled“ = vypršal 15 s limit – proxy nič nevrátila
      const ms = Date.now() - t0;
      // zrušené hneď (nie po 15 s) = proxy spojenie ukončila / odmietla (napr. vymenená proxy alebo zlé prihlásenie)
      const err = /cancel|abort|timeout/i.test(msg) ? (ms >= 14000 ? `proxy neodpovedala do ${Math.round(ms / 1000)} s` : `proxy spojenie hneď ukončila (${ms} ms) – odmietla požiadavku`) : /407/.test(msg) ? "proxy odmietla prihlásenie (HTTP 407 – nesprávne meno alebo heslo)" : msg;
      return { status: 0, ms, error: err };
    }
  };
  // je port proxy vôbec otvorený? (rozlíši „proxy nebeží / zlá adresa“ od „proxy beží, ale neprepúšťa požiadavky“)
  const tcp = await new Promise<{ open: boolean; ms: number; error?: string }>((resolve) => {
    const t0 = Date.now();
    let host = "", port = 0;
    try {
      const u = new URL(px.url);
      host = u.hostname;
      port = Number(u.port) || (u.protocol === "https:" ? 443 : 80);
    } catch {
      return resolve({ open: false, ms: 0, error: "neplatná adresa proxy" });
    }
    import("node:net").then(({ connect }) => {
      const sock = connect({ host, port });
      const done = (r: { open: boolean; error?: string }) => {
        sock.destroy();
        resolve({ ...r, ms: Date.now() - t0 });
      };
      sock.setTimeout(5000, () => done({ open: false, error: "spojenie s proxy sa nenadviazalo do 5 s" }));
      sock.once("connect", () => done({ open: true }));
      sock.once("error", (e) => done({ open: false, error: (e as NodeJS.ErrnoException).code || e.message }));
    });
  });
  const ip = await timed("https://ipinfo.io/json");
  let exit: { ip?: string; country?: string; org?: string } = {};
  try {
    exit = JSON.parse(ip.body || "{}");
  } catch {
    /* nie JSON */
  }
  const diskv = await timed(sk ? "https://www.vszp.sk/platitelia/platenie-poistneho/zoznam-dlznikov.html" : "https://www.justice.gov.sk/registre/registerDiskvalifikacii/?pageNum=1&size=10");
  const blocked = diskv.status === 403 || /403 Forbidden/i.test(diskv.body || "");
  return NextResponse.json({
    ok: diskv.status === 200 && !blocked,
    proxy: px.server,
    domains: px.domains,
    exitIp: exit.ip,
    exitCountry: exit.country,
    exitOrg: exit.org,
    ipError: ip.error,
    tcp,
    target: sk ? "VšZP – zoznam dlžníkov" : "Register diskvalifikácií",
    diskv: { status: diskv.status, ms: diskv.ms, blocked, error: diskv.error, title: (diskv.body || "").match(/<title>([^<]*)/i)?.[1]?.trim() },
  });
});
