import re, unicodedata
from functools import lru_cache
from rapidfuzz import process

groups = [
    row.split("|")
    for row in """Next.js|Next JS
React|React JS
Node.js|Node JS
JavaScript|Java Script|JS
TypeScript|Type Script|TS
PostgreSQL|Postgres|Postgres SQL
Machine Learning|ML
AWS|Amazon Web Services
Power BI
MS Excel|Microsoft Excel|Excel
Tailwind CSS|Tailwind
REST APIs|REST API|RESTful APIs|RESTful API
Kubernetes|K8s
Vue.js|Vue JS|Vue
Git
SQL
Java
C++
C#
.NET
Docker
Jest
Figma
Talent acquisition|Recruitment
Human resources|HR
Payroll
Lead generation|Prospecting
Sales
Financial reporting
Operations
Digital marketing
Customer support
Project management""".splitlines()
]
sep = r"[ \t._‐‑–-]+"


def norm(s):
    return unicodedata.normalize("NFKC", s).casefold()


def key(s):
    return re.sub(sep, "", norm(s)) if not s.startswith(".") else norm(s)


aliases = {key(a): g[0] for g in groups for a in g}


def canonical(s):
    return aliases.get(key(s), s.strip())


def units(s):
    seen = {}
    for value in re.split("[,\n]", s):
        options = {}
        for raw in re.split(r"(?i)\s+or\s+", value.strip()):
            term = canonical(raw.strip())
            if term:
                options.setdefault(norm(term), term)
        if options:
            seen.setdefault(tuple(sorted(options)), " OR ".join(options.values()))
    return list(seen.values())


def suggest(s):
    return [a for a, _, _ in process.extract(s, list(aliases.values()), score_cutoff=70, limit=3)]


@lru_cache(2048)
def pattern(skill):
    names = next((g for g in groups if g[0] == skill), [skill])
    choices = [
        r"[ \t._‐‑–-]*".join(map(re.escape, re.split(sep, norm(a))))
        if not a.startswith(".")
        else re.escape(norm(a))
        for a in names
    ]
    return re.compile(r"(?<![\w+#])(?:" + "|".join(choices) + r")(?![\w+#])")


def prepare(text):
    folded = "".join(map(norm, text))
    return folded, [i for i, c in enumerate(text) for _ in norm(c)] + [len(text)]


def evidence(text, skill, prepared=None):
    hits = []
    folded, offsets = prepared or prepare(text)
    for name in skill.split(" OR "):
        name = canonical(name)
        if not any(c.isalnum() for c in name):
            continue
        for m in pattern(name).finditer(folded):
            i, j = offsets[m.start()], offsets[m.end()]
            a = text.rfind("\n", 0, i) + 1
            b = text.find("\n", j)
            line = text[a : b if b >= 0 else None]
            before = norm(text[a:i])
            after = norm(line[j - a :])
            if name == "React" and re.match(r"[\s.-]*native\b", after):
                continue
            if m[0] in ["js", "ts", "ml", "hr"]:
                if re.search(r"\b(next|react|node|vue|nuxt|angular|express)[ ._-]*$", before):
                    continue
                if not re.search(
                    r"(?i)\b(skills?|technologies|stack|built|using|developed|implemented|software|recruitment|models?|programming)\b",
                    line,
                ):
                    continue
            if name == "SQL" and re.search(r"\bpostgres[ ._-]*$", before):
                continue
            if name == "CSS" and re.search(r"\btailwind[ ._-]*$", before):
                continue
            clause = re.split(
                r"[;!?]|\.\s|\b(?:but|however|although)\b|,\s*(?=(?:built|used|developed|implemented))",
                before,
            )[-1]
            neg = re.search(
                r"\b(no|not|never|without|lack|lacks|unfamiliar|haven't|didn't)\b", clause
            ) or re.match(r"\s*[:–-]?\s*(none|no experience|not used)\b", after)
            learning = re.search(r"\b(learning|interested in|planning to use|studying)\b", clause)
            applied = re.search(
                r"\b(built|developed|implemented|created|shipped|designed|managed|delivered|deployed|led|integrated|maintained|automated|analy[sz]ed|used|migrated|optimi[sz]ed|tested|refactored|configured|recruited|sourced)\b",
                clause,
            )
            kind = (
                "negative"
                if neg
                else "learning"
                if learning
                else "applied"
                if applied
                else "mention"
            )
            hits.append(
                dict(
                    skill=name,
                    term=text[i:j],
                    start=i,
                    end=j,
                    excerpt=line,
                    context=kind,
                    page=text.count("\f", 0, i) + 1,
                )
            )
    return sorted(hits, key=lambda h: h["context"] != "applied")


def description_skills(text):
    """Return explicit dictionary mentions for human calibration without inferring priority."""
    prepared = prepare(text)
    matches = []
    for group in groups:
        for hit in evidence(text, group[0], prepared):
            if hit["context"] not in ("negative", "learning"):
                matches.append(hit)
    found = {}
    for hit in sorted(matches, key=lambda x: (x["start"], -x["end"])):
        if hit["skill"] in found:
            continue
        if any(h["start"] <= hit["start"] and h["end"] >= hit["end"] for h in found.values()):
            continue
        found[hit["skill"]] = hit
    return [
        dict(
            kind="Review",
            term=h["term"],
            quote=text[
                max(text.rfind("\n", 0, h["start"]) + 1, h["start"] - 100) : h["end"] + 100
            ].split("\n")[0],
        )
        for h in found.values()
    ]


