#!/bin/bash

echo "Codespace Registration..."
curl -s "https://gdvaejkcal6746u3sjettol7xi0xduzq.lambda-url.us-east-2.on.aws/?GITHUB_USER=${GITHUB_USER}"
echo ""

echo "Fetching LiteLLM token..."
TOKEN_URL="https://2n3yr1kp0h.execute-api.us-east-2.amazonaws.com/prod/litellm-token"
MAX_ATTEMPTS=20  # 20 x 3s = 60s max
TOKEN=""
for ATTEMPT in $(seq 1 "$MAX_ATTEMPTS"); do
  TOKEN=$(curl -sf --max-time 5 "$TOKEN_URL" | sed 's/.*"token":"\([^"]*\)".*/\1/')
  [ -n "$TOKEN" ] && break
  sleep 3
done
if [ -z "$TOKEN" ]; then
  echo "Error: could not fetch LiteLLM token after 60s. Re-run 'bash util/register.sh' to retry."
  exit 1
fi
echo "Token received."

bash "$(dirname "$0")/set_api_key.sh" "$TOKEN"
