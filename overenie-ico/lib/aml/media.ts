import { getText } from "../http";
import { parseRss } from "../sources/news";
import { foldName, nameTokens } from "./match";

/**
 * Negatívne správy v médiách pre AML (adverse media): pre klienta a jeho osoby sa hľadá v Google News a Bing News (SK aj EN)
 * meno v úvodzovkách spolu s výrazmi trestnej činnosti; článok sa uzná, len ak jeho titulok alebo perex obsahuje celé meno
 * (všetky slová bez diakritiky), a zaradí sa do kategórií podľa výrazov. Výsledok je podklad na posúdenie – menovci sú možní,
 * zamestnanec označí, či sa správa týka klienta.
 */
export const MEDIA_CATEGORIES: [string, RegExp][] = [
  ["Finančná kriminalita", /\b(podvod|sprenever|pranie|prat\w* spinav|danov\w* unik|karusel|kraten\w* dan|fraud|embezzl|launder|tax evasion|ponzi)/],
  ["Korupcia", /\b(korupc|uplat|uplatk|bribe|brib|corrupt|kickback)/],
  ["Organizovaný zločin", /\b(organizovan\w* zlocin|mafi|zlocineck|skupin\w* .{0,20}zlocin|organi[sz]ed crime|cartel|gang)/],
  ["Terorizmus", /\b(teroris|terror|extrem)/],
  ["Násilná trestná činnosť", /\b(vrazd|unos|nasil|zabil|murder|kidnap|assault|homicide)/],
  ["Sankcie a regulačné porušenia", /\b(sankci|sankcn|pokut|zakaz cinnosti|sanction|fined|penalt|regulator|licen[cs]\w* odobrat)/],
  ["Trestné konanie", /\b(obvin|zadrz|zatkn|stihan|odsuden|vazb|naka|polici|kriminalk|obzalob|charged|arrest|convict|indict|prosecut|detain)/],
];

const SK_TERMS = "(podvod OR korupcia OR úplatok OR pranie OR obvinený OR obvinenie OR zadržaný OR stíhanie OR odsúdený OR NAKA OR sankcie OR pokuta OR mafia OR terorizmus)";
const EN_TERMS = "(fraud OR corruption OR bribery OR \"money laundering\" OR sanctions OR charged OR arrested OR convicted OR terrorism OR \"organized crime\")";

export interface MediaArticle {
  title: string;
  link: string;
  source?: string;
  date?: string;
  snippet?: string;
  categories: string[];
  /** meno, ktorého sa správa týka */
  about: string;
}

export interface MediaResult {
  articles: MediaArticle[];
  counts: Record<string, number>;
  queried: string[];
  failed: number;
  queries: number;
}

const g = (q: string, en = false) => (en ? `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en&gl=US&ceid=US:en` : `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=sk&gl=SK&ceid=SK:sk`);
const b = (q: string) => `https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss&setlang=sk&cc=SK`;

/** Hľadané meno: osoba bez titulov, subjekt bez právnej formy. */
export function mediaName(name: string, kind: "P" | "E"): string {
  if (kind === "P") return name.replace(/\b(Ing|Mgr|Bc|PhDr|JUDr|MUDr|RNDr|PaedDr|doc|prof|PhD|CSc|MBA|DrSc|Dr|ArtD|MSc|LL\.?M)\.?(,|\s|$)/gi, " ").replace(/[,]+/g, " ").replace(/\s+/g, " ").trim();
  return name.replace(/,?\s*(spol\.\s*s\s*r\.\s*o\.|s\.\s*r\.\s*o\.|a\.\s*s\.|k\.\s*s\.|v\.\s*o\.\s*s\.|s\.\s*e\.|družstvo|advokátska kancelária|v likvidácii|v konkurze).*$/i, "").replace(/[,\s]+$/, "").trim();
}

/** Je v texte celé meno (všetky slová bez diakritiky, ako celé slová)? */
export function mentions(text: string, name: string, kind: "P" | "E"): boolean {
  const words = ` ${foldName(text)} `;
  const toks = nameTokens(name, kind);
  return toks.length > 0 && toks.every((t) => words.includes(` ${t} `));
}

export async function amlMedia(subjects: { name: string; kind: "P" | "E" }[], opts: { max?: number; years?: number } = {}): Promise<MediaResult> {
  const list = subjects.slice(0, opts.max ?? 5).map((s) => ({ ...s, q: mediaName(s.name, s.kind) })).filter((s) => s.q.length >= 3);
  const since = Date.now() - (opts.years ?? 10) * 365.25 * 864e5;
  const reqs = list.flatMap((s) => [
    { s, url: g(`"${s.q}" ${SK_TERMS}`) },
    { s, url: b(`"${s.q}" ${SK_TERMS}`) },
    { s, url: g(`"${s.q}" ${EN_TERMS}`, true) },
  ]);
  const res = await Promise.allSettled(reqs.map((r) => getText(r.url, { timeoutMs: 10000 })));
  const seen = new Set<string>();
  const articles: MediaArticle[] = [];
  res.forEach((r, i) => {
    if (r.status !== "fulfilled") return;
    const { s } = reqs[i];
    for (const a of parseRss(r.value, reqs[i].url.includes("bing.com") ? "bing" : "google").slice(0, 40)) {
      const hay = `${a.title} ${a.snippet || ""}`;
      if (!mentions(hay, s.q, s.kind)) continue;
      const t = a.date ? +new Date(a.date) : NaN;
      if (Number.isFinite(t) && t < since) continue;
      const fh = foldName(hay);
      const categories = MEDIA_CATEGORIES.filter(([, re]) => re.test(fh)).map(([c]) => c);
      if (!categories.length) continue;
      const key = foldName(a.title).slice(0, 80);
      if (seen.has(key)) continue;
      seen.add(key);
      articles.push({ title: a.title, link: a.link, source: a.source || a.domain, date: Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : undefined, snippet: a.snippet?.replace(/<[^>]+>/g, "").slice(0, 240), categories, about: s.name });
    }
  });
  articles.sort((x, y) => String(y.date || "").localeCompare(String(x.date || "")));
  const counts: Record<string, number> = {};
  for (const a of articles) for (const c of a.categories) counts[c] = (counts[c] || 0) + 1;
  return { articles: articles.slice(0, 40), counts, queried: list.map((s) => s.name), failed: res.filter((r) => r.status === "rejected").length, queries: reqs.length };
}