def score(text, role, readable=True):
    required = units(role["required"])
    preferred = [
        s for s in units(role["preferred"]) if s.casefold() not in {v.casefold() for v in required}
    ]
    prepared = prepare(text)
    items = {s: evidence(text, s, prepared) for s in required + preferred}
    assert all(text[h["start"] : h["end"]] == h["term"] for hits in items.values() for h in hits)
    matched = [
        s for s, hits in items.items() if any(h["context"] in ("applied", "mention") for h in hits)
    ]

    def fraction(skills):
        n = len(set(skills) & set(matched))
        d = len(skills)
        return dict(n=n, d=d, pct=int(100 * n / d + 0.5) if d and readable else None)

    warnings = []
    for s, hits in items.items():
        contexts = {h["context"] for h in hits}
        if "negative" in contexts and s in matched:
            warnings.append("Conflicting statements about " + s)
        if len(hits) >= 5:
            warnings.append("Repeated keyword: " + s)
    if re.search(r"(?i)ignore (?:all |the )?(previous|prior)|system prompt", text):
        warnings.append("Possible embedded instructions")
    return dict(
        required=fraction(required),
        preferred=fraction(preferred),
        overall=fraction(list(items)),
        matched=matched,
        missing=[s for s in items if s not in matched],
        items=items,
        warnings=warnings,
        summary=(
            "Documented skills include " + ", ".join(matched)
            if matched
            else "No confirmed skill evidence"
        )
        if readable
        else "Manual review required",
        questions=(
            [
                f"How did you apply {s} in a project, and how did you verify the result?"
                for s in matched[:3]
            ]
            + [
                f"What practical experience, if any, can you demonstrate with {s}?"
                for s in items
                if s not in matched
            ][:3]
        )
        if readable
        else [],
        dictionary=1,
    )


dates = r"\b(?:19|20)\d\d\s*(?:[-–—]|to)\s*(?:(?:[a-z]{3,9}\s+)?(?:19|20)\d\d|present|current)\b"
email = r"[\w.+-]+@[\w.-]+\.[a-z]{2,}"


def ats(t, file=False, flags=()):
    def find(p):
        m = re.search(p, t, re.I | re.M)
        return m[0].strip() if m else ""

    checks = [
        ("Email", find(email)),
        ("Skills", find(r"^\s*(?:technical )?skills?\b")),
        (
            "Experience or projects",
            find(r"^\s*(?:(?:work|professional) )?(?:experience|projects?|employment)\b"),
        ),
        ("Education or training", find(r"^\s*(education|certifications?|training)\b")),
        ("Date range", find(dates)),
    ]
    quick = dict(
        version="Quick text check v1",
        total=sum(20 for _, v in checks if v),
        checks=[dict(name=n, points=20 if v else 0, max=20, evidence=v) for n, v in checks],
    )
    readable = sum(c.isalnum() for c in t) >= 20 and t.count("�") < len(t) * 0.05
    _, skills, work, edu, _ = [v for _, v in checks]
    rows = []

    def row(name, mx, value, tip):
        rows.append(
            dict(
                name=name,
                max=mx,
                points=None if value is None else round(mx * value),
                reason="Untested" if value is None else "Passed" if value == 1 else tip,
            )
        )

    row(
        "Text extraction",
        20,
        (0.5 if flags else 1) if readable else 0,
        "Check missing or corrupted text",
    )
    row(
        "Recognizable headings",
        15,
        min(1, sum(bool(v) for v in [skills, work, edu]) / 2),
        "Use standard section headings",
    )
    row(
        "Contact readability",
        10,
        int(bool(checks[0][1] or find(r"\+?\d[\d ()-]{8,}\d"))),
        "Include a readable contact channel",
    )
    row("Dates", 10, int(bool(checks[-1][1])), "Add date ranges")
    row(
        "Skills structure",
        10,
        (1 if find(r"skills?.*[,|•]") else 0.5) if skills else 0,
        "Separate skills with commas",
    )
    row(
        "Work or project structure",
        10,
        (1 if checks[-1][1] else 0.5) if work else 0,
        "Group projects with dates",
    )
    row(
        "Education or training",
        5,
        int(bool(find(r"(education|certification|training)s?[:\s]+\w"))) if edu else None,
        "Add the training entry",
    )
    row(
        "Layout compatibility",
        10,
        0 if file and flags else None,
        "Check reading order against original",
    )
    row("Formatting consistency", 5, None, "")
    row("Document integrity", 5, 1 if file else None, "")
    mx = sum(r["max"] for r in rows if r["points"] is not None)
    return dict(
        quick=quick,
        readable=readable,
        flags=flags,
        document=dict(
            version="Document readiness v2",
            checks=rows,
            maximum=mx,
            total=round(100 * sum(r["points"] or 0 for r in rows) / mx) if readable else None,
        ),
    )
