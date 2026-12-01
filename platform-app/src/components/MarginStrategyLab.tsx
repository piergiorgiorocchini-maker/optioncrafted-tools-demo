import { useMemo, useState, type CSSProperties } from "react";
import { TradierDisconnectedAdapter } from "../margin/tradierAdapter";
import type { OptionSide } from "../margin/types";

const adapter = new TradierDisconnectedAdapter();
const panel: CSSProperties = { border: "1px solid #dfe5ec", borderRadius: 12, padding: 18, background: "#fff" };
const muted: CSSProperties = { color: "#627389", fontSize: 13 };
const input: CSSProperties = { width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #cfdae7", background: "#fff", color: "#21344d", boxSizing: "border-box" };
const field: CSSProperties = { display: "grid", gap: 6, color: "#354961", fontWeight: 600, fontSize: 13 };
const money = (x: number) => Number.isFinite(x) ? x.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }) : "—";
const pct = (x: number) => Number.isFinite(x) ? (x * 100).toFixed(1) + "%" : "—";
const minMax = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const normCdf = (z: number) => {
  const x = Math.abs(z);
  const t = 1 / (1 + 0.2316419 * x);
  const a = 0.319381530 * t - 0.356563782 * t*t + 1.781477937 * t*t*t - 1.821255978 * t*t*t*t + 1.330274429 * t*t*t*t*t;
  const c = 1 - Math.exp(-x*x/2) / Math.sqrt(2*Math.PI) * a;
  return z >= 0 ? c : 1 - c;
};
const finitePositive = (v: string, fallback: number, min: number, max: number) => {
  if (v.trim() === "") return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? minMax(n, min, max) : fallback;
};
type Config = { spot: number; strike: number; premium: number; days: number; iv: number; capital: number; allocation: number; marginPerContract: number; stressDrop: number; lossBudget: number };
function payoffAtExpiry(spotAtExpiry: number, c: Config) {
  return (c.premium - Math.max(c.strike - spotAtExpiry, 0)) * 100;
}
function calculate(c: Config) {
  const budgetMargin = c.capital * c.allocation / 100;
  const budgetLoss = c.capital * c.lossBudget / 100;
  const stressPrice = c.spot * (1 - c.stressDrop / 100);
  const lossPerContract = Math.max(0, -payoffAtExpiry(stressPrice, c));
  const byMargin = Math.floor(budgetMargin / c.marginPerContract);
  const byStress = lossPerContract > 0 ? Math.floor(budgetLoss / lossPerContract) : Number.POSITIVE_INFINITY;
  const maxContracts = minMax(Math.min(byMargin, byStress), 0, 100000);
  const premiumTotal = maxContracts * c.premium * 100;
  const T = c.days / 365;
  const sigma = c.iv / 100;
  const z = (Math.log(c.strike / c.spot) + 0.5 * sigma*sigma*T) / (sigma*Math.sqrt(T));
  const probItm = normCdf(z);
  const breakEven = c.strike - c.premium;
  const zLoss = (Math.log(breakEven / c.spot) + 0.5 * sigma*sigma*T) / (sigma*Math.sqrt(T));
  const probLoss = breakEven > 0 ? normCdf(zLoss) : 0;
  return { budgetMargin, budgetLoss, stressPrice, lossPerContract, byMargin, byStress, maxContracts, premiumTotal, probItm, probLoss, breakEven };
}
function ProbabilityFan({ c }: { c: Config }) {
  const W = 680, H = 275, left = 44, right = 76, top = 14, bottom = 40;
  const T = c.days / 365, sigma = c.iv / 100;
  const f = (t: number, z: number) => c.spot * Math.exp(-0.5*sigma*sigma*t/365 + sigma*Math.sqrt(t/365)*z);
  const endValues = [-2.05, 2.05, -1.645, 1.645].map(z => f(c.days, z));
  const ymin = Math.min(c.strike, c.strike-c.premium, ...endValues, c.spot) * 0.96;
  const ymax = Math.max(c.strike, ...endValues, c.spot) * 1.04;
  const x = (t: number) => left + (W-left-right)*t/c.days;
  const y = (price: number) => top + (H-top-bottom)*(ymax-price)/(ymax-ymin);
  const line = (z: number) => Array.from({length: 49}, (_,i) => {
    const t = i*c.days/48;
    return (i===0?"M":"L") + x(t).toFixed(1) + "," + y(f(t,z)).toFixed(1);
  }).join(" ");
  const band = (zlo: number, zhi: number) => {
    const a=Array.from({length:49},(_,i) => {const t=i*c.days/48;return (i===0?"M":"L")+x(t).toFixed(1)+","+y(f(t,zhi)).toFixed(1)}).join(" ");
    const b=Array.from({length:49},(_,i) => {const t=(48-i)*c.days/48;return "L"+x(t).toFixed(1)+","+y(f(t,zlo)).toFixed(1)}).join(" ");
    return a+" "+b+" Z";
  };
  return <svg viewBox={`0 0 ${W} ${H}`} style={{ width:"100%", height:"auto", maxHeight:290 }} role="img" aria-label="Fan chart of hypothetical lognormal 10th to 90th and 25th to 75th percentiles, median, strike and breakeven at expiration">
    {Array.from({length:5},(_,i)=>{const v=ymin+(ymax-ymin)*i/4;return <g key={i}><line x1={left} x2={W-right} y1={y(v)} y2={y(v)} stroke="#dce4ec"/><text x={left-8} y={y(v)+4} fontSize={11} textAnchor="end" fill="#667a91">{v.toFixed(0)}</text></g>})}
    <path d={band(-1.645,1.645)} fill="#7aa6cb" fillOpacity=".18"/>
    <path d={band(-0.674,0.674)} fill="#427eaf" fillOpacity=".24"/>
    <path d={line(0)} fill="none" stroke="#1b5b91" strokeWidth={2.5}/>
    <line x1={left} x2={W-right} y1={y(c.strike)} y2={y(c.strike)} stroke="#a9772e" strokeWidth={1.6} strokeDasharray="6 4"/>
    <line x1={left} x2={W-right} y1={y(c.strike-c.premium)} y2={y(c.strike-c.premium)} stroke="#b65d57" strokeWidth={1.5} strokeDasharray="3 5"/>
    <text x={W-right+5} y={y(c.strike)+4} fill="#a9772e" fontSize={11}>Strike</text>
    <text x={W-right+5} y={y(c.strike-c.premium)+4} fill="#b65d57" fontSize={11}>B/E</text>
    <text x={left} y={H-12} fontSize={12} fill="#667a91">Today</text>
    <text x={W-right} y={H-12} textAnchor="end" fontSize={12} fill="#667a91">Expiry · {c.days} days</text>
  </svg>;
}
function Metric({ label, value, note }: {label: string; value: string; note?: string}) {
  return <div style={{ ...panel, background:"#f9fbfd", padding:15, minWidth:0 }}>
    <div style={{ ...muted, fontSize:12 }}>{label}</div><div style={{ fontSize:23, fontWeight:700, color:"#183d61", marginTop:5 }}>{value}</div>
    {note&&<div style={{ ...muted, fontSize:11, marginTop:5 }}>{note}</div>}
  </div>;
}

