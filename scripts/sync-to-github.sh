#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

MSG="${1:-Update My Smart Store ($(date '+%Y-%m-%d %H:%M'))}"

echo "1/4 Checking TypeScript..."
npm run typecheck

echo "2/4 Building frontend..."
npm run build

echo "3/4 Staging & committing changes..."
git add -A
if git diff --cached --quiet; then
  echo "No changes to commit. Already up to date."
  exit 0
fi

git status --short
git commit -m "$MSG"

echo "4/4 Pushing to origin main..."
git push origin main
echo "Synced successfully to GitHub!"
