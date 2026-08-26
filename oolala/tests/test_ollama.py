import pytest

from ado_voice_copilot.config import OllamaConfig
from ado_voice_copilot.ollama import OllamaClient


def test_ollama_blocks_remote_endpoint_by_default():
    with pytest.raises(ValueError, match="Remote Ollama"):
        OllamaClient(OllamaConfig(base_url="https://models.example.test"))


def test_ollama_allows_loopback_endpoint():
    client = OllamaClient(OllamaConfig())

    assert client.config.base_url == "http://127.0.0.1:11434"
