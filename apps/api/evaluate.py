"""Small synthetic holdout separate from the walkthrough."""

import time, json
from scoring import evidence, ats
from documents import parse
from demo import fixture

cases = [
    ("Skills: Microsoft Excel", "MS Excel", 1),
    ("Deployed Postgres SQL", "PostgreSQL", 1),
    ("Integrated K8s", "Kubernetes", 1),
    ("Built reports in Power-BI", "Power BI", 1),
    ("Used amazon web services", "AWS", 1),
    ("Shipped NodeJS", "Node.js", 1),
    ("Implemented RESTful API", "REST APIs", 1),
    ("Developed in C++", "C++", 1),
    ("Skills: C#", "C#", 1),
    ("Built .NET services", ".NET", 1),
    ("Used java script", "JavaScript", 1),
    ("Skills: TS", "TypeScript", 1),
    ("Recruitment for retail", "Talent acquisition", 1),
    ("Sales and lead generation", "Sales", 1),
    ("Migrated ReactJS", "React", 1),
    ("Planning to use SQL", "SQL", 0),
    ("Learning docker", "Docker", 0),
    ("Skills: React Native", "React", 0),
    ("Next JS", "JavaScript", 0),
    ("ML", "Machine Learning", 0),
    ("No experience with Tailwind", "Tailwind CSS", 0),
    ("NoSQL", "SQL", 0),
    ("JavaScript", "Java", 0),
    ("GitHub", "Git", 0),
]


def evaluate():
    tp = fp = fn = positive = valid = hits = 0
    t = time.perf_counter()
    for text, skill, expected in cases:
        found = evidence(text, skill)
        match = any(x["context"] in ["applied", "mention"] for x in found)
        tp += match and expected
        fp += match and not expected
        fn += not match and expected
        positive += expected
        for x in found:
            valid += text[x["start"] : x["end"]] == x["term"]
            hits += 1
    elapsed = time.perf_counter() - t
    text = "Jordan Lee\njordan@example.com\nSkills: MS Excel, SQL\nProjects: Built a dashboard\n2021 - 2024"
    parsing = {}
    for i in (0, 1, 2, 9):
        ext, data = fixture(i, text)
        result = parse("test." + ext, data)
        parsing[ext] = result["ats"]["readable"]
    return dict(
        cases=len(cases),
        dictionary=1,
        model=None,
        precision=tp / (tp + fp),
        recall=tp / positive,
        f1=2 * tp / (2 * tp + fp + fn),
        fp=fp,
        fn=fn,
        alias_accuracy=tp / positive,
        citations=valid / hits,
        ats_repeatable=ats(text) == ats(text),
        elapsed_seconds=elapsed,
        cases_per_second=len(cases) / elapsed,
        parsing=parsing,
    )


if __name__ == "__main__":
    print(json.dumps(evaluate(), indent=2))
