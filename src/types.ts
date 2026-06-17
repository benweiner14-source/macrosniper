export interface FedNowcast {
  month: string;
  cpiMoM: number;
  cpiYoY: number;
  coreCpiMoM: number;
  corePceMoM: number;
  updatedDate: string;
}

export interface FfrData {
  currentRateLow: number;
  currentRateHigh: number;
  currentRateMid: number;
  updatedDate: string;
}

export interface MarketBucket {
  question: string;
  label: string;
  yesPrice: number;
  yesBid: number;
  yesAsk: number;
  volume: number;
  threshold: number;
  marketUrl: string;
  ticker: string;
}

export interface ValueGapResult {
  fedTrueProb: number;
  marketProb: number;
  valueGap: number;
  signal: "BUY YES" | "BUY NO" | "NO EDGE";
  conviction: "HIGH" | "MEDIUM" | "LOW" | "NONE";
  entryPrice: number;
  impliedReturn: number;
}

export interface SignalRow extends MarketBucket {
  gap: ValueGapResult;
}

export interface MarketAnalysis {
  eventTitle: string;
  eventTicker: string;
  eventUrl: string;
  monthLabel: string;
  fedForecast: number;
  fedForecastYoY: number;
  indicator: "CPI" | "CorePCE" | "FFR";
  rows: SignalRow[];
  signals: SignalRow[];
}

export type Indicator = "CPI" | "CorePCE" | "FFR";
