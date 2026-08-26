from __future__ import annotations

import json
import urllib.error
import urllib.request
from urllib.parse import urlparse

from .config import OllamaConfig


class OllamaError(RuntimeError):
    pass


class OllamaClient:
    def __init__(self, config: OllamaConfig) -> None:
        self.config = config
        parsed = urlparse(config.base_url)
        local_hosts = {"127.0.0.1", "localhost", "::1"}
        if not config.allow_remote_endpoint and parsed.hostname not in local_hosts:
            raise ValueError(
                "Remote Ollama endpoints are blocked unless allow_remote_endpoint is true."
            )

    def list_models(self) -> list[str]:
        response = self._request("/api/tags", None, method="GET")
        return [
            str(item.get("name"))
            for item in response.get("models", [])
            if isinstance(item, dict) and item.get("name")
        ]

    def select_model(self) -> str:
        installed = self.list_models()
        installed_roots = {model.split(":", 1)[0]: model for model in installed}
        for preferred in self.config.preferred_models:
            if preferred in installed:
                return preferred
            root = preferred.split(":", 1)[0]
            if root in installed_roots:
                return installed_roots[root]
        raise OllamaError(
            "No preferred model installed. Run: ollama pull qwen3:8b"
        )

    def generate(self, prompt: str, system: str = "") -> str:
        if not self.config.enabled:
            raise OllamaError("Ollama enrichment is disabled.")
        model = self.select_model()
        response = self._request(
            "/api/generate",
            {
                "model": model,
                "prompt": prompt,
                "system": system,
                "stream": False,
                "options": {"temperature": 0.1},
            },
            method="POST",
        )
        text = response.get("response")
        if not isinstance(text, str):
            raise OllamaError("Ollama returned an invalid response.")
        return text

    def _request(
        self,
        path: str,
        payload: dict[str, object] | None,
        *,
        method: str,
    ) -> dict[str, object]:
        body = None if payload is None else json.dumps(payload).encode("utf-8")
        request = urllib.request.Request(
            f"{self.config.base_url.rstrip('/')}{path}",
            data=body,
            headers={"Content-Type": "application/json"},
            method=method,
        )
        try:
            with urllib.request.urlopen(
                request, timeout=self.config.request_timeout_seconds
            ) as response:
                result = json.loads(response.read().decode("utf-8"))
                if not isinstance(result, dict):
                    raise OllamaError("Ollama returned a non-object response.")
                return result
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as error:
            raise OllamaError(f"Ollama request failed: {error}") from error
