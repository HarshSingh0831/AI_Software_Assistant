import argparse
import json
from pathlib import Path

from aether_knowledge.pipeline import ingest


def main() -> None:
    parser = argparse.ArgumentParser(description="Ingest allowlisted Aether knowledge sources")
    parser.add_argument("--registry", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    arguments = parser.parse_args()
    print(json.dumps(ingest(arguments.registry, arguments.output), indent=2))


if __name__ == "__main__":
    main()
