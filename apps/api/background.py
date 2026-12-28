"""Verbatim background sections and explicit month-level intervals."""

import re, datetime as dt
from pydantic import BaseModel
from collections import defaultdict

months = "jan feb mar apr may jun jul aug sep oct nov dec".split()
date = r"(?:[a-z]{3,9}\s+\d{4}|\d{1,2}/\d{4}|\d{4}-\d\d)"
interval = re.compile(rf"(?P<start>{date})\s*(?:[-–—]|to)\s*(?P<end>{date}|present|current)", re.I)
heading = re.compile(
    r"^(?:professional |work |personal |academic )?(experience|employment|projects?|internships?|education|certifications?|training|skills|summary)\b",
    re.I,
)


class Period(BaseModel):
    start: int
    end: int
    category: str
    line: int
    excerpt: str


class Background(BaseModel):
    assessment: str
    periods: list[Period]
    employment_months: int
    sections: dict[str, list[str]]
    warnings: list[str]


def month(token, assessment):
    if token.lower() in ("present", "current"):
        return assessment.year * 12 + assessment.month - 1
    if "/" in token:
        m, y = token.split("/")
    elif "-" in token:
        y, m = token.split("-")
    else:
        word, y = token.split()
        m = months.index(word[:3].lower()) + 1
    if not 1 <= int(m) <= 12 or not 1900 <= int(y) <= assessment.year:
        raise ValueError
    return int(y) * 12 + int(m) - 1


def timeline(text, assessment=None):
    assessment = assessment or dt.date.today()
    periods = []
    warnings = []
    sections = defaultdict(list)
    employment = set()
    category = "unspecified"
    for i, line in enumerate(text.splitlines(), 1):
        if not line.strip():
            continue
        match = heading.match(line.strip())
        if match:
            category = match[1].lower()
        if category in [
            "employment",
            "experience",
            "education",
            "project",
            "projects",
            "certification",
            "certifications",
            "training",
            "internship",
            "internships",
        ]:
            sections[category].append(line)
        spans = list(interval.finditer(line))
        if not spans and re.search(
            r"\b(?:19|20)\d\d\s*(?:[-–—]|to)\s*(?:\d{4}|present|current)\b", line, re.I
        ):
            warnings.append(f"Line {i}: month precision unavailable")
        for m in spans:
            try:
                start, end = (month(m[k], assessment) for k in ["start", "end"])
                if end < start or end > month("present", assessment):
                    raise ValueError
                kind = "internship" if re.search(r"\bintern(ship)?\b", line, re.I) else category
                periods.append(Period(start=start, end=end, category=kind, line=i, excerpt=line))
                if kind in ["employment", "experience"]:
                    employment.update(range(start, end + 1))
            except ValueError:
                warnings.append(f"Line {i}: check date order or month")
    return Background(
        assessment=assessment.isoformat(),
        periods=periods,
        employment_months=len(employment),
        sections=sections,
        warnings=warnings,
    ).model_dump()
