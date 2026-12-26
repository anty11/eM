import { Redis } from "@upstash/redis";

/**
 * Minimálne úložisko kľúč–hodnota. V produkcii Upstash Redis (Vercel → Storage → Upstash),
 * lokálne a v testoch pamäťová náhrada.
 */
export interface KV {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, ttlSec?: number): Promise<void>;
  del(key: string): Promise<void>;
  sadd(key: string, member: string): Promise<void>;
  srem(key: string, member: string): Promise<void>;
  smembers(key: string): Promise<string[]>;
  lpush(key: string, value: unknown, maxLen: number): Promise<void>;
  lrange<T>(key: string, start: number, stop: number): Promise<T[]>;
  /** Nahradí celý zoznam (poradie ako v poli – prvý prvok = index 0). Prázdne pole kľúč zmaže. */
  replaceList(key: string, values: unknown[]): Promise<void>;
  incr(key: string, ttlSec: number): Promise<number>;
  hset(key: string, values: Record<string, string>): Promise<void>;
  hget(key: string, field: string): Promise<string | null>;
  hgetall(key: string): Promise<Record<string, string>>;
  hdel(key: string, field: string): Promise<void>;
  /** Premenuje kľúč (atomické prepnutie nového indexu na ostrý). */
  rename(key: string, newKey: string): Promise<void>;
  /** Pridá reťazce do množiny zoradenej podľa abecedy (skóre 0) – vyhľadávanie podľa začiatku (`zrangeByLex`). */
  zaddLex(key: string, members: string[]): Promise<void>;
  /** Prvky s predponou `prefix` (ZRANGE BYLEX [prefix [prefix~), najviac `count`. */
  zrangeByLex(key: string, prefix: string, count: number): Promise<string[]>;
}

class RedisKV implements KV {
  constructor(private r: Redis) {}
  async get<T>(key: string) {
    return (await this.r.get<T>(key)) ?? null;
  }
  async set(key: string, value: unknown, ttlSec?: number) {
    if (ttlSec) await this.r.set(key, value, { ex: ttlSec });
    else await this.r.set(key, value);
  }
  async del(key: string) {
    await this.r.del(key);
  }
  async sadd(key: string, m: string) {
    await this.r.sadd(key, m);
  }
  async srem(key: string, m: string) {
    await this.r.srem(key, m);
  }
  async smembers(key: string) {
    return (await this.r.smembers(key)) as string[];
  }
  async lpush(key: string, value: unknown, maxLen: number) {
    const p = this.r.pipeline();
    p.lpush(key, value);
    p.ltrim(key, 0, maxLen - 1);
    await p.exec();
  }
  async lrange<T>(key: string, start: number, stop: number) {
    return (await this.r.lrange<T>(key, start, stop)) as T[];
  }
  async replaceList(key: string, values: unknown[]) {
    const tmp = `${key}:tmp`;
    await this.r.del(tmp);
    for (let i = 0; i < values.length; i += 500) await this.r.rpush(tmp, ...(values.slice(i, i + 500) as string[]));
    if (values.length) await this.r.rename(tmp, key);
    else await this.r.del(key);
  }
  async incr(key: string, ttlSec: number) {
    const n = await this.r.incr(key);
    if (n === 1) await this.r.expire(key, ttlSec);
    return n;
  }
  async hset(key: string, values: Record<string, string>) {
    await this.r.hset(key, values);
  }
  async hget(key: string, field: string) {
    const v = await this.r.hget<string>(key, field);
    return v === null || v === undefined ? null : String(v);
  }
  async hgetall(key: string) {
    const v = (await this.r.hgetall<Record<string, unknown>>(key)) || {};
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typeof x === "string" ? x : JSON.stringify(x)]));
  }
  async hdel(key: string, field: string) {
    await this.r.hdel(key, field);
  }
  async rename(key: string, newKey: string) {
    await this.r.rename(key, newKey);
  }
  async zaddLex(key: string, members: string[]) {
    if (!members.length) return;
    const [first, ...rest] = members.map((member) => ({ score: 0, member }));
    await this.r.zadd(key, first, ...rest);
  }
  async zrangeByLex(key: string, prefix: string, count: number) {
    return (await this.r.zrange<string[]>(key, `[${prefix}`, `[${prefix}~`, { byLex: true, offset: 0, count })).map(String);
  }
}

