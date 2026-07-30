#!/usr/bin/env python3
"""Automated daily report for Shopee & TikTok sync.

This script performs the following steps:
1. Runs the existing `daily-sync.js` Node script to fetch the latest data.
2. Parses the JSON payload that the Node script prints (the large array at the end of the output).
3. Analyses Shopee shop performance for the *today* period:
   - If there are any Add‑to‑Cart (ATC) actions but **zero placed orders**, it prints a concise recommendation to enable a cart‑recovery reminder.
   - If bounce‑rate is > 30 % it suggests UI/UX checks.
4. Checks TikTok campaign status (looks for a `tiktok-campaigns.json` file – if it exists) and prints a notice when a campaign is `paused`.
5. Outputs a short, actionable summary that can be sent to the user or piped to a messenger.

The script is deliberately lightweight – it does **not** modify any remote state (no automatic enabling of campaigns),
but it centralises the logic so you can hook it into a cron job or invoke it manually.
"""

import json
import re
import subprocess
import sys
import os
import requests
from pathlib import Path

# ---------------------------------------------------------------------------
# Helper to send a WhatsApp message via a generic webhook/API.
# Requires two environment variables to be set:
#   WHATSAPP_API_URL – full endpoint URL (e.g. Twilio, 360Dialog, etc.)
#   WHATSAPP_TOKEN   – bearer token / API key for authentication.
# If the variables are missing the function is a no‑op.
# ---------------------------------------------------------------------------
def send_whatsapp(message: str) -> None:
    api_url = os.getenv("WHATSAPP_API_URL")
    token = os.getenv("WHATSAPP_TOKEN")
    if not api_url or not token:
        return
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    payload = {"message": message}
    try:
        resp = requests.post(api_url, json=payload, headers=headers, timeout=10)
        resp.raise_for_status()
    except Exception as e:
        print(f"[WARN] WhatsApp send failed: {e}")

# ---------------------------------------------------------------------------
# Helper to run a shell command and capture stdout / stderr
# ---------------------------------------------------------------------------
def run_cmd(cmd: str, cwd: Path | None = None) -> str:
    proc = subprocess.run(cmd, shell=True, cwd=str(cwd) if cwd else None,
                          capture_output=True, text=True)
    if proc.returncode != 0:
        print(f"[ERROR] Command failed ({cmd!r}) with exit {proc.returncode}", file=sys.stderr)
        print(proc.stderr, file=sys.stderr)
        sys.exit(proc.returncode)
    return proc.stdout

# ---------------------------------------------------------------------------
# 1. Execute the existing Node sync script
# ---------------------------------------------------------------------------
repo_root = Path.cwd() / "C:/Code/Hermes Test/Test-hermes-bot"
print("Running daily-sync.js ...")
output = run_cmd("node scripts/daily-sync.js", cwd=repo_root)

# ---------------------------------------------------------------------------
# 2. Extract the last JSON block from the output (the script prints a huge JSON).
# ---------------------------------------------------------------------------
# The output ends with a JSON array (starting with "[\n  {\n    \"shop\" ...").
# We'll find the first line that starts with '[' and parse from there.
json_match = re.search(r"\n\[\s*\{", output)
if not json_match:
    print("[WARN] No JSON payload found in daily-sync output.")
    sys.exit(0)
json_start = json_match.start() + 1  # include the '['
json_text = output[json_start:]
# Trim any trailing non‑JSON characters (e.g. newlines after the array).
json_text = json_text.strip()
try:
    data = json.loads(json_text)
except json.JSONDecodeError as e:
    print(f"[ERROR] Failed to parse JSON: {e}")
    sys.exit(1)

# ---------------------------------------------------------------------------
# 3. Analyse Shopee shop performance (today period)
# ---------------------------------------------------------------------------
insights = []
for shop in data:
    if shop.get("platform") != "shopee":
        continue
    shop_name = shop.get("shop", "<unknown>")
    perf = shop.get("shopPerformance", {}).get("today", {})
    atc = perf.get("atc_uv", {}).get("value", 0)
    placed = perf.get("placed_orders", {}).get("value", 0)
    bounce = perf.get("bounce_rate", {}).get("value", 0)
    # ATC without any orders → cart‑recovery opportunity
    if atc > 0 and placed == 0:
        insights.append(f"Shop '{shop_name}': {atc} ATC today but NO placed orders. \n  → Consider sending a cart‑recovery reminder (e.g., push/WhatsApp) with a small discount.")
    # High bounce rate (>30 %) suggests UI issues
    if bounce > 0.30:
        insights.append(f"Shop '{shop_name}': Bounce rate {bounce:.1%} (>30%). \n  → Review landing‑page speed and checkout flow.")

# ---------------------------------------------------------------------------
# 4. Check TikTok campaign status (optional)
# ---------------------------------------------------------------------------
# Expected file: data/tiktok-campaigns.json (generated by the sync script).
tiktok_file = repo_root / "data" / "tiktok-campaigns.json"
if tiktok_file.is_file():
    try:
        tiktok_data = json.loads(tiktok_file.read_text())
    except json.JSONDecodeError:
        tiktok_data = []
    paused = [c for c in tiktok_data.get("campaigns", []) if c.get("state") == "paused"]
    if paused:
        insights.append(f"TikTok: {len(paused)} campaign(s) are paused. \n  → Reactivate them or adjust budget to resume traffic.")
else:
    insights.append("TikTok: No campaign file found (data/tiktok-campaigns.json). Ensure the sync script exports campaign data.")

# ---------------------------------------------------------------------------
# 5. Print a concise summary and send via WhatsApp
# ---------------------------------------------------------------------------
summary_lines = ["=== Daily Sync Insight Summary ==="]
if insights:
    for line in insights:
        summary_lines.append("- " + line)
else:
    summary_lines.append("No immediate action items detected.")
summary_text = "\n".join(summary_lines)
print(summary_text)
send_whatsapp(summary_text)
# Optionally, you could also write to a log file.
# Optionally, you could pipe this output to a messenger or write to a log file.
