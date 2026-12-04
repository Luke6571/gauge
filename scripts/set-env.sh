#!/bin/zsh
# Asks for secret values and writes them into .env.local (never printed).
# Usage: ./scripts/set-env.sh R2_ACCOUNT_ID R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY
cd "$(dirname "$0")/.." || exit 1
[ -f .env.local ] || cp .env.example .env.local
chmod 600 .env.local

for key in "$@"; do
  printf "Paste %s and press Enter (input is hidden): " "$key"
  read -rs value
  echo
  value="${value//[$'\r\n ']/}"   # strip stray spaces/newlines from copy-paste
  if [ -z "$value" ]; then echo "  skipped (empty)"; continue; fi
  if grep -q "^${key}=" .env.local; then
    KEY="$key" VAL="$value" python3 -c 'import os,re;p=".env.local";s=open(p).read();k=os.environ["KEY"];v=os.environ["VAL"];open(p,"w").write(re.sub(rf"^{k}=.*$",lambda m:f"{k}={v}",s,flags=re.M))'
  else
    printf "%s=%s\n" "$key" "$value" >> .env.local
  fi
  echo "  saved ✓"
done
