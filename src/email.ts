import { execFileSync } from "node:child_process";
import { writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import type { ScanResult } from "./signals.js";
import type { FedNowcast, SignalRow, Indicator } from "./types.js";

function indicatorColor(indicator: Indicator): string {
  switch (indicator) {
    case "CPI":
      return "#4ecdc4";
    case "CorePCE":
      return "#a78bfa";
    case "FFR":
      return "#f59e0b";
  }
}

function signalColor(signal: string): string {
  return signal === "BUY YES" ? "#22c55e" : "#ef4444";
}

function formatVolume(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(0)}K`;
  return v.toString();
}

function buildSignalRow(
  indicator: Indicator,
  monthLabel: string,
  eventUrl: string,
  sig: SignalRow,
): string {
  const g = sig.gap;
  return `
    <tr style="border-bottom: 1px solid #2a2a3e;">
      <td style="padding: 12px 16px;">
        <span style="color: ${indicatorColor(indicator)}; font-weight: 600;">${indicator}</span>
      </td>
      <td style="padding: 12px 16px; color: #e0e0e0;">
        <a href="${eventUrl}" style="color: #e0e0e0; text-decoration: none;">${monthLabel}</a>
      </td>
      <td style="padding: 12px 16px; color: #a0a0b8; font-family: 'SF Mono', Monaco, monospace;">${sig.label}</td>
      <td style="padding: 12px 16px; font-family: 'SF Mono', Monaco, monospace; color: #e0e0e0;">${Math.round(g.fedTrueProb)}%</td>
      <td style="padding: 12px 16px; font-family: 'SF Mono', Monaco, monospace; color: #e0e0e0;">${Math.round(g.marketProb)}%</td>
      <td style="padding: 12px 16px; font-weight: 700; font-family: 'SF Mono', Monaco, monospace; color: ${g.valueGap > 0 ? "#22c55e" : "#ef4444"};">
        ${g.valueGap > 0 ? "+" : ""}${Math.round(g.valueGap)}pp
      </td>
      <td style="padding: 12px 16px;">
        <span style="background: ${signalColor(g.signal)}20; color: ${signalColor(g.signal)}; padding: 4px 10px; border-radius: 4px; font-weight: 700; font-size: 13px; white-space: nowrap;">
          ${g.signal}
        </span>
      </td>
      <td style="padding: 12px 16px; color: #a0a0b8; font-family: 'SF Mono', Monaco, monospace;">${formatVolume(sig.volume)}</td>
      <td style="padding: 12px 16px; font-family: 'SF Mono', Monaco, monospace; color: #e0e0e0;">
        ${g.entryPrice.toFixed(2)}
      </td>
      <td style="padding: 12px 16px; font-family: 'SF Mono', Monaco, monospace; color: #22c55e;">
        +${g.impliedReturn.toFixed(0)}%
      </td>
      <td style="padding: 12px 16px;">
        <a href="${sig.marketUrl}" style="color: #4ecdc4; text-decoration: none; font-size: 13px;">Trade &rarr;</a>
      </td>
    </tr>`;
}

function buildNowcastSection(nowcasts: FedNowcast[]): string {
  if (nowcasts.length === 0) return "";

  const rows = nowcasts
    .slice(0, 4)
    .map(
      (n) => `
    <tr style="border-bottom: 1px solid #2a2a3e;">
      <td style="padding: 8px 12px; color: #e0e0e0;">${n.month}</td>
      <td style="padding: 8px 12px; font-family: 'SF Mono', Monaco, monospace; color: #4ecdc4;">${n.cpiMoM.toFixed(2)}%</td>
      <td style="padding: 8px 12px; font-family: 'SF Mono', Monaco, monospace; color: #a78bfa;">${n.corePceMoM.toFixed(2)}%</td>
      <td style="padding: 8px 12px; font-family: 'SF Mono', Monaco, monospace; color: #a0a0b8;">${n.updatedDate}</td>
    </tr>`,
    )
    .join("");

  return `
    <div style="margin-bottom: 32px;">
      <h2 style="color: #e0e0e0; font-size: 16px; margin: 0 0 12px 0; font-weight: 600;">
        Cleveland Fed Nowcasts
      </h2>
      <table style="width: 100%; border-collapse: collapse; background: #1a1a2e; border-radius: 8px; overflow: hidden;">
        <thead>
          <tr style="background: #16162a;">
            <th style="padding: 8px 12px; text-align: left; color: #8080a0; font-size: 12px; font-weight: 500;">Month</th>
            <th style="padding: 8px 12px; text-align: left; color: #8080a0; font-size: 12px; font-weight: 500;">CPI MoM</th>
            <th style="padding: 8px 12px; text-align: left; color: #8080a0; font-size: 12px; font-weight: 500;">Core PCE MoM</th>
            <th style="padding: 8px 12px; text-align: left; color: #8080a0; font-size: 12px; font-weight: 500;">Updated</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
}

