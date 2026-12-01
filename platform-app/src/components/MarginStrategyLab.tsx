import { useState } from "react";
import { TradierDisconnectedAdapter } from "../margin/tradierAdapter";
import type { OptionSide } from "../margin/types";

const adapter = new TradierDisconnectedAdapter();
const frame: React.CSSProperties = { border: "1px solid #dfe5ec", borderRadius: 12, padding: 18, background: "#fff" };
const muted: React.CSSProperties = { color: "#607184", fontSize: 13 };
const input: React.CSSProperties = { width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #d1dce5", background: "#fff", color: "#223345" };
const field: React.CSSProperties = { display: "grid", gap: 6, color: "#34465d", fontWeight: 600, fontSize: 13 };
const empty = "Not available until Tradier or a manual source is connected";

export function MarginStrategyLab() {
  const [symbol, setSymbol] = useState("SPY");
  const [side, setSide] = useState<OptionSide>("put");
  const [capital, setCapital] = useState("100000");
  const [allocation, setAllocation] = useState("33.33");
  const [expiration, setExpiration] = useState("");
  const [strike, setStrike] = useState("");
  const budget = Number(capital) * Number(allocation) / 100;
  const validBudget = capital.trim() !== "" && allocation.trim() !== "" &&
    Number.isFinite(budget) && Number(capital) >= 0 &&
    Number(allocation) >= 0 && Number(allocation) <= 100;
  return <section className="panel wide" style={{ display: "grid", gap: 18 }}>
    <div>
      <span className="overline">OPTIONCRAFTED / PREMIUM / BROKER ADAPTER</span>
      <h2 style={{ marginBottom: 8 }}>Margin Strategy Lab</h2>
      <p style={muted}>Standalone workspace · Tradier first · Read-only foundation · No live connection</p>
    </div>
    <div style={{ ...frame, background: "#f6f9fc" }} role="status">
      <strong>Tradier: disconnected</strong>
      <p style={{ ...muted, marginBottom: 0 }}>Contract chains, Greeks, IV and account buying power are not loaded. All trading and broker margin estimates are disabled.</p>
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(270px, 1fr))", gap: 14 }}>
      <div style={{ ...frame, display: "grid", gap: 15, alignContent: "start" }}>
        <h3 style={{ margin: 0 }}>Trade configuration</h3>
        <label style={field}>Underlying
          <select value={symbol} onChange={e => setSymbol(e.target.value)} style={input}>
            <option value="SPY">SPY</option><option value="QQQ">QQQ</option><option value="SPX">SPX (contract rules pending)</option>
          </select>
        </label>
        <label style={field}>Short option
          <select value={side} onChange={e => setSide(e.target.value as OptionSide)} style={input}>
            <option value="put">Put</option><option value="call">Call</option>
          </select>
        </label>
        <label style={field}>Expiration (manual)
          <input type="date" value={expiration} onChange={e => setExpiration(e.target.value)} style={input}/>
        </label>
        <label style={field}>Strike (manual)
          <input type="number" step="0.5" min="0" value={strike} onChange={e => setStrike(e.target.value)} placeholder="Not selected" style={input}/>
        </label>
        <label style={field}>Capital (USD, illustrative user input)
          <input type="number" step="1000" min="0" value={capital} onChange={e => setCapital(e.target.value)} style={input}/>
        </label>
        <label style={field}>Maximum allocation (% of capital)
          <input type="number" min="0" max="100" step="0.01" value={allocation} onChange={e => setAllocation(e.target.value)} style={input}/>
        </label>
      </div>
      <div style={{ ...frame, display: "grid", gap: 13, alignContent: "start" }}>
        <h3 style={{ margin: 0 }}>Data readiness</h3>
        {[
          ["Broker", "Tradier / manual mode"],
          ["Option chain", "Not connected"],
          ["Implied volatility", "Missing (no estimation)"],
          ["Greeks", "Not connected"],
          ["Buying power", "Not connected"],
          ["Broker margin", "Not verified"],
          ["Stress margin", "Pending engine"],
          ["Position size", "Not computed"]
        ].map(([label, value]) => <div key={label} style={{ display: "flex", justifyContent: "space-between", gap: 12, borderBottom: "1px solid #edf1f5", paddingBottom: 7 }}>
          <span style={muted}>{label}</span><strong style={{ fontSize: 12, textAlign: "right", color: "#2b3f53" }}>{value}</strong>
        </div>)}
        <div style={{ ...frame, background: "#f7f9fc" }}>
          <span style={muted}>Maximum allocatable budget (not buying power)</span>
          <div style={{ fontSize: 23, fontWeight: 700, color: "#1d3958", paddingTop: 6 }}>
            {validBudget ? budget.toLocaleString("en-US", { style: "currency", currency: "USD" }) : "Invalid input"}
          </div>
          <p style={{ ...muted, marginBottom: 0 }}>A planning limit only. It does not determine permitted contracts or prevent margin calls.</p>
        </div>
      </div>
    </div>
    <div style={{ ...frame, display: "grid", gap: 8 }}>
      <h3 style={{ margin: 0 }}>Probability fan & risk monitor</h3>
      <p style={{ ...muted, marginBottom: 0 }}>{empty}. The future chart will compare implied distributions and historical seasonality without equating them.</p>
      <div style={{ minHeight: 100, display: "grid", placeItems: "center", border: "1px dashed #c9d5e0", borderRadius: 9, background: "#f8fafc", color: "#7a8998" }}>Waiting for verified prices, volatility and expiration</div>
    </div>
    <p style={{ ...muted, margin: 0 }}>Preview only. No account connection, no simulated live quotes, no order entry. Broker adapter: {adapter.id}; mode: {adapter.mode}.</p>
  </section>;
}
