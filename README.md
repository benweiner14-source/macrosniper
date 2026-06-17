# Macro Sniper

Daily email digest that scans Cleveland Fed inflation nowcasts, FRED Fed Funds
Rate data, and Kalshi prediction market prices for HIGH conviction trading
signals (value gap >= 35 percentage points).

## How it works

1. Fetches Fed model forecasts (Cleveland Fed HTML scrape, FRED CSV)
2. Fetches Kalshi market prices for CPI, Core PCE, and FFR events
3. Calculates the gap between Fed-implied probability and market price
4. Emails a formatted digest of HIGH conviction signals

## Email delivery

Email is sent via the **Gmail REST API over HTTPS** (not SMTP — ports 465/587
are blocked in Claude Code cloud routines). The sender script
(`scripts/send_email.py`) uses only Python stdlib (`urllib`, `email`) — no pip
dependencies.

### Required environment variables

| Variable | Description |
|---|---|
| `GMAIL_SEND_AS` | From address (e.g. `ben@zest-iq.com`) |
| `GMAIL_CLIENT_ID` | Google OAuth2 client ID |
| `GMAIL_CLIENT_SECRET` | Google OAuth2 client secret |
| `GMAIL_REFRESH_TOKEN` | Google OAuth2 refresh token |
| `RECIPIENT_EMAIL` | Destination address (default: `benweiner14@gmail.com`) |

### Claude Code routine environment

Set **Network → Full** and add the four `GMAIL_*` env vars above. These are the
same credentials used by other projects (not repo-specific).

### GitHub Actions

The workflow (`.github/workflows/daily-digest.yml`) runs at 7 AM ET on weekdays.
Add the env vars above as repository secrets, plus `RECIPIENT_EMAIL`.

## Local usage

```bash
npm install
# set GMAIL_* env vars
npx tsx src/index.ts
```
