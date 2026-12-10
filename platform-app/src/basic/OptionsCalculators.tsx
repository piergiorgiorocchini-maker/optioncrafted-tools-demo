import {useEffect,useState} from "react";
import {CartesianGrid,Line,LineChart,ReferenceLine,ResponsiveContainer,Tooltip,XAxis,YAxis} from "recharts";
import {coveredCallModel,cspModel,scenarioPoints} from "../core/optionsModels";
import type {BasicPutPreset} from "./pilot";
import "../components/basic-workspace.css";

export type BasicTool = "csp" | "covered-call";
type Inputs = {price:number;strike:number;premium:number;contracts:number;dte:number;basis:number;periodDividend:number};
const dollars = new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"});
const money = (value:number) => dollars.format(value);
function example(tool:BasicTool,preset?:BasicPutPreset):Inputs {
  const price=Math.round(60+Math.random()*90);
  const call=tool==="covered-call";
  return {price,strike:Math.round(price*(call?1.08:0.95)),premium:Number((price*.025).toFixed(2)),
    contracts:1,dte:30,basis:price,periodDividend:0,...preset};
}

export function OptionsCalculators({tool,preset,onRecalculation,newsletterUrl}:{
  tool:BasicTool;preset?:BasicPutPreset;onRecalculation?:()=>void;newsletterUrl?:string;
}) {
  const [values,setValues]=useState(()=>example(tool,preset));
  const [edited,setEdited]=useState(false);
  const isPut=tool==="csp";
  const {price,basis,strike,premium,contracts,dte,periodDividend}=values;
  const valid=Number.isInteger(contracts)&&contracts>0&&Number.isInteger(dte)&&dte>0;
  const put=isPut&&valid?cspModel(price,strike,premium,contracts,dte):null;
  const call=!isPut&&valid?coveredCallModel(price,basis,strike,premium,contracts,dte,periodDividend):null;
  const result=put??call;
  const changed=!!preset&&(["price","strike","premium","contracts","dte"] as const).some(key=>values[key]!==preset[key]);
  const pilotEdited=!!onRecalculation&&!!put&&edited&&changed;
  useEffect(()=>{
    if(!pilotEdited||!onRecalculation) return;
    const timer=window.setTimeout(onRecalculation,450);
    return ()=>window.clearTimeout(timer);
  },[pilotEdited,onRecalculation,values]);
  const fields:[keyof Inputs,string][]=[["price","Underlying price"]];
  if(!isPut) fields.push(["basis","Share cost basis"],["periodDividend","Dividend / share during holding period"]);
  fields.push(["strike","Strike"],["premium","Premium / share"],["contracts","Contracts"],["dte","Days to expiration"]);
  const rows=result?scenarioPoints(price,[strike],result.profit).map(row=>({x:row.price,y:row.payoff})):[];
  return <section className="basic-workspace panel wide">
    <span className="overline">MANUAL CALCULATOR · EDUCATIONAL SIMULATION</span>
    <h2>{isPut?"Cash-Secured Put":"Covered Call"}</h2>
    {preset&&<p><strong>From the Cash-Secured Put article.</strong> The example uses about 3.5 months (106 days).</p>}
    <p>Use the simulated example or enter your own numbers. Results exclude fees and taxes; no live market data is used.</p>
    <div className="basic-input-grid">{fields.map(([key,label])=><label key={key}>{label}
      <input type="number" step={key==="contracts"||key==="dte"?1:0.01}
        value={Number.isFinite(values[key])?values[key]:""}
        onChange={event=>{const value=event.target.value;setEdited(true);
          setValues(previous=>({...previous,[key]:value===""?NaN:Number(value)}));}}/>
    </label>)}</div>
    <button className="basic-action" type="button" onClick={()=>{setEdited(false);setValues(example(tool,preset));}}>
      {preset?"Reset article example":"New simulated example"}
    </button>
    <div className="basic-result" aria-live="polite">
      <small>Calculated break-even</small><strong>{result?money(result.breakeven):"—"}</strong>
      {put&&<>
        <p><b>If assigned:</b> buy {put.shares.toLocaleString("en-US")} shares at {money(strike)} per share.
          Net cost after premium: <b>{money(put.breakeven)} per share</b>.</p>
        <p>Cash collateral {money(put.capital)} · Premium received {money(put.totalPremium)}</p>
        <details><summary>Downside if the shares fall</summary>
          <p>Assignment itself is not a realized loss. Below the net cost, the shares are worth less than you paid after the premium.
            If the share price falls to zero, the modeled loss is {money(put.maxLoss)}, before fees and taxes.</p>
        </details>
      </>}
      {call&&<p>Premium received {money(call.premiumTotal)} · {call.maxProfit<0?"Best modeled result":"Maximum profit"} {money(call.maxProfit)}</p>}
    </div>
    <div className="basic-chart">{rows.length?
      <ResponsiveContainer width="100%" height={280}><LineChart data={rows}><CartesianGrid strokeDasharray="3 3"/>
        <XAxis dataKey="x"/><YAxis/><Tooltip/><ReferenceLine y={0} stroke="#8392a5"/>
        <Line type="linear" dataKey="y" name="Expiration P/L" stroke="#214b76" strokeWidth={2} dot={false}/>
      </LineChart></ResponsiveContainer>:<p>Enter valid inputs to calculate the scenario.</p>}
    </div>
    {edited&&result&&newsletterUrl&&<aside aria-label="Quarterly newsletter">
      <p><a href={newsletterUrl}>Explore the free quarterly newsletter</a></p>
    </aside>}
  </section>;
}
