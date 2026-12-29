from io import BytesIO
import db as d
from main import client, Client, Role, role, ingest
from auth import workspace

sam = """Sam Verma
sam@example.com
Skills: Next JS, React, TypeScript, JavaScript, Tailwind CSS, Git, SQL
Projects: Built a storefront using Next JS and React.
2023 – Present"""
roles = [
    (
        "Frontend Developer",
        "Next.js, React, TypeScript, JavaScript, Tailwind CSS",
        "Git, REST APIs, Jest, Node.js, Figma",
    ),
    ("Backend Developer", "Node.js, SQL, REST APIs, Git", "AWS, Docker"),
    ("Data Analyst", "SQL, Power BI, Excel", "Python"),
    ("Full Stack Developer", "React, Node.js, SQL", "Docker"),
    ("HR Recruiter", "Recruitment, HR", "Payroll"),
    ("Business Development Executive", "Lead generation, Sales", "Excel"),
]


def fixture(i, text):
    if i % 10 == 9:
        from PIL import Image, ImageDraw, ImageFont

        im = Image.new("RGB", (1600, 600), "white")
        out = BytesIO()
        ImageDraw.Draw(im).multiline_text(
            (40, 50), text, fill="black", font=ImageFont.load_default(size=25), spacing=12
        )
        im.save(out, "PNG")
        return "png", out.getvalue()
    if i % 3 == 1:
        from reportlab.pdfgen.canvas import Canvas

        out = BytesIO()
        pdf = Canvas(out)
        for n, line in enumerate(text.splitlines()):
            pdf.drawString(40, 780 - n * 26, line)
        pdf.save()
        return "pdf", out.getvalue()
    if i % 3 == 2:
        from docx import Document

        out = BytesIO()
        doc = Document()
        doc.add_paragraph(text)
        doc.save(out)
        return "docx", out.getvalue()
    return "txt", text.encode()


def seed(u, reset=False):
    with d.engine.begin() as c:
        old = (
            c.execute(
                d.events.select().where(d.events.c.actor == u, d.events.c.action == "Demo created")
            )
            .mappings()
            .first()
        )
        if old:
            if not reset:
                return old["org"]
            o = old["org"]
            from fastapi import HTTPException

            if any(x["source"] != "Demo" for x in d.rows(c, d.docs, o)):
                raise HTTPException(
                    409, "This demo contains additional uploads. Reset is disabled to protect them."
                )
            if len(d.rows(c, d.members, o)) != 1:
                raise HTTPException(409, "Cannot reset a shared workspace.")
            for t in reversed(d.meta.sorted_tables):
                if "org" in t.c:
                    c.execute(t.delete().where(t.c.org == o))
            c.execute(d.organizations.delete().where(d.organizations.c.id == o))
        o = workspace(c, "Folio Demo · Synthetic", u)
        d.audit(c, o, u, "Demo created", o)
    s = o, u
    clients = [
        client(Client(name=n), "", s) for n in ["Lumina Labs", "Orbit Retail", "Cedar Partners"]
    ]
    for i, (title, required, preferred) in enumerate(roles):
        role(
            Role(
                client=clients[i // 2],
                title=title,
                required=required,
                preferred=preferred,
                approved=True,
                details={
                    "Location": ["Bengaluru", "Mumbai", "Delhi"][i // 2],
                    "Work mode": "Hybrid",
                },
            ),
            "",
            s,
        )
    with d.engine.begin() as c:
        vids = [v["id"] for v in d.rows(c, d.versions, o)]
        for i in range(30):
            name = (
                ["Mira", "Arun", "Rhea", "Nia", "Dev", "Adi"][i % 6]
                + " "
                + ["Rao", "Singh", "Kapoor", "Sen", "Roy"][i // 6]
            )
            skills = roles[i % 6][1].split(", ")[: 1 + i % 4]
            text = f"{name}\nperson{i}@example.com\nSkills: {', '.join(skills)}\nProjects: Used {skills[0]} for a retail team."
            if i % 3:
                text += "\n2022 – Present\nEducation: BSc"
            if i % 4 == 0:
                text += "\nNo experience with AWS."
            if i % 7 == 0:
                text += "\nSkills: Git Git Git Git Git"
            if i % 6 == 0:
                text = text.replace("Next.js", "Next JS")
            ext, data = fixture(i, text)
            receipt = ingest(
                c,
                o,
                u,
                name,
                name + "." + ext,
                data,
                [vids[i % 6]] + ([vids[1]] if i % 6 == 0 else []),
                "Demo",
            )
            if i == 0:
                ingest(c, o, u, name, name + "." + ext, data, [], "Demo")
            if i in (0, 1, 2, 3):
                aid, vid = d.one(c, d.jobs, o, receipt["batch"])["targets"][0]
                d.audit(
                    c,
                    o,
                    u,
                    "Demo fixture",
                    aid,
                    version=vid,
                    status="Shortlisted" if i < 2 else "On hold",
                )
    return o


def example_decision(c, o, actor, app, version, result, report):
    """Replay only predefined fictional decisions, never infer them from scores."""
    fixtures = d.rows(
        c, d.events, o, d.events.c.action == "Demo fixture", d.events.c.subject == app["id"]
    )
    if not fixtures or fixtures[0]["details"]["version"] != version["id"]:
        return
    status = fixtures[0]["details"]["status"]
    if not c.execute(
        d.apps.update()
        .where(d.apps.c.org == o, d.apps.c.id == app["id"], d.apps.c.revision == 0)
        .values(status=status, revision=1)
    ).rowcount:
        return
    criteria = version["criteria"]
    d.audit(
        c,
        o,
        actor,
        "Decision",
        app["id"],
        previous="New",
        status=status,
        reason="Synthetic example decision",
        notes="",
        role=criteria["title"],
        client=criteria["client"],
        version=version["number"],
        result=result,
        snapshot=report,
    )
