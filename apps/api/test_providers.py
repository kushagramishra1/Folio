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
