#!/usr/bin/env python3
"""
CSV zoznamu právoplatne odsúdených právnických osôb (Generálna prokuratúra SR) -> lib/data/convicted.json.

Použitie:  python3 -I scripts/odsudene.py <subor.csv> <RRRR-MM-DD kedy sme súbor dostali> lib/data/convicted.json

Do JSON idú len údaje, ktoré aplikácia zobrazuje: názov, súd, spisová značka, dátum rozhodnutia a právoplatnosti, paragrafy
Trestného zákona a druhy trestov. Voľný text rozsudku sa neprenáša (môže obsahovať mená osôb).
"""
import csv, io, json, re, sys

KINDS = [
    ("zrusenie", r"zrušeni\w*\s+právnickej\s+osoby"),
    ("zakaz-cinnosti", r"zákaz\w*\s+(?:výkonu\s+)?činnosti|zákaz\w*\s+vykonávať"),
    ("zakaz-vo", r"zákaz\w*\s+účasti\s+vo\s+verejnom\s+obstar"),
    ("zakaz-dotacii", r"zákaz\w*\s+prijímať"),
    ("prepadnutie", r"prepadnuti\w*"),
    ("penazny", r"peňažn\w+\s+trest|\d\s*(?:EUR|€)"),
    ("zverejnenie", r"zverejneni\w*"),
]


COURT_FIX = {"Mestký súd": "Mestský súd", "Okresnžý súd": "Okresný súd", "Košíce": "Košice", "Humené": "Humenné", "Špeciaiizovaný": "Špecializovaný"}


def iso(d):
    m = re.fullmatch(r"\s*(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})", d or "")
    return "%s-%02d-%02d" % (m[3], int(m[2]), int(m[1])) if m else None


def norm_ico(v):
    d = re.sub(r"\D", "", v).lstrip("0")
    if not 1 <= len(d) <= 8:
        raise SystemExit("Neplatné IČO v súbore: %r" % v)
    return d.zfill(8)


def split_items(text, n):
    """Rozdelí stĺpec Odsúdenia na jednotlivé odsúdenia podľa poradových čísel 1., 2., …"""
    text = text.replace('"', "")
    pos = [0]
    for i in range(2, n + 1):
        m = re.compile(r";\s*%d\. (?=\w)" % i).search(text, pos[-1])
        if not m:
            raise SystemExit("Nenašlo sa odsúdenie č. %d: %s" % (i, text[:120]))
        pos.append(m.start())
    return [text[a:b] for a, b in zip(pos, pos[1:] + [len(text)])]


def item(t):
    head = re.split(r"trestný čin:|trest:", t)[0]
    court = re.sub(r"^\W*\d+\.\s*", "", head).split(";")[0].strip()
    for bad, good in COURT_FIX.items():
        court = court.replace(bad, good)
    date = re.search(r"(?:Rozsudok|Trestný rozkaz|Uznesenie)\s+(\d{1,2}\.\s*\d{1,2}\.\s*\d{4})", head)
    ref = re.search(r"spisová značka\s+([^;]+)", head)
    final = re.search(r"právoplatnosť\s+(\d{1,2}\.\s*\d{1,2}\.\s*\d{4})", head)
    crimes = " ".join(re.findall(r"trestný čin:(.*?)(?=trestný čin:|trest:|$)", t, re.S))
    sections = list(dict.fromkeys(re.findall(r"§\s*(\d{3}[a-z]?)\b", crimes)))
    m = re.search(r"trest:(.*)$", t, re.S)
    pen = m[1] if m else ""
    kinds = [k for k, rx in KINDS if re.search(rx, pen, re.I)]
    return {"court": court, "date": iso(date[1]) if date else None, "ref": ref[1].strip() if ref else None,
            "final": iso(final[1]) if final else None, "sections": sections, "penalties": kinds}


def main():
    src, received, out = sys.argv[1:4]
    assert re.fullmatch(r"\d{4}-\d{2}-\d{2}", received), "dátum má byť RRRR-MM-DD"
    rows = list(csv.DictReader(io.StringIO(open(src, encoding="utf-8-sig").read()), delimiter=";"))
    firms = {}
    for r in rows:
        ico = norm_ico(r["IČO"])
        zid = re.search(r"_zid=(\d+)", r["Detail URL"])
        items = [item(x) for x in split_items(r["Odsúdenia"], int(r["Počet záznamov v zozname"]))]
        if ico in firms:
            raise SystemExit("IČO %s je v súbore dvakrát" % ico)
        firms[ico] = {"name": r["Názov právnickej osoby"].strip(), "zid": zid[1] if zid else None, "items": items}
    finals = [i["final"] for f in firms.values() for i in f["items"] if i["final"]]
    if len(firms) < 300:
        raise SystemExit("Podozrivo málo firiem (%d) – súbor je zrejme neúplný" % len(firms))
    data = {"received": received, "lastFinal": max(finals), "count": len(firms), "firms": dict(sorted(firms.items()))}
    with open(out, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    print("%d firiem, %d odsúdení, posledná právoplatnosť %s" % (len(firms), sum(len(f["items"]) for f in firms.values()), data["lastFinal"]))


main()
