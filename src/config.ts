export const MIN_EDGE = 10;
export const MIN_VOLUME = 5000;
export const HIGH_CONVICTION_THRESHOLD = 35;

export const KALSHI_CPI_EVENTS: Record<string, string> = {
  "February 2026": "KXCPI-26FEB",
  "March 2026": "KXCPI-26MAR",
  "April 2026": "KXCPI-26APR",
  "May 2026": "KXCPI-26MAY",
  "June 2026": "KXCPI-26JUN",
  "July 2026": "KXCPI-26JUL",
  "August 2026": "KXCPI-26AUG",
  "September 2026": "KXCPI-26SEP",
  "October 2026": "KXCPI-26OCT",
  "November 2026": "KXCPI-26NOV",
};

export const KALSHI_PCE_EVENTS: Record<string, string> = {
  "February 2026": "KXPCECORE-26FEB",
  "March 2026": "KXPCECORE-26MAR",
  "April 2026": "KXPCECORE-26APR",
  "May 2026": "KXPCECORE-26MAY",
};

export const KALSHI_FFR_EVENTS: Record<string, string> = {
  "Mar 2026 FOMC": "KXFED-26MAR",
  "Apr 2026 FOMC": "KXFED-26APR",
  "Jun 2026 FOMC": "KXFED-26JUN",
  "Jul 2026 FOMC": "KXFED-26JUL",
  "Sep 2026 FOMC": "KXFED-26SEP",
  "Oct 2026 FOMC": "KXFED-26OCT",
  "Dec 2026 FOMC": "KXFED-26DEC",
};

export const MONTH_MAP: Record<string, string> = {
  "26JAN": "January 2026",
  "26FEB": "February 2026",
  "26MAR": "March 2026",
  "26APR": "April 2026",
  "26MAY": "May 2026",
  "26JUN": "June 2026",
  "26JUL": "July 2026",
  "26AUG": "August 2026",
  "26SEP": "September 2026",
  "26OCT": "October 2026",
  "26NOV": "November 2026",
  "26DEC": "December 2026",
  "27JAN": "January 2027",
  "27MAR": "March 2027",
  "27APR": "April 2027",
};

export const KALSHI_SERIES_SLUGS: Record<string, string> = {
  KXCPI: "cpi",
  KXPCECORE: "us-core-pce-inflation",
  KXFED: "fed-funds-rate",
};
