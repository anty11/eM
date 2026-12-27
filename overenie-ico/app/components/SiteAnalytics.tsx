"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";

/** Návštevnosť webu bez cookies (Vercel Web Analytics). Klientska sekcia, overovanie protokolov a dotazníky sa nemerajú; adresy bez parametrov. */
const PRIVATE = /^\/(app|admin|account|login|overit|protokol|dotaznik|vyhlasenie|api)(\/|$)/;

export default function SiteAnalytics() {
  return (
    <Analytics
      beforeSend={(e: BeforeSendEvent) => {
        const u = new URL(e.url);
        if (PRIVATE.test(u.pathname)) return null;
        const keep = new URLSearchParams();
        for (const k of ["utm_source", "utm_medium", "utm_campaign"]) { const v = u.searchParams.get(k); if (v) keep.set(k, v); }
        u.search = keep.toString();
        return { ...e, url: u.toString() };
      }}
    />
  );
}
