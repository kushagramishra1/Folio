import csv, io
from fastapi import HTTPException
from pydantic import BaseModel, Field


class Mapping(BaseModel):
    csv_text: str = Field(max_length=1000000)
    name: str = Field(min_length=1, max_length=100)
    resume: str = Field(min_length=1, max_length=100)
    versions: list[str] = Field(min_length=1, max_length=20)
    confirm: bool = False


def preview(body):
    try:
        reader = csv.DictReader(io.StringIO(body.csv_text.lstrip("\ufeff")), strict=True)
        if body.name == body.resume or not {body.name, body.resume}.issubset(
            reader.fieldnames or []
        ):
            raise HTTPException(422, "Choose two distinct existing column names")
        records = []
        for i, row in enumerate(reader, 2):
            if i > 101:
                raise HTTPException(422, "Limit 100 CSV records")
            name = (row.get(body.name) or "").strip()
            resume = (row.get(body.resume) or "").strip()
            issue = (
                "Invalid name or missing resume"
                if not name
                or len(name) > 150
                or not resume
                or "\0" in resume
                or len(resume) > 100000
                else ""
            )
            records.append(dict(row=i, name=name, error=issue, resume=resume))
        return records
    except csv.Error:
        raise HTTPException(422, "Invalid CSV quoting or width")