export function MarginStrategyLab() {
  const [demo, setDemo] = useState(true);
  const [symbol, setSymbol] = useState("SPY");
  const [side, setSide] = useState<OptionSide>("put");
  const [capital, setCapital] = useState("100000");
  const [spot, setSpot] = useState("600");
  const [strike, setStrike] = useState("540");
  const [premium, setPremium] = useState("6.5");
  const [days, setDays] = useState("30");
  const [iv, setIv] = useState("25");
  const [allocation, setAllocation] = useState("33.33");
  const [lossBudget, setLossBudget] = useState("10");
  const [marginPerContract, setMarginPerContract] = useState("11000");
  const [stressDrop, setStressDrop] = useState("20");
  const c = useMemo<Config>(() => ({
    spot: finitePositive(spot,600,1,1000000), strike:finitePositive(strike,540,1,1000000),
    premium:finitePositive(premium,6.5,0,10000), days:finitePositive(days,30,1,365),
    iv:finitePositive(iv,25,0.01,400), capital:finitePositive(capital,100000,1,1000000000),
    allocation:finitePositive(allocation,33.33,0,100), marginPerContract:finitePositive(marginPerContract,11000,1,1000000000),
    stressDrop:finitePositive(stressDrop,20,0,99), lossBudget:finitePositive(lossBudget,10,0,100)
  }),[spot,strike,premium,days,iv,capital,allocation,marginPerContract,stressDrop,lossBudget]);
  const r = useMemo(()=>calculate(c),[c]);
  const active = demo && symbol==="SPY" && side==="put";
  const setScenario = () => {setSymbol("SPY");setSide("put");setCapital("100000");setSpot("600");setStrike("540");setPremium("6.5");setDays("30");setIv("25");setAllocation("33.33");setLossBudget("10");setMarginPerContract("11000");setStressDrop("20");setDemo(true);};
  return <section className="panel wide" style={{ display:"grid", gap:18 }}>
    <div style={{ display:"flex", gap:12, justifyContent:"space-between", alignItems:"start", flexWrap:"wrap" }}>
      <div><span className="overline">OPTIONCRAFTED / PREMIUM / MARGIN STRATEGY LAB</span><h2 style={{ marginBottom:6 }}>Naked Options · Margin & Probability</h2><p style={muted}>Standalone preview · Tradier adapter prepared, not connected</p></div>
      <button type="button" onClick={()=>setScenario()} style={{...input,width:"auto",fontWeight:600,cursor:"pointer"}}>Reset demo scenario</button>
    </div>
    <div style={{ ...panel, background:"#eef5fb", borderColor:"#bfd4e8", display:"flex", flexWrap:"wrap", gap:16, alignItems:"center", justifyContent:"space-between" }}>
      <div><strong>ILLUSTRATIVE DEMO · NOT LIVE MARKET DATA</strong><p style={{...muted,marginBottom:0}}>SPY short put · fabricated bid premium, IV and margin requirement for interface testing only</p></div>
      <label style={{display:"flex",gap:8,alignItems:"center",fontWeight:600,fontSize:13}}><input type="checkbox" checked={demo} onChange={e=>setDemo(e.target.checked)}/> Enable example</label>
    </div>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit, minmax(270px, 1fr))",gap:14}}>
      <div style={{...panel,display:"grid",gap:13,alignContent:"start"}}>
        <h3 style={{margin:0}}>1 · Position setup</h3>
        <label style={field}>Underlying<select value={symbol} style={input} onChange={e=>setSymbol(e.target.value)}><option value="SPY">SPY · example</option><option value="QQQ">QQQ · no data</option><option value="SPX">SPX · no data</option></select></label>
        <label style={field}>Short option<select style={input} value={side} onChange={e=>setSide(e.target.value as OptionSide)}><option value="put">Naked put</option><option value="call">Naked call · not modeled yet</option></select></label>
        {([["SPY spot (USD)",spot,setSpot,1],["Put strike (USD)",strike,setStrike,1],["Option premium / share (USD)",premium,setPremium,0.01],["Days to expiry",days,setDays,1],["Implied volatility (%)",iv,setIv,0.1]] as const).map(([label,value,setter,step])=>
          <label key={label} style={field}>{label}<input type="number" step={step} style={input} value={value} onChange={e=>setter(e.target.value)} disabled={!active}/></label>
        )}
      </div>
      <div style={{...panel,display:"grid",gap:13,alignContent:"start"}}>
        <h3 style={{margin:0}}>2 · Capital & safety limits</h3>
        {([["Capital (USD)",capital,setCapital,1000],["Capital allocation cap (%)",allocation,setAllocation,0.1],["Illustrative margin / contract (USD)",marginPerContract,setMarginPerContract,100],["Stress: underlying falls (%)",stressDrop,setStressDrop,1],["Stress loss budget (% of capital)",lossBudget,setLossBudget,1]] as const).map(([label,value,setter,step])=>
          <label key={label} style={field}>{label}<input type="number" step={step} style={input} value={value} onChange={e=>setter(e.target.value)} disabled={!active}/></label>
        )}
        <p style={{...muted,margin:0}}>Margin per contract is a manual illustrative assumption, not a Tradier quote. The 1/3 allocation and stress-loss budget are investor rules, not broker policy.</p>
      </div>
    </div>
    {active ? <>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit, minmax(150px, 1fr))",gap:10}}>
        <Metric label="Maximum contracts" value={String(r.maxContracts)} note="Lower of margin and stress limits"/>
        <Metric label="Premium at expiry" value={money(r.premiumTotal)} note="If all options expire worthless"/>
        <Metric label="Margin budget" value={money(r.budgetMargin)} note="Allocated capital ceiling"/>
        <Metric label="Stress loss budget" value={money(r.budgetLoss)} note="Investor-defined loss ceiling"/>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit, minmax(270px, 1fr))",gap:14}}>
        <div style={{...panel,display:"grid",gap:10}}>
          <h3 style={{margin:0}}>3 · Probability fan</h3>
          <p style={{...muted,margin:0}}>Lognormal price distribution · constant hypothetical IV · zero drift</p>
          <ProbabilityFan c={c}/>
          <div style={{display:"flex",gap:14,flexWrap:"wrap",fontSize:12,color:"#516985"}}>
            <span>Light band: 10–90 percentile</span><span>Dark band: 25–75</span><span>Blue: median</span>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:10}}>
            <Metric label="Prob. below strike at expiry" value={pct(r.probItm)} note="Model risk-neutral, not assignment likelihood"/>
            <Metric label="Prob. expiry loss" value={pct(r.probLoss)} note="Below break-even · simplified model"/>
          </div>
        </div>
        <div style={{...panel,display:"grid",gap:12,alignContent:"start"}}>
          <h3 style={{margin:0}}>4 · Position & stress check</h3>
          {([
            ["Break-even",money(r.breakEven)],
            ["Max contracts / margin limit",String(r.byMargin)],
            ["Max contracts / stress limit",Number.isFinite(r.byStress)?String(r.byStress):"No binding loss"],
            ["Stress SPY price",money(r.stressPrice)],
            ["Stress loss / contract",money(r.lossPerContract)],
            ["Stress loss at max contracts",money(r.maxContracts*r.lossPerContract)],
            ["Illustrative margin at max contracts",money(r.maxContracts*c.marginPerContract)],
            ["Max loss for a short put",money(Math.max(0,(c.strike-c.premium)*100*r.maxContracts))]
          ] as const).map(([label,value])=><div key={label} style={{display:"flex",justifyContent:"space-between",gap:12,borderBottom:"1px solid #edf1f5",paddingBottom:8,fontSize:13}}><span style={muted}>{label}</span><strong style={{textAlign:"right",color:"#183d61"}}>{value}</strong></div>)}
          <div style={{background:"#fff9ee",border:"1px solid #ead3a5",padding:12,borderRadius:8,fontSize:12,color:"#825b20"}}>Stress loss is modeled at expiry for a single price shock. It does NOT include intraday mark-to-market, rising IV, dynamic broker margin or forced liquidation.</div>
        </div>
      </div>
    </> : <div style={{...panel,background:"#f8fafc",textAlign:"center",padding:30}}><h3>No calculated scenario</h3><p style={muted}>The demonstrative model supports SPY short puts only. Select the example or reset the inputs; other assets and short calls require contract-specific validation.</p></div>}
    <div style={{...panel,background:"#f7f9fc"}}>
      <h3 style={{marginTop:0}}>Tradier adapter status</h3><p style={{...muted,marginBottom:0}}>Broker: {adapter.id} · mode: {adapter.mode}. Live chain, IV, Greeks, account balances, actual broker margin, hedge pricing and order entry are disconnected. The example uses fixed contract multiplier 100 for SPY only. This preview is for interface and model review, not for investment decisions.</p>
    </div>
  </section>;
}
