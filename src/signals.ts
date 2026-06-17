import {
  KALSHI_CPI_EVENTS,
  KALSHI_PCE_EVENTS,
  KALSHI_FFR_EVENTS,
  MIN_EDGE,
  MIN_VOLUME,
} from "./config.js";
import {
  fetchFedNowcasts,
  fetchCurrentFfrFromFred,
  fetchKalshiEvent,
  kalshiEventUrl,
} from "./fetchers.js";
import type {
  FedNowcast,
  FfrData,
  MarketBucket,
  ValueGapResult,
  SignalRow,
  MarketAnalysis,
  Indicator,
} from "./types.js";

export function calcKalshiGap(
  fedMoM: number,
  bucket: MarketBucket,
): ValueGapResult {
  const TOLERANCE = 0.05;
  const FED_CONFIDENCE = 0.9;

  const diff = fedMoM - bucket.threshold;
  let fedTrueProb: number;

  if (diff > TOLERANCE) {
    fedTrueProb = FED_CONFIDENCE * 100;
  } else if (diff < -TOLERANCE) {
    fedTrueProb = (1 - FED_CONFIDENCE) * 100;
  } else {
    fedTrueProb = 50;
  }

  const marketProb = bucket.yesPrice * 100;
  const valueGap = fedTrueProb - marketProb;
  const absGap = Math.abs(valueGap);

  const signal: ValueGapResult["signal"] =
    valueGap >= MIN_EDGE
      ? "BUY YES"
      : valueGap <= -MIN_EDGE
        ? "BUY NO"
        : "NO EDGE";

  const conviction: ValueGapResult["conviction"] =
    absGap >= 35
      ? "HIGH"
      : absGap >= 20
        ? "MEDIUM"
        : absGap >= MIN_EDGE
          ? "LOW"
          : "NONE";

  const entryPrice =
    signal === "BUY YES"
      ? bucket.yesAsk / 100
      : signal === "BUY NO"
        ? (100 - bucket.yesBid) / 100
        : bucket.yesPrice;

  const impliedReturn =
    entryPrice > 0 ? (1 / entryPrice - 1) * 100 : 0;

  return {
    fedTrueProb,
    marketProb,
    valueGap,
    signal,
    conviction,
    entryPrice,
    impliedReturn,
  };
}

async function buildMarketAnalysis(
  events: Record<string, string>,
  nowcasts: FedNowcast[],
  indicator: "CPI" | "CorePCE",
): Promise<MarketAnalysis[]> {
  const markets: MarketAnalysis[] = [];

  for (const [monthLabel, eventTicker] of Object.entries(events)) {
    const fedEntry = nowcasts.find((n) => n.month === monthLabel);
    if (!fedEntry) continue;

    const fedMoM =
      indicator === "CPI" ? fedEntry.cpiMoM : fedEntry.corePceMoM;
    if (fedMoM === 0) continue;

    try {
      const { title, buckets } = await fetchKalshiEvent(eventTicker);
      if (buckets.length === 0) continue;

      const sorted = [...buckets].sort((a, b) => a.threshold - b.threshold);
      const rows: SignalRow[] = sorted.map((b) => ({
        ...b,
        gap: calcKalshiGap(fedMoM, b),
      }));

      const liquidRows = rows.filter((r) => r.volume >= MIN_VOLUME);
      const signals = liquidRows.filter((r) => r.gap.signal !== "NO EDGE");

      markets.push({
        eventTitle: title,
        eventTicker,
        eventUrl: kalshiEventUrl(eventTicker),
        monthLabel,
        fedForecast: fedMoM,
        fedForecastYoY: indicator === "CPI" ? fedEntry.cpiYoY : 0,
        indicator,
        rows: liquidRows,
        signals,
      });
    } catch (err) {
      console.error(`[Sniper] Failed to fetch ${eventTicker}:`, err);
    }
  }

  return markets;
}