class MemoryKV implements KV {
  private m = new Map<string, { v: any; exp?: number }>();
  private live(key: string) {
    const e = this.m.get(key);
    if (e && e.exp && e.exp < Date.now()) {
      this.m.delete(key);
      return undefined;
    }
    return e;
  }
  async get<T>(key: string) {
    const e = this.live(key);
    return e ? (structuredClone(e.v) as T) : null;
  }
  async set(key: string, value: unknown, ttlSec?: number) {
    this.m.set(key, { v: structuredClone(value), exp: ttlSec ? Date.now() + ttlSec * 1000 : undefined });
  }
  async del(key: string) {
    this.m.delete(key);
  }
  async sadd(key: string, m: string) {
    const s = new Set<string>(this.live(key)?.v || []);
    s.add(m);
    this.m.set(key, { v: [...s] });
  }
  async srem(key: string, m: string) {
    const s = new Set<string>(this.live(key)?.v || []);
    s.delete(m);
    this.m.set(key, { v: [...s] });
  }
  async smembers(key: string) {
    return [...(this.live(key)?.v || [])];
  }
  async lpush(key: string, value: unknown, maxLen: number) {
    const arr = [structuredClone(value), ...(this.live(key)?.v || [])].slice(0, maxLen);
    this.m.set(key, { v: arr });
  }
  async replaceList(key: string, values: unknown[]) {
    if (values.length) this.m.set(key, { v: structuredClone(values) });
    else this.m.delete(key);
  }
  async lrange<T>(key: string, start: number, stop: number) {
    const arr = this.live(key)?.v || [];
    return structuredClone(arr.slice(start, stop < 0 ? undefined : stop + 1)) as T[];
  }
  async incr(key: string, ttlSec: number) {
    const e = this.live(key);
    const n = (e?.v || 0) + 1;
    this.m.set(key, { v: n, exp: e?.exp ?? Date.now() + ttlSec * 1000 });
    return n;
  }
  async hset(key: string, values: Record<string, string>) {
    const cur = { ...(this.live(key)?.v || {}) };
    Object.assign(cur, values);
    this.m.set(key, { v: cur });
  }
  async hget(key: string, field: string) {
    const v = this.live(key)?.v?.[field];
    return v === undefined ? null : String(v);
  }
  async hgetall(key: string) {
    return { ...(this.live(key)?.v || {}) } as Record<string, string>;
  }
  async hdel(key: string, field: string) {
    const cur = { ...(this.live(key)?.v || {}) };
    delete cur[field];
    this.m.set(key, { v: cur });
  }
  async rename(key: string, newKey: string) {
    const e = this.live(key);
    if (!e) throw new Error("no such key");
    this.m.set(newKey, e);
    this.m.delete(key);
  }
  async zaddLex(key: string, members: string[]) {
    const cur = new Set<string>(this.live(key)?.v || []);
    for (const m of members) cur.add(m);
    this.m.set(key, { v: [...cur].sort() });
  }
  async zrangeByLex(key: string, prefix: string, count: number) {
    return ((this.live(key)?.v || []) as string[]).filter((m) => m >= prefix && m <= `${prefix}~`).slice(0, count);
  }
}

const g = globalThis as unknown as { __kv?: KV };

/**
 * Nájde pripojenie na Upstash. Vercel pomenúva premenné podľa zvolenej predpony
 * (KV_REST_API_URL, UPSTASH_REDIS_REST_URL, STORAGE_REST_API_URL…), preto berieme ľubovoľnú dvojicu
 * *_REST_API_URL + *_REST_API_TOKEN, prípadne odvodíme REST prístup z REDIS_URL (rediss://default:TOKEN@host:6379).
 */
export function redisEnv(): { url: string; token: string; from: string } | null {
  const env = process.env;
  const pairs: [string, string][] = [
    ["KV_REST_API_URL", "KV_REST_API_TOKEN"],
    ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"],
  ];
  for (const k of Object.keys(env)) {
    const m = k.match(/^(.*)_REST_API_URL$/) || k.match(/^(.*)_REDIS_REST_URL$/);
    if (m) pairs.push([k, k.replace(/_URL$/, "_TOKEN")]);
  }
  for (const [u, t] of pairs) if (env[u] && env[t]) return { url: env[u]!, token: env[t]!, from: u };
  for (const k of ["REDIS_URL", "KV_URL", ...Object.keys(env).filter((x) => /(^|_)(REDIS|KV)_URL$/.test(x))]) {
    const v = env[k];
    const m = v?.match(/^rediss?:\/\/[^:]*:([^@]+)@([^:/]+)(?::\d+)?/);
    if (m && /upstash\.io$/.test(m[2])) return { url: `https://${m[2]}`, token: decodeURIComponent(m[1]), from: k };
  }
  return null;
}

export function kv(): KV {
  if (g.__kv) return g.__kv;
  const r = redisEnv();
  if (r) {
    g.__kv = new RedisKV(new Redis({ url: r.url, token: r.token }));
  } else {
    if (process.env.NODE_ENV === "production" && !process.env.ALLOW_MEMORY_STORE) {
      const seen = Object.keys(process.env).filter((k) => /KV|REDIS|UPSTASH|STORAGE/i.test(k));
      throw new Error(
        `Chýba databáza: pripojte Upstash Redis (KV_REST_API_URL, KV_REST_API_TOKEN).${seen.length ? ` Nájdené premenné: ${seen.join(", ")}.` : " Žiadne premenné databázy nie sú v tomto nasadení – pripojte Storage k projektu pre prostredie Production a urobte Redeploy."}`,
      );
    }
    g.__kv = new MemoryKV();
  }
  return g.__kv;
}

/** Len pre testy. */
export function useMemoryKV() {
  g.__kv = new MemoryKV();
}
