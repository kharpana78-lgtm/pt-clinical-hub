#!/usr/bin/env bash
# Deploy the ai edge function through the Supabase Management API.
# The token is read from the vault file and never printed.
set -euo pipefail
REF=udwynllfaxnynsbdyvla
TOKEN_FILE="${1:?usage: deploy-ai.sh <token-file> [function-dir]}"
DIR="${2:-supabase/functions/ai}"
TOKEN="$(cat "$TOKEN_FILE")"
api() { curl -sS -H "Authorization: Bearer ${TOKEN}" "$@"; }

echo "--- existing functions"
api "https://api.supabase.com/v1/projects/${REF}/functions" | head -c 1200; echo
echo "--- deploying ${DIR}"
META=$(printf '{"name":"ai","slug":"ai","verify_jwt":true,"entrypoint_path":"index.ts"}' )
api -X POST "https://api.supabase.com/v1/projects/${REF}/functions/deploy?slug=ai" \
  -F "metadata=${META};type=application/json" \
  -F "file=@${DIR}/index.ts;type=application/typescript" | head -c 1200; echo
