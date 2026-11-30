#!/usr/bin/env python3
"""Fetch Psalm 1 from API.Bible and write it into passage.json.

Usage: API_BIBLE_KEY=<key> python3 tools/build_passage.py

For each translation it stores the verse lines, the publisher's copyright line and the
FUMS token from that request, and attaches the study questions from tools/questions.json.
It stops without writing anything if a study answer no longer matches the text.
API.Bible's terms require stored text to be refreshed at least every 30 days;
.github/workflows/refresh-passage.yml runs this script on a schedule.
Standard library only.
"""
import json, os, re, sys, urllib.request, urllib.parse
from datetime import date

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = "https://rest.api.bible/v1"
PASSAGE = "PSA.1.1-PSA.1.6"
STANZAS = [[1, 2], [3, 4], [5, 6]]          # verse grouping the app shows
DEFAULT = "NLT"
TRANSLATIONS = [                              # (code, name, Bible ID on API.Bible)
    ("NLT", "New Living Translation", "d6e14a625393b4da-01"),
    ("KJV", "King James Version", "de4e12af7f28f599-01"),
    ("AMP", "Amplified Bible", "a81b73293d3080c9-01"),
]

def get(path, **params):
    key = os.environ.get("API_BIBLE_KEY")
    if not key:
        sys.exit("API_BIBLE_KEY is not set")
    url = API + path + "?" + urllib.parse.urlencode({k.replace("_", "-"): v for k, v in params.items()})
    req = urllib.request.Request(url, headers={"api-key": key, "User-Agent": "walking-the-word"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)

CROSSREF = re.compile(r"\s*\[(?:[1-3]\s*)?[A-Z][a-z]+\.?\s+\d[^\]]*\]")   # e.g. [Rom 13:8-10; Gal 3:1-29], not [fortunate, prosperous]

def clean(t):
    t = CROSSREF.sub("", t).replace("¶", "")
    return re.sub(r"\s+", " ", t).strip()

def split_prose(t):
    """KJV comes as one line per verse: break after commas, semicolons and colons."""
    parts = re.split(r"(?<=[,;:])\s+", t)
    return [p for p in (x.strip() for x in parts) if p]

def verses_from(content, code):
    out, cur = {}, None
    for raw in content.split("\n"):
        m = re.match(r"\s*\[(\d+)\]\s*(.*)", raw)
        if m:
            cur = int(m.group(1)); out[cur] = []; raw = m.group(2)
        line = clean(raw)
        if cur and line:
            out[cur].append(line)
    if code == "KJV":
        out = {v: split_prose(" ".join(ls)) for v, ls in out.items()}
    return out

def heading_from(content):
    """Section title before verse 1, skipping book divisions ("Book One", "Psalm 1")."""
    first = content.split("[1]")[0]
    for raw in first.split("\n"):
        line = clean(raw).rstrip(".")
        if line and not re.match(r"(?i)^(book \w+|psalms?\s+1\b)", line):
            return line
    return ""

def bump_cache():
    """The service worker serves the app shell from its cache first, so a new passage.json only reaches
    installed copies when the cache name changes: derive it from the shell files' contents."""
    import hashlib
    h = hashlib.sha1(b"".join(open(os.path.join(ROOT, f), "rb").read() for f in ("index.html", "app.js", "app.css", "passage.json", "data.json"))).hexdigest()[:12]
    p = os.path.join(ROOT, "sw.js"); s = open(p).read()
    open(p, "w").write(re.sub(r"const V='wtw-[0-9a-f]+'", f"const V='wtw-{h}'", s, count=1))

def main():
    Q = json.load(open(os.path.join(ROOT, "tools", "questions.json")))
    P = json.load(open(os.path.join(ROOT, "passage.json")))
    tr, problems = {}, []
    for code, name, bid in TRANSLATIONS:
        common = dict(include_notes="false", include_chapter_numbers="false", include_verse_numbers="true", include_verse_spans="false")
        body = get(f"/bibles/{bid}/passages/{PASSAGE}", content_type="text", include_titles="false", **common)
        titled = get(f"/bibles/{bid}/passages/{PASSAGE}", content_type="text", include_titles="true", **common)
        d = body["data"]
        vs = verses_from(d["content"], code)
        if sorted(vs) != [1, 2, 3, 4, 5, 6] or not all(vs.values()):
            problems.append(f"{code}: expected verses 1-6, got {sorted(vs)}"); continue
        text = {v: " ".join(ls).lower() for v, ls in vs.items()}
        for q in Q[code]:
            if q["check"].lower() not in text[q["verse"]]:
                problems.append(f"{code} verse {q['verse']}: '{q['check']}' not in the text ({q['q']})")
        med = [i for i, l in enumerate(vs[2]) if "day and night" in l.lower()]
        tr[code] = {
            "code": code, "name": name, "bible_id": bid,
            "reference": f"Psalm 1 ({code})",
            "heading": heading_from(titled["data"]["content"]),
            "stanzas": [[[v, vs[v]] for v in grp] for grp in STANZAS],
            "copyright": [d["copyright"].strip()],
            "fums": (body.get("meta") or {}).get("fumsToken", ""),
            "phrase_line": med[0] if med else 0,
            "questions": [{k: q[k] for k in ("q", "verse", "options", "answer")} for q in Q[code]],
        }
    if problems:
        sys.exit("Not written:\n  " + "\n  ".join(problems))
    P.pop("passage", None)
    P["study"].pop("questions", None)
    P["translations"] = tr
    P["default_translation"] = DEFAULT
    P["fetched"] = date.today().isoformat()
    P["_note"] = ("All wording the app shows. Psalm 1 comes from API.Bible (KJV, NLT and AMP) via tools/build_passage.py, "
                  "which also stores each publisher's copyright line and the FUMS token, and attaches that translation's study "
                  "questions from tools/questions.json. Do not edit 'translations' by hand: re-run the script. API.Bible requires "
                  "stored text to be refreshed at least every 30 days; the refresh-passage workflow does this. Habits run in this order; "
                  "completing all of them reveals the day's garden item. Picture days refer to approved register rows. little_walk: "
                  "the stations in the short walk for little ones. Study questions are a bank, two per verse: each day shows the two "
                  "for the verse in focus and one for the next verse. audio.src: put an MP3 of Psalm 1 at that path to replace the "
                  "device voice; audio.cues: optional start time in seconds for each line, in order.")
    with open(os.path.join(ROOT, "passage.json"), "w", encoding="utf-8") as f:
        json.dump(P, f, ensure_ascii=False, indent=1); f.write("\n")
    bump_cache()
    print("passage.json written:", ", ".join(f"{c} ({len(sum([v[1] for g in t['stanzas'] for v in g], []))} lines)" for c, t in tr.items()))

if __name__ == "__main__":
    main()
