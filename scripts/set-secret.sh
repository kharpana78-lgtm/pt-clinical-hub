#!/usr/bin/env bash
# Set one edge-function secret through the Supabase Management API.
# Usage: set-secret.sh <pat-file> <secret-name> <value-file>
set -euo pipefail
REF=udwynllfaxnynsbdyvla
PAT="$(cat "${1:?pat file}")"
NAME="${2:?secret name}"
VALUE="$(cat "${3:?value file}")"
python3 - "$REF" "$PAT" "$NAME" "$VALUE" <<'PY'
import json,sys,urllib.request
ref,pat,name,value=sys.argv[1:5]
req=urllib.request.Request(
  f'https://api.supabase.com/v1/projects/{ref}/secrets',
  data=json.dumps([{'name':name,'value':value}]).encode(),
  headers={'Authorization':f'Bearer {pat}','Content-Type':'application/json'},
  method='POST')
with urllib.request.urlopen(req,timeout=40) as res:
  body=res.read().decode()
  print('STATUS',res.status)
  print(body[:300])
PY
