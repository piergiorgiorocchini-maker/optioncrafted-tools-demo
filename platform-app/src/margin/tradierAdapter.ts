import type {
  BrokerageBalance, DataEnvironment, DataOrigin, ListedOption,
  MarginBrokerAdapter, MarginEstimate, OptionGreeks, OptionSide, UnderlyingQuote
} from "./types";

/**
 * Convert a Tradier response to broker-independent contracts.
 * No token, HTTP requests, account access or orders are included here.
 * Future networking must run on a trusted server, never in the browser bundle.
 * Official response examples:
 * https://docs.tradier.com/brokerage-api/markets/get-options-chains
 * https://docs.tradier.com/account-details/get-account-balance
 */

type Dict = Record<string, unknown>;
const record = (v: unknown): Dict => (v !== null && typeof v === "object" && !Array.isArray(v)) ? v as Dict : {};
const text = (v: unknown): string => typeof v === "string" ? v.trim() : "";
const finite = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};
const nonnegative = (v: unknown): number | null => {
  const n = finite(v); return n !== null && n >= 0 ? n : null;
};
const dateOk = (v: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + "T00:00:00Z"));

export function tradierOrigin(
  environment: DataEnvironment,
  capturedAt: string | null,
  status: DataOrigin["status"] = "available",
  message?: string
): DataOrigin {
  return { broker: "tradier", environment, provider: "Tradier brokerage API / ORATS Greeks",
    capturedAt, delayed: environment === "sandbox" ? true : null, status, message };
}

/** IV is a fraction in Tradier sample responses; reject implausible units instead of silently dividing by 100. */
const ivDecimal = (v: unknown): number | null => {
  const n = finite(v);
  return n !== null && n >= 0 && n <= 5 ? n : null;
};

export function normalizeTradierChain(
  payload: unknown,
  underlying: string,
  expiration: string,
  environment: DataEnvironment = "sandbox",
  capturedAt: string | null = null
): ListedOption[] {
  if (!dateOk(expiration)) return [];
  const option = record(record(payload).options).option;
  const rows = Array.isArray(option) ? option : option ? [option] : [];
  return rows.flatMap((v: unknown): ListedOption[] => {
    const item = record(v), greek = record(item.greeks);
    const strike = finite(item.strike);
    const symbol = text(item.symbol);
    const optionType = text(item.option_type);
    const actualExpiration = text(item.expiration_date);
    if (!symbol || strike === null || strike <= 0 ||
        (optionType !== "put" && optionType !== "call") ||
        actualExpiration !== expiration) return [];
    const contractSize = finite(item.contract_size);
    const multiplier = contractSize !== null && contractSize > 0 ? contractSize : null;
    const g: OptionGreeks = {
      delta: finite(greek.delta), gamma: finite(greek.gamma),
      theta: finite(greek.theta), vega: finite(greek.vega), rho: finite(greek.rho)
    };
    // mid_iv is the preferred market IV; fall back only to broker-supplied smv_vol.
    const mid = ivDecimal(greek.mid_iv), smv = ivDecimal(greek.smv_vol);
    const iv = mid ?? smv;
    return [{
      id: symbol, optionSymbol: symbol, underlying: text(item.underlying) || underlying.toUpperCase(),
      type: optionType as OptionSide, expiration: actualExpiration, strike,
      multiplier, settlement: "unknown", style: "unknown", currency: "USD",
      bid: nonnegative(item.bid), ask: nonnegative(item.ask), last: nonnegative(item.last),
      openInterest: nonnegative(item.open_interest), volume: nonnegative(item.volume),
      impliedVolatility: iv, ivField: mid !== null ? "greeks.mid_iv" : smv !== null ? "greeks.smv_vol" : null,
      greeks: g, origin: tradierOrigin(environment, capturedAt)
    }];
  });
}

export function normalizeTradierQuote(
  payload: unknown, symbol: string, environment: DataEnvironment = "sandbox",
  capturedAt: string | null = null
): UnderlyingQuote | null {
  const raw = record(record(payload).quotes).quote;
  const rows = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const q = rows.map(record).find(x => text(x.symbol).toUpperCase() === symbol.toUpperCase());
  if (!q) return null;
  return { symbol: symbol.toUpperCase(), last: nonnegative(q.last), bid: nonnegative(q.bid),
    ask: nonnegative(q.ask), currency: "USD", origin: tradierOrigin(environment, capturedAt) };
}

export function normalizeTradierBalances(
  payload: unknown, environment: DataEnvironment = "sandbox",
  capturedAt: string | null = null
): BrokerageBalance | null {
  const b = record(record(payload).balances);
  if (!Object.keys(b).length) return null;
  const margin = record(b.margin);
  return { broker: "tradier", accountId: null, currency: "USD",
    totalEquity: finite(b.total_equity), totalCash: finite(b.total_cash),
    optionBuyingPower: finite(b.option_buying_power) ?? finite(margin.option_buying_power),
    stockBuyingPower: finite(b.stock_buying_power) ?? finite(margin.stock_buying_power),
    openPnL: finite(b.open_pl), origin: tradierOrigin(environment, capturedAt) };
}

/** Read-only disconnected adapter. No fabricated pricing, margin or account data. */
export class TradierDisconnectedAdapter implements MarginBrokerAdapter {
  readonly id = "tradier" as const;
  readonly mode = "manual" as const;
  async getUnderlying(_symbol: string): Promise<UnderlyingQuote | null> { return null; }
  async getExpirations(_symbol: string): Promise<string[]> { return []; }
  async getOptionChain(_symbol: string, _expiration: string): Promise<ListedOption[]> { return []; }
  async getBalances(): Promise<BrokerageBalance | null> { return null; }
  async estimateMargin(option: ListedOption, contracts: number): Promise<MarginEstimate> {
    return { broker: "tradier", optionSymbol: option.optionSymbol,
      contracts: Number.isInteger(contracts) && contracts >= 0 ? contracts : 0,
      initialMargin: null, maintenanceMargin: null, stressMargin: null,
      currency: option.currency, methodology: "Not calculated without a validated margin model",
      status: "unavailable", assumptions: ["No Tradier account connection", "No broker margin confirmation"],
      origin: tradierOrigin("manual", null, "missing", "Margin estimate not available") };
  }
}
