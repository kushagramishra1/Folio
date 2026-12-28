import csv, io, re, textwrap
from fastapi import Response, HTTPException


def export(rows, fmt, title):
    clean = [
        [("'" if re.match(r"^[\s\x00-\x1f]*[=+@-]", str(v)) else "") + str(v) for v in row]
        for row in rows
    ]
    data = io.BytesIO()
    if fmt == "csv":
        s = io.StringIO()
        csv.writer(s).writerows(clean)
        data.write(s.getvalue().encode("utf-8-sig"))
        mime = "text/csv"
    elif fmt == "xlsx":
        import openpyxl

        book = openpyxl.Workbook()
        for row in clean:
            book.active.append(row)
        book.save(data)
        mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    elif fmt == "pdf":
        from reportlab.pdfgen.canvas import Canvas

        pdf = Canvas(data)
        y = 790
        pdf.setTitle(title)
        for row in [[title], *clean]:
            for line in textwrap.wrap(" | ".join(row), 86):
                if y < 55:
                    pdf.showPage()
                    y = 790
                pdf.setFont("Helvetica", 10)
                pdf.drawString(42, y, line)
                y -= 15
            y -= 9
        pdf.save()
        mime = "application/pdf"
    else:
        raise HTTPException(422, "Choose csv, xlsx or pdf")
    return Response(
        data.getvalue(),
        media_type=mime,
        headers={"Content-Disposition": f'attachment; filename="folio.{fmt}"'},
    )
