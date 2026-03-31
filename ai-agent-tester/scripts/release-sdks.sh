#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

PUBLISH_NODE=true
PUBLISH_PYTHON=true
DRY_RUN=false

for arg in "$@"; do
  case "$arg" in
    --node-only)
      PUBLISH_PYTHON=false
      ;;
    --python-only)
      PUBLISH_NODE=false
      ;;
    --dry-run)
      DRY_RUN=true
      ;;
    *)
      echo "Unknown argument: $arg"
      echo "Usage: $0 [--node-only|--python-only] [--dry-run]"
      exit 1
      ;;
  esac
done

if [[ "$PUBLISH_NODE" == false && "$PUBLISH_PYTHON" == false ]]; then
  echo "Nothing to publish. Use either --node-only or --python-only, not both disable paths."
  exit 1
fi

if [[ -f "${ROOT_DIR}/.env" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "${ROOT_DIR}/.env"
  set +a
fi

if [[ "$PUBLISH_NODE" == true && -z "${NPM_TOKEN:-}" ]]; then
  echo "NPM_TOKEN is required (set in ai-agent-tester/.env or env)."
  exit 1
fi

if [[ "$PUBLISH_PYTHON" == true && -z "${PYPI_TOKEN:-}" ]]; then
  echo "PYPI_TOKEN is required (set in ai-agent-tester/.env or env)."
  exit 1
fi

if [[ "$PUBLISH_NODE" == true ]]; then
  command -v npm >/dev/null 2>&1 || { echo "npm is required"; exit 1; }
fi

if [[ "$PUBLISH_PYTHON" == true ]]; then
  command -v python3 >/dev/null 2>&1 || { echo "python3 is required"; exit 1; }
fi

if [[ "$PUBLISH_NODE" == true ]]; then
  echo "==> Node SDK"
  pushd "${ROOT_DIR}/sdk/node" >/dev/null

  if [[ "$DRY_RUN" == true ]]; then
    NODE_AUTH_TOKEN="$NPM_TOKEN" npm publish --access public --dry-run
  else
    NODE_AUTH_TOKEN="$NPM_TOKEN" npm publish --access public
  fi

  popd >/dev/null
fi

if [[ "$PUBLISH_PYTHON" == true ]]; then
  echo "==> Python SDK"
  pushd "${ROOT_DIR}/sdk/python" >/dev/null

  python3 -m pip install --quiet --disable-pip-version-check --upgrade build twine
  rm -rf build dist ./*.egg-info
  python3 -m build

  if [[ "$DRY_RUN" == true ]]; then
    python3 -m twine check dist/*
    echo "Dry run complete: built and validated Python distributions."
  else
    TWINE_USERNAME="__token__" TWINE_PASSWORD="$PYPI_TOKEN" python3 -m twine upload dist/*
  fi

  popd >/dev/null
fi

echo "SDK release flow completed."
