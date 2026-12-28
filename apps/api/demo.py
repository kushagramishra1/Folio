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
            ext, data = fixture(i, text)
            ingest(
                c,
                o,
                u,
                name,
                name + "." + ext,
                data,
                [vids[i % 6]] + ([vids[1]] if i % 6 == 0 else []),
                "Demo",
            )
    return o
