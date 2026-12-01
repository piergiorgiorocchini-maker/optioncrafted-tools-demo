/**
 * OptionsCrafted Premium / Margin Strategy Lab.
 * Broker-independent read-only data contracts.
 * Unknown is null. A broker quote never implies approval to trade.
 */
export type BrokerId = "tradier" | "ig" | "avatrade" | "manual";
export type DataEnvironment = "production" | "sandbox" | "manual" | "illustrative";
export type DataStatus = "available" | "missing" | "stale" | "unsupported" | "error";
export type OptionSide = "put" | "call";
export type TradeSide = "short" | "long";
export type MoneyCurrency = "USD" | "EUR" | "GBP" | string;

export interface DataOrigin {
  broker: BrokerId;
  environment: DataEnvironment;
  provider: string;
  capturedAt: string | null;
  delayed: boolean | null;
  status: DataStatus;
  message?: string;
}

export interface UnderlyingQuote {
  symbol: string;
  last: number | null;
  bid: number | null;
  ask: number | null;
  currency: MoneyCurrency;
  origin: DataOrigin;
}

export interface OptionGreeks {
  delta: number | null;
  gamma: number | null;
  theta: number | null;
  vega: number | null;
  rho: number | null;
}

export interface ListedOption {
  id: string;
  underlying: string;
  optionSymbol: string;
  type: OptionSide;
  expiration: string; // YYYY-MM-DD
  strike: number;
  multiplier: number | null;
  settlement: "physical" | "cash" | "unknown";
  style: "american" | "european" | "unknown";
  currency: MoneyCurrency;
  bid: number | null;
  ask: number | null;
  last: number | null;
  openInterest: number | null;
  volume: number | null;
  impliedVolatility: number | null; // decimal: 0.25 = 25%
  ivField: string | null;
  greeks: OptionGreeks;
  origin: DataOrigin;
}

export interface BrokerageBalance {
  broker: BrokerId;
  accountId: string | null;
  currency: MoneyCurrency;
  totalEquity: number | null;
  totalCash: number | null;
  optionBuyingPower: number | null;
  stockBuyingPower: number | null;
  openPnL: number | null;
  origin: DataOrigin;
}

export interface MarginEstimate {
  broker: BrokerId;
  optionSymbol: string;
  contracts: number;
  initialMargin: number | null;
  maintenanceMargin: number | null;
  stressMargin: number | null;
  currency: MoneyCurrency;
  methodology: string;
  status: "unavailable" | "indicative" | "broker_confirmed";
  assumptions: string[];
  origin: DataOrigin;
}

export interface MarginLabSnapshot {
  underlying: UnderlyingQuote | null;
  contracts: ListedOption[];
  balances: BrokerageBalance | null;
  margin: MarginEstimate | null;
  message: string;
}

export interface MarginBrokerAdapter {
  readonly id: BrokerId;
  readonly mode: DataEnvironment;
  getUnderlying(symbol: string): Promise<UnderlyingQuote | null>;
  getExpirations(symbol: string): Promise<string[]>;
  getOptionChain(symbol: string, expiration: string): Promise<ListedOption[]>;
  getBalances(): Promise<BrokerageBalance | null>;
  estimateMargin(option: ListedOption, contracts: number): Promise<MarginEstimate>;
}

// These are defaults for user-adjustable risk limits, NOT broker requirements.
export const marginLabDefaults = Object.freeze({
  capitalAllocationFraction: 1 / 3,
  broker: "tradier" as BrokerId,
  mode: "manual" as DataEnvironment,
  tradeSide: "short" as TradeSide,
  optionSide: "put" as OptionSide,
});