function buildFfrSection(ffrData: ScanResult["ffrData"]): string {
  if (!ffrData) return "";
  return `
    <div style="margin-bottom: 32px; background: #1a1a2e; border-radius: 8px; padding: 16px;">
      <h2 style="color: #e0e0e0; font-size: 16px; margin: 0 0 8px 0; font-weight: 600;">
        Fed Funds Rate
      </h2>
      <p style="margin: 0; color: #a0a0b8; font-size: 14px;">
        Current target: <span style="color: #f59e0b; font-weight: 600; font-family: 'SF Mono', Monaco, monospace;">${ffrData.currentRateLow.toFixed(2)}% – ${ffrData.currentRateHigh.toFixed(2)}%</span>
        (midpoint: ${ffrData.currentRateMid.toFixed(3)}%) &mdash; as of ${ffrData.updatedDate}
      </p>
    </div>`;
}

export function buildEmailHtml(result: ScanResult): string {
  const dateStr = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "America/New_York",
  });
  const timeStr = new Date().toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/New_York",
    timeZoneName: "short",
  });

  const signalCount = result.highConvictionSignals.length;

  const signalRows =
    signalCount > 0
      ? result.highConvictionSignals
          .map((s) =>
            buildSignalRow(s.indicator, s.monthLabel, s.eventUrl, s.signal),
          )
          .join("")
      : `<tr><td colspan="11" style="padding: 32px; text-align: center; color: #8080a0; font-size: 14px;">
          No HIGH conviction signals today. Markets are fairly priced relative to Fed nowcasts.
        </td></tr>`;

  const allSignalsCount = [
    ...result.cpiMarkets,
    ...result.pceMarkets,
    ...result.ffrMarkets,
  ].reduce((sum, m) => sum + m.signals.length, 0);

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin: 0; padding: 0; background: #0f0f1a; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <div style="max-width: 900px; margin: 0 auto; padding: 32px 16px;">
    <!-- Header -->
    <div style="margin-bottom: 32px; border-bottom: 1px solid #2a2a3e; padding-bottom: 24px;">
      <h1 style="color: #e0e0e0; font-size: 24px; margin: 0 0 4px 0; font-weight: 700;">
        Macro Sniper Daily Digest
      </h1>
      <p style="color: #8080a0; font-size: 14px; margin: 0;">
        ${dateStr} &mdash; ${timeStr}
      </p>
    </div>

    <!-- Signal count banner -->
    ${result.dataWarnings.length > 0
      ? `<div style="background: #2e1a1a; border: 1px solid #ef444430; border-radius: 8px; padding: 16px 20px; margin-bottom: 32px;">
      <p style="margin: 0; color: #ef4444; font-size: 16px; font-weight: 600;">
        Degraded run — ${result.dataWarnings.length} data source${result.dataWarnings.length !== 1 ? "s" : ""} failed to load
      </p>
      <p style="margin: 4px 0 0 0; color: #f87171; font-size: 13px;">
        "0 signals" below may reflect missing data, not an efficient market. See warnings.
      </p>
    </div>`
      : `<div style="background: ${signalCount > 0 ? "#1a2e1a" : "#1a1a2e"}; border: 1px solid ${signalCount > 0 ? "#22c55e30" : "#2a2a3e"}; border-radius: 8px; padding: 16px 20px; margin-bottom: 32px;">
      <p style="margin: 0; color: ${signalCount > 0 ? "#22c55e" : "#8080a0"}; font-size: 16px; font-weight: 600;">
        ${signalCount > 0 ? `${signalCount} HIGH conviction signal${signalCount !== 1 ? "s" : ""} detected` : "No HIGH conviction signals today"}
      </p>
      <p style="margin: 4px 0 0 0; color: #8080a0; font-size: 13px;">
        ${allSignalsCount} total signals across all conviction levels (5K min volume filter)
      </p>
    </div>`}

    <!-- Warnings -->
    ${result.dataWarnings.length > 0 ? `
    <div style="background: #2e1a1a; border: 1px solid #ef444430; border-radius: 8px; padding: 16px 20px; margin-bottom: 32px;">
      <p style="margin: 0 0 4px 0; color: #ef4444; font-size: 14px; font-weight: 600;">Data fetch warnings</p>
      ${result.dataWarnings.map((w) => `<p style="margin: 2px 0; color: #f87171; font-size: 13px;">${w}</p>`).join("")}
    </div>` : ""}

    <!-- Nowcasts -->
    ${buildNowcastSection(result.nowcasts)}

    <!-- FFR -->
    ${buildFfrSection(result.ffrData)}

    <!-- HIGH conviction signals table -->
    <div style="margin-bottom: 32px;">
      <h2 style="color: #e0e0e0; font-size: 16px; margin: 0 0 12px 0; font-weight: 600;">
        HIGH Conviction Signals
      </h2>
      <div style="overflow-x: auto;">
        <table style="width: 100%; border-collapse: collapse; background: #1a1a2e; border-radius: 8px; overflow: hidden; min-width: 800px;">
          <thead>
            <tr style="background: #16162a;">
              <th style="padding: 10px 16px; text-align: left; color: #8080a0; font-size: 12px; font-weight: 500;">Type</th>
              <th style="padding: 10px 16px; text-align: left; color: #8080a0; font-size: 12px; font-weight: 500;">Event</th>
              <th style="padding: 10px 16px; text-align: left; color: #8080a0; font-size: 12px; font-weight: 500;">Threshold</th>
              <th style="padding: 10px 16px; text-align: left; color: #8080a0; font-size: 12px; font-weight: 500;">Fed %</th>
              <th style="padding: 10px 16px; text-align: left; color: #8080a0; font-size: 12px; font-weight: 500;">Mkt %</th>
              <th style="padding: 10px 16px; text-align: left; color: #8080a0; font-size: 12px; font-weight: 500;">Gap</th>
              <th style="padding: 10px 16px; text-align: left; color: #8080a0; font-size: 12px; font-weight: 500;">Signal</th>
              <th style="padding: 10px 16px; text-align: left; color: #8080a0; font-size: 12px; font-weight: 500;">Volume</th>
              <th style="padding: 10px 16px; text-align: left; color: #8080a0; font-size: 12px; font-weight: 500;">Entry</th>
              <th style="padding: 10px 16px; text-align: left; color: #8080a0; font-size: 12px; font-weight: 500;">Return</th>
              <th style="padding: 10px 16px; text-align: left; color: #8080a0; font-size: 12px; font-weight: 500;"></th>
            </tr>
          </thead>
          <tbody>${signalRows}</tbody>
        </table>
      </div>
    </div>

    <!-- Footer -->
    <div style="border-top: 1px solid #2a2a3e; padding-top: 16px; margin-top: 32px;">
      <p style="color: #606078; font-size: 12px; margin: 0;">
        Data sources: Cleveland Fed Inflation Nowcasting, FRED, Kalshi Trade API.
        Signals compare Fed model probabilities to market-implied probabilities.
        A value gap &ge; 35pp = HIGH conviction. This is not financial advice.
      </p>
    </div>
  </div>