async function buildFfrAnalysis(ffrData: FfrData): Promise<MarketAnalysis[]> {
  const markets: MarketAnalysis[] = [];

  for (const [meetingLabel, eventTicker] of Object.entries(
    KALSHI_FFR_EVENTS,
  )) {
    try {
      await new Promise((r) => setTimeout(r, 300));
      const { title, buckets } = await fetchKalshiEvent(eventTicker);
      if (buckets.length === 0) continue;

      const liquidBuckets = buckets.filter((b) => b.volume >= MIN_VOLUME);
      if (liquidBuckets.length === 0) continue;

      const sorted = [...liquidBuckets].sort(
        (a, b) => a.threshold - b.threshold,
      );
      const rows: SignalRow[] = sorted.map((b) => ({
        ...b,
        gap: calcKalshiGap(ffrData.currentRateMid, b),
      }));
      const signals = rows.filter((r) => r.gap.signal !== "NO EDGE");

      markets.push({
        eventTitle: title,
        eventTicker,
        eventUrl: kalshiEventUrl(eventTicker),
        monthLabel: meetingLabel,
        fedForecast: ffrData.currentRateMid,
        fedForecastYoY: 0,
        indicator: "FFR",
        rows,
        signals,
      });
    } catch (err) {
      console.error(`[Sniper] Failed to fetch FFR ${eventTicker}:`, err);
    }
  }

  return markets;
}

export interface ScanResult {
  nowcasts: FedNowcast[];
  ffrData: FfrData | null;
  cpiMarkets: MarketAnalysis[];
  pceMarkets: MarketAnalysis[];
  ffrMarkets: MarketAnalysis[];
  highConvictionSignals: Array<{
    indicator: Indicator;
    monthLabel: string;
    eventUrl: string;
    signal: SignalRow;
  }>;
  dataWarnings: string[];
  fetchedAt: string;
}

export async function runScan(): Promise<ScanResult> {
  const dataWarnings: string[] = [];

  console.log("[Sniper] Fetching Fed nowcasts and FFR data...");
  const [nowcasts, ffrData] = await Promise.all([
    fetchFedNowcasts().catch((err) => {
      console.error("[Sniper] Cleveland Fed fetch failed:", err);
      dataWarnings.push("Cleveland Fed nowcasts unavailable — CPI/PCE signals may be missing");
      return [] as FedNowcast[];
    }),
    fetchCurrentFfrFromFred().catch((err) => {
      console.error("[Sniper] FFR fetch failed:", err);
      dataWarnings.push("FRED FFR data unavailable — FFR signals will be missing");
      return null;
    }),
  ]);

  console.log("[Sniper] Fetching Kalshi CPI markets...");
  const cpiMarkets = await buildMarketAnalysis(
    KALSHI_CPI_EVENTS,
    nowcasts,
    "CPI",
  );
  await new Promise((r) => setTimeout(r, 500));

  console.log("[Sniper] Fetching Kalshi Core PCE markets...");
  const pceMarkets = await buildMarketAnalysis(
    KALSHI_PCE_EVENTS,
    nowcasts,
    "CorePCE",
  );
  await new Promise((r) => setTimeout(r, 500));

  console.log("[Sniper] Fetching Kalshi FFR markets...");
  const ffrMarkets = ffrData ? await buildFfrAnalysis(ffrData) : [];

  const highConvictionSignals: ScanResult["highConvictionSignals"] = [];
  for (const market of [...cpiMarkets, ...pceMarkets, ...ffrMarkets]) {
    for (const sig of market.signals) {
      if (sig.gap.conviction === "HIGH") {
        highConvictionSignals.push({
          indicator: market.indicator,
          monthLabel: market.monthLabel,
          eventUrl: market.eventUrl,
          signal: sig,
        });
      }
    }
  }

  console.log(
    `[Sniper] Scan complete. ${highConvictionSignals.length} HIGH conviction signals found.`,
  );

  return {
    nowcasts,
    ffrData,
    cpiMarkets,
    pceMarkets,
    ffrMarkets,
    highConvictionSignals,
    dataWarnings,
    fetchedAt: new Date().toISOString(),
  };
}
