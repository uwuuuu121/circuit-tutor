#!/bin/bash
# Copy the V4 sources into an existing Forge project, preserving the app ID.
set -euo pipefail
bundle="$(cd "$(dirname "$0")" && pwd)"
project="${1:-$HOME/Desktop/circuit-tutor}"
cd "$project"
front=static/hello-world/src/App.js
back=src/index.js
manifest=manifest.yml
for f in "$front" "$back" "$manifest" "$bundle/App.js" "$bundle/index.js"; do
  if [ ! -f "$f" ]; then echo "Missing file: $f. No changes made." >&2; exit 1; fi
done
if ! grep -Eq '^[[:space:]]*handler:[[:space:]]*index\.handler([[:space:]]|$)' "$manifest"; then
  echo 'Unexpected resolver handler. No changes made.' >&2; exit 1
fi
if grep -Eq '^[[:space:]]*-[[:space:]]*storage:app([[:space:]]|$)' "$manifest"; then
  add_scope=no
elif grep -Eq '^permissions[[:space:]]*:' "$manifest"; then
  echo 'Manifest already has permissions. Merge storage:app manually first; no changes made.' >&2; exit 1
else
  add_scope=yes
fi
backup="$HOME/Desktop/circuit-tutor-before-v4-$(date +%Y%m%d-%H%M%S)-$$"
mkdir -p "$backup/static/hello-world/src" "$backup/src"
cp "$front" "$backup/$front"
cp "$back" "$backup/$back"
cp "$manifest" "$backup/$manifest"
cp package.json "$backup/package.json"
if [ -f package-lock.json ]; then cp package-lock.json "$backup/package-lock.json"; fi
cp "$bundle/App.js" "$front"
cp "$bundle/index.js" "$back"
if [ "$add_scope" = yes ]; then printf '\npermissions:\n  scopes:\n    - storage:app\n' >> "$manifest"; fi
printf '\nV4 files copied successfully.\nBackup: %s\nNext: npm install @forge/kvs (in the project root).\n' "$backup"
