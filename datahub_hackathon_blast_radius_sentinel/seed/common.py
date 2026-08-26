"""Shared helpers for the Blast Radius Sentinel demo seed scripts."""

import os
from pathlib import Path

from datahub.ingestion.graph.client import DataHubGraph, DatahubClientConfig

PLATFORM = "urn:li:dataPlatform:datahub-sentinel-demo"
ENV = "PROD"


def _load_dotenv() -> None:
    env_path = Path(__file__).resolve().parent.parent / ".env"
    if not env_path.exists():
        return
    for line in env_path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        os.environ.setdefault(key.strip(), value.strip())


def get_graph() -> DataHubGraph:
    _load_dotenv()
    gms_url = os.environ["DATAHUB_GMS_URL"]
    token = os.environ["DATAHUB_GMS_TOKEN"]
    return DataHubGraph(DatahubClientConfig(server=gms_url, token=token))
