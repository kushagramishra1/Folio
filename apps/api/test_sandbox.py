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
