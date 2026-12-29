import pytest
from sandbox import scan, Quarantined, extract
from demo import fixture, sam


def test_gate(monkeypatch):
    monkeypatch.delenv("CLAMSCAN_PATH", raising=False)
    monkeypatch.setenv("ENVIRONMENT", "hosted")
    with pytest.raises(Quarantined):
        scan(b"test")
    monkeypatch.setenv("ENVIRONMENT", "local")
    assert extract("sample.pdf", fixture(1, sam)[1])["ats"]["quick"]["total"] == 80


def test_hosted_restricted_extraction(monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("ALLOW_UNSCANNED_EXTRACTION", "true")
    monkeypatch.delenv("CLAMSCAN_PATH", raising=False)
    for index in (1, 2):
        extension, data = fixture(index, sam)
        result = extract("sample." + extension, data)
        assert "React" in result["text"]
        assert result["scan"] == "Unscanned - original restricted"
    monkeypatch.setenv("CLAMSCAN_PATH", "invalid")
    with pytest.raises(Quarantined):
        scan(b"sample")


def test_hosted_plain_text(monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.delenv("CLAMSCAN_PATH", raising=False)
    result = extract("pasted.txt", sam.encode())
    assert "React" in result["text"]
    assert result["scan"] == "Text only - original restricted"
    with pytest.raises(ValueError):
        extract("invalid.txt", b"a\x00b")
    with pytest.raises(Quarantined):
        extract("file.pdf", b"%PDF-")
