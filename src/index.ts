import { setGlobalDispatcher, EnvHttpProxyAgent } from "undici";
import { runScan } from "./signals.js";
import { sendDigestEmail } from "./email.js";

// Node's built-in fetch does not honor HTTPS_PROXY unless a proxy-aware
// dispatcher is installed. Without this, requests to some hosts (e.g. FRED)
// bypass the proxy entirely and get reset instead of timing out cleanly.
if (process.env.HTTPS_PROXY || process.env.HTTP_PROXY) {
  setGlobalDispatcher(new EnvHttpProxyAgent());
}

async function main() {
  console.log("[Sniper] Starting daily digest...");
  const start = Date.now();

  try {
    const result = await runScan();

    console.log("[Sniper] Summary:");
    console.log(`  Nowcasts: ${result.nowcasts.length} months`);
    console.log(
      `  FFR: ${result.ffrData ? `${result.ffrData.currentRateLow}–${result.ffrData.currentRateHigh}%` : "unavailable"}`,
    );
    console.log(`  CPI markets: ${result.cpiMarkets.length}`);
    console.log(`  PCE markets: ${result.pceMarkets.length}`);
    console.log(`  FFR markets: ${result.ffrMarkets.length}`);
    console.log(
      `  HIGH conviction signals: ${result.highConvictionSignals.length}`,
    );

    if (result.dataWarnings.length > 0) {
      console.warn("[Sniper] WARNINGS:");
      for (const w of result.dataWarnings) console.warn(`  ${w}`);
    }

    if (result.highConvictionSignals.length > 0) {
      console.log("\n  HIGH signals:");
      for (const s of result.highConvictionSignals) {
        const g = s.signal.gap;
        console.log(
          `    ${s.indicator} ${s.monthLabel} ${s.signal.label}: ${g.signal} (gap: ${g.valueGap > 0 ? "+" : ""}${Math.round(g.valueGap)}pp, entry: ${g.entryPrice.toFixed(2)}, return: +${g.impliedReturn.toFixed(0)}%)`,
        );
      }
    }

    await sendDigestEmail(result);

    const elapsed = ((Date.now() - start) / 1000).toFixed(1);
    console.log(`\n[Sniper] Done in ${elapsed}s`);
  } catch (err) {
    console.error("[Sniper] Fatal error:", err);
    process.exit(1);
  }
}

main();
