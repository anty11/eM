"use client";

import { useEffect, useState } from "react";

interface Status {
  proxy: { active: boolean; origin: "env" | "admin" | null; server?: string; domains: string[]; enabled: boolean; envLocked: boolean };
  proxySk?: { active: boolean; configured: boolean; server?: string; domains: string[]; enabled: boolean };
  ov: { configured: boolean; origin: "env" | "admin" | null; exportUrl: string; user: string; hasPassword: boolean; envLocked: boolean };
  firmapi?: { configured: boolean; origin: "env" | "admin" | null; hint: string; envLocked: boolean };
  updatedAt?: string;
  updatedBy?: string;
}

/**
 * Administrácia → Prístupy k registrom: čo môže správca nastaviť sám, aby sa zvyšné registre overovali automaticky
 * (proxy pre registre blokujúce dátové centrá, prístup k exportu Obchodného vestníka) + prehľad, čo ešte vyžaduje registráciu.
 */
export default function AccessPanel() {
  const [st, setSt] = useState<Status | null>(null);
  const [proxyUrl, setProxyUrl] = useState("");
  const [firmapiKey, setFirmapiKey] = useState("");
  // výsledok testu proxy sa zobrazuje hneď pod tlačidlom (test trvá až 30 s)
  const [testing, setTesting] = useState(false);
  const [testMsg, setTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [testSk, setTestSk] = useState(false);
  const [skUrl, setSkUrl] = useState("");
  const [skDomains, setSkDomains] = useState("vszp.sk");
  const [skEnabled, setSkEnabled] = useState(true);
  const [fa, setFa] = useState<{ usage?: { month: string; used: number; cap: number; enabled: boolean; calls?: number }; quota?: { ok: boolean; data?: unknown; error?: string } } | null>(null);
  const [domains, setDomains] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [ovUrl, setOvUrl] = useState("");
  const [ovUser, setOvUser] = useState("");
  const [ovPass, setOvPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const apply = (s: Status) => {
    setSt(s);
    setDomains(s.proxy.domains.join(", "));
    if (s.proxySk) { setSkDomains(s.proxySk.domains.join(", ")); setSkEnabled(s.proxySk.enabled); }
    setEnabled(s.proxy.enabled);
    setOvUrl(s.ov.exportUrl);
    setOvUser(s.ov.user);
  };
  useEffect(() => {
    fetch("/api/admin/access").then((r) => r.json()).then(apply).catch(() => {});
    fetch("/api/admin/firmapi").then((r) => r.json()).then(setFa).catch(() => {});
  }, []);

  async function save(body: object, okText: string) {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/admin/access", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      apply(j);
      setProxyUrl("");
      setSkUrl("");
      setOvPass("");
      setMsg({ ok: true, text: okText });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }
  async function test(sk = false) {
    setBusy(true);
    setTesting(true);
    setTestSk(sk);
    setTestMsg(null);
    try {
      const r = await fetch(`/api/admin/access/test${sk ? "?sk=1" : ""}`, { method: "POST" });
      const j = await r.json().catch(() => ({ error: `server neodpovedal včas (HTTP ${r.status})` }));
      if (!j.diskv) throw new Error(j.error || `HTTP ${r.status}`);
      const exit = j.exitIp ? `výstupná IP ${j.exitIp}${j.exitCountry ? ` (${j.exitCountry}${j.exitOrg ? `, ${j.exitOrg}` : ""})` : ""}` : `výstupná IP neznáma${j.ipError ? ` – ${j.ipError}` : ""}`;
      const d = j.diskv.error ? `chyba ${j.diskv.error}` : `HTTP ${j.diskv.status} za ${j.diskv.ms} ms${j.diskv.title ? ` („${j.diskv.title}“)` : ""}`;
      const tcpTxt = j.tcp ? (j.tcp.open ? `port proxy je otvorený (${j.tcp.ms} ms)` : `port proxy je nedostupný – ${j.tcp.error}`) : "";
      const hint = j.tcp && !j.tcp.open
        ? " Proxy na tejto adrese nebeží alebo je adresa či port nesprávny – skontrolujte zoznam proxy u poskytovateľa (adresa sa mohla zmeniť) a predplatné."
        : j.tcp?.open && !j.exitIp
          ? " Proxy prijíma spojenie, ale neprepúšťa požiadavky – najčastejšie nesprávne meno a heslo, overovanie cez povolené IP adresy namiesto mena a hesla, alebo vyčerpané predplatné či dátový limit."
          : "";
      setTestMsg({
        ok: j.ok,
        text: j.ok
          ? `Proxy funguje – ${exit}; ${j.target || "Register diskvalifikácií"} odpovedá: ${d}. Pri ďalšom preverení sa overí automaticky.`
          : `Proxy ${j.proxy}: ${tcpTxt ? `${tcpTxt}; ` : ""}${exit}; ${j.target || "Register diskvalifikácií"}: ${d}${j.diskv.blocked ? " – stále blokované, skúste proxy so slovenskou rezidenčnou IP adresou" : ""}.${hint}`,
      });
    } catch (e) {
      setTestMsg({ ok: false, text: `Test zlyhal: ${(e as Error).message}` });
    } finally {
      setBusy(false);
      setTesting(false);
    }
  }

  if (!st) return null;
  return (
    <section className="card">
      <h2>Prístupy k registrom</h2>
      <p className="hint" style={{ marginTop: 0 }}>
        Čo môžete nastaviť tu, aby sa zvyšné registre overovali automaticky (bez manuálneho kroku aj bez AI). Heslá sa ukladajú šifrovane a znova sa nezobrazia;
        hodnoty v premenných prostredia na Verceli majú prednosť.
      </p>

      <table className="mini" style={{ width: "100%", fontSize: 13, borderCollapse: "collapse", margin: "6px 0 14px" }}>
        <thead>
          <tr style={{ textAlign: "left" }}><th>Register</th><th>Prečo nie je automatický</th><th>Čo pomôže</th></tr>
        </thead>
        <tbody>
          <tr><td>Register diskvalifikácií</td><td>justice.gov.sk vracia 403 adresám dátových centier (Vercel aj Edge)</td><td><b>Proxy nižšie</b> – ideálne so slovenskou rezidenčnou IP</td></tr>
          <tr><td>Obchodný vestník</td><td>overuje sa skriptom cez prehliadač (vyhľadanie podľa IČO)</td><td>Rýchlejšie a úplnejšie: <b>export od MS SR</b> nižšie (po registrácii)</td></tr>
          <tr><td>CRE – exekúcie</td><td>spoplatnený register, prístup len po registrácii a s certifikátom</td><td>registrácia na cre.sk (Slovenská komora exekútorov) – potom napojíme</td></tr>
          <tr><td>Dôvera – dlžníci</td><td>podmienky zoznamu zakazujú automatizované overovanie</td><td>len manuálne, alebo písomný súhlas / API od Dôvery</td></tr>
        </tbody>
      </table>

      <h3 style={{ margin: "8px 0 4px" }}>Proxy pre blokované registre</h3>
      <p>
        Stav:{" "}
        {st.proxy.active ? (
          <span className="pill s-ok">Aktívna · {st.proxy.server} · {st.proxy.domains.join(", ")}{st.proxy.origin === "env" ? " · z premenných prostredia" : ""}</span>
        ) : st.proxy.origin ? (
          <span className="pill s-manual">Vypnutá</span>
        ) : (
          <span className="pill s-manual">Nenastavená</span>
        )}
      </p>
      {st.proxy.envLocked ? (
        <p className="hint">Proxy je v premenných prostredia (REGISTRY_PROXY_URL, REGISTRY_PROXY_DOMAINS) – zmeny robte tam.</p>
      ) : (
        <>
          <div className="contact-grid">
            <div className="field">
              <label htmlFor="px-url">Adresa proxy{st.proxy.origin === "admin" ? ` (uložená ${st.proxy.server} – vyplňte len pri zmene)` : ""}</label>
              <input id="px-url" type="password" autoComplete="off" value={proxyUrl} onChange={(e) => setProxyUrl(e.target.value)} placeholder="http://meno:heslo@host:port" />
            </div>
            <div className="field">
              <label htmlFor="px-d">Domény cez proxy (ostatné idú priamo)</label>
              <input id="px-d" value={domains} onChange={(e) => setDomains(e.target.value)} placeholder="justice.gov.sk" />
            </div>
          </div>
          <label className="check-row"><input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /><span>Používať proxy</span></label>
          <div className="toolbar">
            <button className="btn" disabled={busy} onClick={() => save({ proxy: { url: proxyUrl, domains, enabled } }, "Proxy uložená.")}>Uložiť proxy</button>
            <button className="btn ghost" disabled={busy || !st.proxy.active} onClick={() => test(false)}>{testing ? "Testujem… (do 30 s)" : "Otestovať proxy"}</button>
            {st.proxy.origin === "admin" && <button className="btn ghost" disabled={busy} onClick={() => confirm("Zmazať uloženú proxy?") && save({ proxy: { clear: true } }, "Proxy zmazaná.")}>Zmazať</button>}
          </div>
          {testing && <p className="hint">Overujem výstupnú IP adresu proxy a dopyt do Registra diskvalifikácií…</p>}
          {testMsg && !testSk && <div className={testMsg.ok ? "okmsg" : "err"} role="status">{testMsg.text}</div>}
        </>
      )}
      <p className="hint">
        Kde ju získať: poskytovateľ rezidenčných proxy s výberom krajiny Slovensko (platí sa zvyčajne podľa prenesených dát – jedno overenie je zlomok MB),
        alebo malý virtuálny server u slovenského hostingu so službou proxy. „Otestovať proxy“ ukáže výstupnú IP a krajinu a skúsi Register diskvalifikácií –
        ak vráti 403 aj cez proxy, register blokuje aj danú sieť a treba rezidenčnú IP.
      </p>

      <h3 style={{ margin: "16px 0 4px" }}>Slovenská proxy – domáce adresy (VšZP)</h3>
      <p>
        Stav:{" "}
        {st.proxySk?.active ? <span className="pill s-ok">Aktívna · {st.proxySk.server} · {st.proxySk.domains.join(", ")}</span> : st.proxySk?.configured ? <span className="pill s-manual">Vypnutá</span> : <span className="pill s-manual">Nenastavená</span>}
      </p>
      <p className="hint">
        Pre registre, ktoré odmietajú aj bežné proxy z dátových centier (VšZP). Rezidenčná proxy so slovenskými adresami sa platí za prenesené dáta,
        preto ide cez ňu len tento krátky zoznam domén a má prednosť pred hlavnou proxy. Nastavenie u poskytovateľa: krajina Slovensko, rotácia
        „Custom TTL“ 10 minút, prihlásenie menom a heslom.
      </p>
      <div className="contact-grid">
        <div className="field">
          <label htmlFor="sk-url">Adresa proxy{st.proxySk?.configured ? ` (uložená ${st.proxySk.server} – vyplňte len pri zmene)` : ""}</label>
          <input id="sk-url" type="password" autoComplete="off" value={skUrl} onChange={(e) => setSkUrl(e.target.value)} placeholder="http://meno:heslo@host:port" />
        </div>
        <div className="field">
          <label htmlFor="sk-d">Domény cez slovenskú proxy</label>
          <input id="sk-d" value={skDomains} onChange={(e) => setSkDomains(e.target.value)} placeholder="vszp.sk" />
        </div>
      </div>
      <label className="check-row"><input type="checkbox" checked={skEnabled} onChange={(e) => setSkEnabled(e.target.checked)} /><span>Používať slovenskú proxy</span></label>
      <div className="toolbar">
        <button className="btn" disabled={busy} onClick={() => save({ proxySk: { url: skUrl, domains: skDomains, enabled: skEnabled } }, "Slovenská proxy uložená.")}>Uložiť slovenskú proxy</button>
        <button className="btn ghost" disabled={busy || !st.proxySk?.active} onClick={() => test(true)}>{testing && testSk ? "Testujem… (do 30 s)" : "Otestovať (VšZP)"}</button>
        {st.proxySk?.configured && <button className="btn ghost" disabled={busy} onClick={() => confirm("Zmazať slovenskú proxy?") && save({ proxySk: { clear: true } }, "Slovenská proxy zmazaná.")}>Zmazať</button>}
      </div>
      {testMsg && testSk && <div className={testMsg.ok ? "okmsg" : "err"} role="status">{testMsg.text}</div>}

      <h3 style={{ margin: "16px 0 4px" }}>Export Obchodného vestníka (MS SR)</h3>
      <p>
        Stav:{" "}
        {st.ov.configured ? (
          <span className="pill s-ok">Nastavený{st.ov.origin === "env" ? " · z premenných prostredia" : ""} · denný import 04:40</span>
        ) : (
          <span className="pill s-ok">Nepovinné – Obchodný vestník sa overuje cez prehliadač (funguje)</span>
        )}
      </p>
      {!st.ov.configured && (
        <p className="hint">
          Nejde o chybu. Hromadný export Obchodného vestníka poskytuje Ministerstvo spravodlivosti na základe zmluvy – kým ho nemáme, aplikácia
          pri každom preverení vyhľadá subjekt priamo vo vestníku. Export by len zrýchlil overenie; polia nechajte prázdne.
        </p>
      )}
      {st.ov.envLocked ? (
        <p className="hint">Prístup je v premenných prostredia (OV_EXPORT_URL, OV_USER, OV_PASSWORD) – zmeny robte tam.</p>
      ) : (
        <>
          <div className="contact-grid">
            <div className="field">
              <label htmlFor="ov-u">Adresa exportu (s {"{date}"} alebo {"{yyyymmdd}"})</label>
              <input id="ov-u" value={ovUrl} onChange={(e) => setOvUrl(e.target.value)} placeholder="https://…/export/{date}.xml" />
            </div>
            <div className="field">
              <label htmlFor="ov-n">Prihlasovacie meno</label>
              <input id="ov-n" autoComplete="off" value={ovUser} onChange={(e) => setOvUser(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="ov-p">Heslo{st.ov.hasPassword ? " (uložené – vyplňte len pri zmene)" : ""}</label>
              <input id="ov-p" type="password" autoComplete="new-password" value={ovPass} onChange={(e) => setOvPass(e.target.value)} />
            </div>
          </div>
          <div className="toolbar">
            <button className="btn" disabled={busy} onClick={() => save({ ov: { exportUrl: ovUrl, user: ovUser, password: ovPass } }, "Prístup k Obchodnému vestníku uložený – import prebehne v noci, alebo ho spustite v sekcii Obchodný vestník.")}>Uložiť prístup</button>
            {st.ov.origin === "admin" && <button className="btn ghost" disabled={busy} onClick={() => confirm("Zmazať prístup k exportu?") && save({ ov: { clear: true } }, "Prístup zmazaný.")}>Zmazať</button>}
          </div>
        </>
      )}
      <h3 style={{ margin: "16px 0 4px" }}>FirmAPI.sk – dlžníci Dôvery a záloha pri výpadku registrov (licencovaný agregátor)</h3>
      {fa && (
        <p className="hint" style={{ margin: "4px 0 8px" }}>
          Záloha pri výpadku registra (po našej vlastnej zálohe; najviac 1 kredit na preverenie): {fa.usage?.enabled === false ? "vypnutá (FIRMAPI_FALLBACK=0)" : `tento mesiac ${fa.usage?.used ?? 0} z ${fa.usage?.cap ?? "–"} povolených volaní`} · všetky volania FirmAPI tento mesiac (Dôvera + záloha, 1 kredit na preverenie): {fa.usage?.calls ?? 0}
          {" · "}Kredity na účte FirmAPI: {fa.quota?.ok ? flatQuota(fa.quota.data) : `nedostupné (${fa.quota?.error || "–"})`}
        </p>
      )}
      <p>
        Stav:{" "}
        {st.firmapi?.configured ? (
          <span className="pill s-ok">Kľúč nastavený {st.firmapi.hint}{st.firmapi.origin === "env" ? " · z premenných prostredia" : ""} – Dôvera sa overuje automaticky</span>
        ) : (
          <span className="pill s-manual">Bez kľúča – Dôvera ostáva na ručné overenie</span>
        )}
      </p>
      {st.firmapi?.envLocked ? (
        <p className="hint">Kľúč je v premenných prostredia (FIRMAPI_KEY) – zmeny robte tam.</p>
      ) : (
        <>
          <div className="contact-grid">
            <div className="field">
              <label htmlFor="fa-k">Kľúč API{st.firmapi?.configured ? " (uložený – vyplňte len pri zmene)" : ""}</label>
              <input id="fa-k" type="password" autoComplete="off" value={firmapiKey} onChange={(e) => setFirmapiKey(e.target.value)} placeholder="fa_…" />
            </div>
          </div>
          <div className="toolbar">
            <button className="btn" disabled={busy || !firmapiKey.trim()} onClick={() => save({ firmapi: { key: firmapiKey } }, "Kľúč FirmAPI uložený – Dôvera sa od ďalšieho preverenia overuje automaticky.")}>Uložiť kľúč</button>
            {st.firmapi?.origin === "admin" && <button className="btn ghost" disabled={busy} onClick={() => confirm("Zmazať kľúč FirmAPI?") && save({ firmapi: { clear: true } }, "Kľúč zmazaný.")}>Zmazať</button>}
          </div>
          <p className="hint">
            Účet a kľúč: firmapi.sk (bezplatný účet bez karty; stav dlžníka je rozsah „debtor_status“ – overte v cenníku, že je v pláne). Dôvera zoznam aktualizuje
            mesačne okolo 25., FirmAPI ho preberá – v protokole je uvedený poskytovateľ a stav dát. Overenie kľúča: Diagnostika → „FirmAPI – stav dlžníka“.
          </p>
        </>
      )}
      {msg && <div className={msg.ok ? "okmsg" : "err"}>{msg.text}</div>}
    </section>
  );
}

/** Kvóta FirmAPI (polia API nedokumentuje) – číselné a textové hodnoty prvej úrovne ako „kľúč: hodnota“. */
function flatQuota(d: unknown): string {
  if (!d || typeof d !== "object") return String(d ?? "–");
  const parts = Object.entries(d as Record<string, unknown>)
    .filter(([, v]) => ["number", "string", "boolean"].includes(typeof v))
    .slice(0, 6)
    .map(([k, v]) => `${k}: ${String(v)}`);
  return parts.join(", ") || "–";
}