</body>
</html>`;
}

export function buildSubject(result: ScanResult): string {
  const count = result.highConvictionSignals.length;
  const dateStr = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "America/New_York",
  });

  // A run that lost a data source produces the same "0 signals" as a genuinely
  // quiet day. Flag it loudly in the subject so a silent outage can't hide as
  // an efficient market.
  if (result.dataWarnings.length > 0) {
    return `⚠️ Macro Sniper ${dateStr} — DATA FETCH FAILED (${result.dataWarnings.length} source${result.dataWarnings.length !== 1 ? "s" : ""} down)`;
  }

  if (count === 0) {
    return `Macro Sniper ${dateStr} — No HIGH signals`;
  }

  const types = [
    ...new Set(result.highConvictionSignals.map((s) => s.indicator)),
  ].join("/");
  return `Macro Sniper ${dateStr} — ${count} HIGH signal${count !== 1 ? "s" : ""} (${types})`;
}

export async function sendDigestEmail(result: ScanResult): Promise<void> {
  const required = ["GMAIL_SEND_AS", "GMAIL_CLIENT_ID", "GMAIL_CLIENT_SECRET", "GMAIL_REFRESH_TOKEN"] as const;
  const missing = required.filter((v) => !process.env[v]);
  if (missing.length > 0) {
    throw new Error(`Missing env vars: ${missing.join(", ")}`);
  }

  const recipient = process.env.RECIPIENT_EMAIL || "benweiner14@gmail.com";

  const html = buildEmailHtml(result);
  const subject = buildSubject(result);

  const dir = mkdtempSync(join(tmpdir(), "macrosniper-"));
  const bodyFile = join(dir, "body.html");

  try {
    writeFileSync(bodyFile, html, "utf-8");

    const thisDir = dirname(fileURLToPath(import.meta.url));
    const scriptPath = join(thisDir, "..", "scripts", "send_email.py");

    const stdout = execFileSync(
      "python3",
      [scriptPath, "--to", recipient, "--subject", subject, "--body-file", bodyFile],
      { encoding: "utf-8", timeout: 30_000, stdio: ["ignore", "pipe", "pipe"] },
    );

    console.log(`[Sniper] Digest email sent to ${recipient}`);
    console.log(`[Sniper] Gmail API response: ${stdout.trim()}`);
  } catch (err: unknown) {
    const spawnErr = err as { stderr?: string; message?: string };
    const detail = spawnErr.stderr?.trim() || spawnErr.message || "unknown error";
    throw new Error(`Email send failed: ${detail}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
