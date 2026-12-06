"""Repository consistency checks run by CI.

1. Every test file in scripts/ is run by scripts/ci-tests.list.
2. Every local Python module imported by the server is copied into the Docker image.
"""
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
TEST_FILE = re.compile(r'(_test\.py|\.test\.(cjs|mjs)|-test\.(cjs|mjs))$')
IMPORT = re.compile(r'^\s*(?:import|from)\s+([A-Za-z_][A-Za-z0-9_]*)', re.MULTILINE)
# Tests that exist but are intentionally not part of the pipeline yet.
NOT_IN_PIPELINE = {
    'descriptions-creation-uuid-browser-test.cjs',
}


def untested_files():
    listed = (HERE / 'ci-tests.list').read_text(encoding='utf-8')
    missing = sorted(
        path.name for path in HERE.iterdir()
        if path.is_file() and TEST_FILE.search(path.name) and path.name not in listed and path.name not in NOT_IN_PIPELINE
    )
    stale = sorted(name for name in NOT_IN_PIPELINE if name in listed)
    return [f'Test not run by CI: scripts/{name} (add it to scripts/ci-tests.list)' for name in missing] + \
        [f'Remove {name} from NOT_IN_PIPELINE: it is now run by CI' for name in stale]


def modules_missing_from_image():
    """Follow local imports from analytics.py and compare them with the Dockerfile COPY lines."""
    dockerfile = (ROOT / 'Dockerfile').read_text(encoding='utf-8')
    seen, queue = set(), ['analytics']
    while queue:
        name = queue.pop()
        if name in seen:
            continue
        seen.add(name)
        source = HERE / f'{name}.py'
        for module in IMPORT.findall(source.read_text(encoding='utf-8')):
            if (HERE / f'{module}.py').is_file():
                queue.append(module)
    return [f'Module scripts/{name}.py is imported by the server but not copied by the Dockerfile'
            for name in sorted(seen) if f'scripts/{name}.py' not in dockerfile]


def main():
    problems = untested_files() + modules_missing_from_image()
    for problem in problems:
        print(problem)
    return 1 if problems else 0


if __name__ == '__main__':
    sys.exit(main())
