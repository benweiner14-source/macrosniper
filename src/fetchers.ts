import * as cheerio from "cheerio";
import { MONTH_MAP, KALSHI_SERIES_SLUGS } from "./config.js";
import type { FedNowcast, FfrData, MarketBucket } from "./types.js";

// clevelandfed.org sits behind Akamai bot protection and 403s obvious
// non-browser user-agents, so present as a real browser.
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

const BROWSER_HEADERS: Record<string, string> = {
  "User-Agent": UA,
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
};

export async function fetchFedNowcasts(): Promise<FedNowcast[]> {
  const res = await fetch(
    "https://www.clevelandfed.org/indicators-and-data/inflation-nowcasting",
    { headers: BROWSER_HEADERS },
  );
  if (!res.ok)
    throw new Error(
      `Cleveland Fed fetch failed: ${res.status} ${res.statusText}`,
    );
  const html = await res.text();
  const $ = cheerio.load(html);
  const tables = $("table.table-default");

  type MomRow = {
    cpiMoM: number;
    coreCpiMoM: number;
    corePceMoM: number;
    updated: string;
  };
  const momRows: Record<string, MomRow> = {};
  const yoyRows: Record<string, number> = {};

  tables
    .eq(0)
    .find("tbody tr")
    .each((_, row) => {
      const cells = $(row).find("td");
      const month = $(cells[0]).text().trim();
      const cpi = parseFloat($(cells[1]).text().trim());
      const coreCpi = parseFloat($(cells[2]).text().trim());
      const corePce = parseFloat($(cells[4]).text().trim());
      const updated = $(cells[5])?.text().trim() || "N/A";
      if (month && !month.startsWith("Note")) {
        momRows[month] = {
          cpiMoM: isNaN(cpi) ? 0 : cpi,
          coreCpiMoM: isNaN(coreCpi) ? 0 : coreCpi,
          corePceMoM: isNaN(corePce) ? 0 : corePce,
          updated,
        };
      }
    });

  tables
    .eq(1)
    .find("tbody tr")
    .each((_, row) => {
      const cells = $(row).find("td");
      const month = $(cells[0]).text().trim();
      const cpi = parseFloat($(cells[1]).text().trim());
      if (month && !isNaN(cpi) && !month.startsWith("Note")) {
        yoyRows[month] = cpi;
      }
    });

  const nowcasts: FedNowcast[] = [];
  for (const [month, row] of Object.entries(momRows)) {
    nowcasts.push({
      month,
      cpiMoM: row.cpiMoM,
      cpiYoY: yoyRows[month] ?? 0,
      coreCpiMoM: row.coreCpiMoM,
      corePceMoM: row.corePceMoM,
      updatedDate: row.updated,
    });
  }

  // The page loaded but yielded no rows — almost certainly a layout change or
  // a soft bot-block that returns a 200 shell. Surface it instead of silently
  // reporting "0 signals".
  if (nowcasts.length === 0) {
    throw new Error(
      `Cleveland Fed page returned 200 but no nowcast rows parsed (found ${tables.length} tables) — layout may have changed`,
    );
  }
  return nowcasts;
}

export async function fetchCurrentFfrFromFred(): Promise<FfrData> {
  const [lowRes, highRes] = await Promise.all([
    fetch(
      "https://fred.stlouisfed.org/graph/fredgraph.csv?id=DFEDTARL&limit=5&sort_order=desc",
      { headers: { "User-Agent": UA } },
    ),
    fetch(
      "https://fred.stlouisfed.org/graph/fredgraph.csv?id=DFEDTARU&limit=5&sort_order=desc",
      { headers: { "User-Agent": UA } },
    ),
  ]);

  const parseLastValue = async (
    res: Response,
  ): Promise<{ date: string; value: number }> => {
    const text = await res.text();
    const lines = text
      .split("\n")
      .filter((l) => l && !l.startsWith("observation"));
    for (let i = lines.length - 1; i >= 0; i--) {
      const [date, val] = lines[i].split(",");
      const n = parseFloat(val);
      if (!isNaN(n)) return { date, value: n };
    }
    throw new Error("FRED CSV contained no parseable rate values");
  };

  const [low, high] = await Promise.all([
    parseLastValue(lowRes),
    parseLastValue(highRes),
  ]);

  return {
    currentRateLow: low.value,
    currentRateHigh: high.value,
    currentRateMid: (low.value + high.value) / 2,
    updatedDate: low.date,
  };
}

export function parseKalshiThreshold(ticker: string): number | null {
  const match = ticker.match(/-T(-?\d+(?:\.\d+)?)$/);
  if (!match) return null;
  return parseFloat(match[1]);
}

function kalshiLabel(threshold: number): string {
  return `> ${threshold.toFixed(1)}%`;
}

export function kalshiMarketUrl(ticker: string): string {
  const series = ticker.split("-")[0].toUpperCase();
  const slug = KALSHI_SERIES_SLUGS[series] ?? series.toLowerCase();
  return `https://kalshi.com/markets/${series.toLowerCase()}/${slug}/${ticker.toLowerCase()}`;
}

export function kalshiEventUrl(eventTicker: string): string {
  const series = eventTicker.split("-")[0].toUpperCase();
  const slug = KALSHI_SERIES_SLUGS[series] ?? series.toLowerCase();
  return `https://kalshi.com/markets/${series.toLowerCase()}/${slug}/${eventTicker.toLowerCase()}`;
}

export async function fetchKalshiEvent(
  eventTicker: string,
): Promise<{ title: string; buckets: MarketBucket[] }> {
  const url = `https://api.elections.kalshi.com/trade-api/v2/markets?event_ticker=${eventTicker}&limit=30`;
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok)
    throw new Error(`Kalshi fetch failed for ${eventTicker}: ${res.status}`);

  const data = (await res.json()) as {
    markets?: Array<{
      ticker: string;
      title: string;
      yes_bid: number;
      yes_ask: number;
      volume: number;
      status: string;
    }>;
  };

  const rawMarkets = (data.markets ?? []).filter(
    (m) => m.status === "active",
  );

  const buckets: MarketBucket[] = rawMarkets
    .map((m) => {
      const threshold = parseKalshiThreshold(m.ticker);
      if (threshold === null) return null;
      const yesBid = m.yes_bid;
      const yesAsk = m.yes_ask;
      const yesPrice = (yesBid + yesAsk) / 2 / 100;
      return {
        question: m.title,
        label: kalshiLabel(threshold),
        yesPrice,
        yesBid,
        yesAsk,
        volume: m.volume,
        threshold,
        marketUrl: kalshiMarketUrl(m.ticker),
        ticker: m.ticker,
      } satisfies MarketBucket;
    })
    .filter((b): b is MarketBucket => b !== null);

  const isPce = eventTicker.startsWith("KXPCECORE-");
  const isFfr = eventTicker.startsWith("KXFED-");
  const suffix = eventTicker.replace(/^(KXPCECORE-|KXCPI-|KXFED-)/, "");
  let title: string;
  if (isFfr) {
    title = `Fed Rate after ${MONTH_MAP[suffix] ?? suffix} FOMC`;
  } else {
    const prefix = isPce ? "Core PCE in" : "CPI in";
    title = `${prefix} ${MONTH_MAP[suffix] ?? suffix}`;
  }

  return { title, buckets };
}
