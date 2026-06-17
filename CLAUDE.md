# Macro Sniper

Daily email digest scanning Cleveland Fed nowcasts, FRED FFR data, and Kalshi
prediction markets for HIGH conviction trading signals.

## Running the digest

```bash
npm install && npx tsx src/index.ts
```

## Required environment variables

- `GMAIL_SEND_AS` — From address (ben@zest-iq.com)
- `GMAIL_CLIENT_ID` — OAuth2 client ID
- `GMAIL_CLIENT_SECRET` — OAuth2 client secret
- `GMAIL_REFRESH_TOKEN` — OAuth2 refresh token
- `RECIPIENT_EMAIL` — Destination (benweiner14@gmail.com)

## Routine environment

This project must be configured as the **source repository** for the Claude Code
routine, and **Network must be set to Full**.
