import asyncio, json, httpx, pytest
from providers import generate
from fastapi import HTTPException


@pytest.mark.parametrize("provider", ["groq", "gemini", "ollama"])
def test_adapter(provider, monkeypatch):
    monkeypatch.setenv("AI_PRIMARY_PROVIDER", provider)
    monkeypatch.setenv("AI_APPROVED_ORGS", "demo")
    monkeypatch.setenv(provider.upper() + "_MODEL", "test-model")
    monkeypatch.setenv(provider.upper() + "_API_KEY", "test-only")

    def call(content):
        def reply(req):
            assert b"person@example.com" not in req.content
            if content == 429:
                return httpx.Response(429)
            return httpx.Response(
                200,
                json={
                    "choices": [{"message": {"content": content}}],
                    "candidates": [{"content": {"parts": [{"text": content}]}}],
                },
            )

        return asyncio.run(
            generate(
                "demo", "person@example.com AWS preferred", transport=httpx.MockTransport(reply)
            )
        )

    for bad in [
        "{",
        json.dumps({"passages": [dict(term="Java", kind="mandatory", quote="Java required")]}),
        429,
    ]:
        with pytest.raises(HTTPException) as e:
            call(bad)
        assert e.value.status_code == (429 if bad == 429 else 502)
    assert (
        call(json.dumps({"passages": [dict(term="AWS", kind="preferred", quote="AWS preferred")]}))[
            "passages"
        ][0]["term"]
        == "AWS"
    )


@pytest.mark.parametrize("failure", ["timeout", "rate"])
def test_minimized_summary_fallback(monkeypatch, failure):
    monkeypatch.setenv("AI_APPROVED_ORGS", "other, demo")
    monkeypatch.setenv("AI_PRIMARY_PROVIDER", "groq")
    monkeypatch.setenv("AI_FALLBACK_PROVIDER", "gemini")
    for name in ("GROQ", "GEMINI"):
        monkeypatch.setenv(name + "_MODEL", "test")
        monkeypatch.setenv(name + "_API_KEY", "fake")
    calls = []

    def respond(req):
        calls.append(req.url.host)
        payload = req.content.decode()
        assert all(
            word not in payload
            for word in ("Applicant", "PrivateCorp", "5555555555", "person@example.com", "Docker")
        )
        if "groq" in req.url.host:
            if failure == "timeout":
                raise httpx.ReadTimeout("test")
            return httpx.Response(429)
        response = json.dumps(
            {"passages": [{"kind": "skill", "term": "Next.js", "quote": "Next.js"}]}
        )
        return httpx.Response(
            200, json={"candidates": [{"content": {"parts": [{"text": response}]}}]}
        )

    sample = "Applicant\nPrivateCorp person@example.com 5555555555\nSkills: Next JS, SQL\nNo Docker"

    def run(org):
        return asyncio.run(generate(org, sample, "resume", transport=httpx.MockTransport(respond)))

    with pytest.raises(HTTPException):
        run("unapproved")
    assert not calls
    result = run("demo")
    assert len(calls) == 2 and result["metrics"]["provider"] == "gemini"
    assert result["summary"] == "Skills mentioned in the resume: Next.js"


def test_rejection_sanitized(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "synthetic")
    monkeypatch.setenv("GEMINI_MODEL", "fixture")
    monkeypatch.setenv("AI_APPROVED_ORGS", "demo")
    transport = httpx.MockTransport(
        lambda r: httpx.Response(403, json={"message": "private detail"})
    )
    with pytest.raises(HTTPException) as failure:
        asyncio.run(generate("demo", "Skills: React", "resume", transport, check_provider="gemini"))
    assert failure.value.detail == "Provider rejected request (HTTP 403)"


@pytest.mark.parametrize("status", [403, 429, 503, 200, "connect", "diagnostic", "persistent"])
def test_bounded_provider_retry(monkeypatch, status):
    monkeypatch.setenv("AI_PRIMARY_PROVIDER", "gemini")
    monkeypatch.setenv("AI_FALLBACK_PROVIDER", "")
    monkeypatch.setenv("GEMINI_API_KEY", "synthetic")
    monkeypatch.setenv("GEMINI_MODEL", "fixture")
    monkeypatch.setenv("AI_APPROVED_ORGS", "demo")
    monkeypatch.setenv("AI_MAX_RETRIES", "1")
    calls = []

    def respond(request):
        calls.append(request)
        assert b"mandatory" not in request.content
        if status in ("diagnostic", "persistent"):
            return httpx.Response(503)
        if len(calls) == 1:
            if status == "connect":
                raise httpx.ConnectError("test")
            return httpx.Response(status, json={})
        raw = json.dumps({"passages": [dict(kind="skill", term="SQL", quote="SQL")]})
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": raw}]}}]})

    request = generate(
        "demo",
        "Skills: SQL",
        "resume",
        httpx.MockTransport(respond),
        check_provider="gemini" if status == "diagnostic" else None,
    )
    if status in (503, "connect"):
        result = asyncio.run(request)
        assert result["metrics"]["retries"] == 1 and result["summary"].endswith("SQL")
        assert len(calls) == 2
    else:
        with pytest.raises(HTTPException) as error:
            asyncio.run(request)
        assert error.value.status_code == {200: 502, 429: 429}.get(status, 503)
        assert len(calls) == (2 if status == "persistent" else 1)
