#!/usr/bin/env python3
"""Send an email via the Gmail REST API (no SMTP, no pip deps).

Reads OAuth2 credentials from env vars, exchanges a refresh token for
an access token, then POSTs the message through the Gmail v1 send
endpoint over plain HTTPS.

Required env vars:
    GMAIL_SEND_AS          — From address (e.g. ben@zest-iq.com)
    GMAIL_CLIENT_ID        — OAuth2 client ID
    GMAIL_CLIENT_SECRET    — OAuth2 client secret
    GMAIL_REFRESH_TOKEN    — OAuth2 refresh token

Usage:
    python3 scripts/send_email.py --to alice@example.com \
        --subject "Hello" --body-file body.html

    echo "<h1>Hi</h1>" | python3 scripts/send_email.py \
        --to alice@example.com --subject "Hello"
"""
import argparse
import base64
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from email.message import EmailMessage


def get_access_token(client_id: str, client_secret: str, refresh_token: str) -> str:
    data = urllib.parse.urlencode({
        "client_id": client_id,
        "client_secret": client_secret,
        "refresh_token": refresh_token,
        "grant_type": "refresh_token",
    }).encode()

    req = urllib.request.Request(
        "https://oauth2.googleapis.com/token",
        data=data,
        method="POST",
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )

    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            body = json.loads(resp.read())
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode(errors="replace")
        print(f"ERROR: token exchange failed ({exc.code}): {detail}", file=sys.stderr)
        sys.exit(1)

    token = body.get("access_token")
    if not token:
        print(f"ERROR: no access_token in response: {body}", file=sys.stderr)
        sys.exit(1)
    return token


def send_message(access_token: str, raw_b64: str) -> dict:
    payload = json.dumps({"raw": raw_b64}).encode()

    req = urllib.request.Request(
        "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
        data=payload,
        method="POST",
        headers={
            "Authorization": f"Bearer {access_token}",
            "Content-Type": "application/json",
        },
    )

    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return json.loads(resp.read())
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode(errors="replace")
        print(f"ERROR: Gmail send failed ({exc.code}): {detail}", file=sys.stderr)
        sys.exit(1)


def main() -> None:
    parser = argparse.ArgumentParser(description="Send email via Gmail REST API")
    parser.add_argument("--to", required=True, help="Recipient address")
    parser.add_argument("--subject", required=True, help="Email subject")
    parser.add_argument("--body-file", default=None,
                        help="Path to HTML body file (reads stdin if omitted)")
    args = parser.parse_args()

    required_vars = ["GMAIL_SEND_AS", "GMAIL_CLIENT_ID", "GMAIL_CLIENT_SECRET", "GMAIL_REFRESH_TOKEN"]
    missing = [v for v in required_vars if not os.environ.get(v)]
    if missing:
        print(f"ERROR: missing env vars: {', '.join(missing)}", file=sys.stderr)
        sys.exit(1)

    send_as = os.environ["GMAIL_SEND_AS"]
    client_id = os.environ["GMAIL_CLIENT_ID"]
    client_secret = os.environ["GMAIL_CLIENT_SECRET"]
    refresh_token = os.environ["GMAIL_REFRESH_TOKEN"]

    if args.body_file:
        with open(args.body_file, "r", encoding="utf-8") as f:
            body = f.read()
    else:
        body = sys.stdin.buffer.read().decode("utf-8")

    if not body.strip():
        print("ERROR: empty body", file=sys.stderr)
        sys.exit(1)

    msg = EmailMessage()
    msg["From"] = f"Macro Sniper <{send_as}>"
    msg["To"] = args.to
    msg["Subject"] = args.subject
    msg.set_content(body, subtype="html")

    raw_bytes = msg.as_bytes()
    raw_b64 = base64.urlsafe_b64encode(raw_bytes).decode("ascii")

    access_token = get_access_token(client_id, client_secret, refresh_token)
    result = send_message(access_token, raw_b64)

    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
