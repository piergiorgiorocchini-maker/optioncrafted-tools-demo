import {buildModel,getWaccInputs,formatMillions,formatNumber,formatPct,formatPrice} from "../core/waccValuation";
export function WaccResearchPanel({ticker}:{ticker:string}){
 const input=getWaccInputs(ticker);
 if(!input)return <section className="wacc-no-data" aria-label="WACC model data status"><div><span className="wacc-eyebrow">DCF ENGINE / WACC</span><h3>WACC valuation</h3></div><span className="wacc-no-data-badge">No data</span><p>Verified FCFF, capital structure and discount-rate inputs are not yet available for {ticker.toUpperCase()}.</p></section>;

 const model=buildModel(input);
 if(!Number.isFinite(model.fairValue)||model.fairValue<=0||model.wacc<=input.terminalGrowth)return <section className="wacc-no-data">Invalid valuation assumptions: WACC must exceed terminal growth and equity value must be positive.</section>;
 const metricRows=[
  ["Revenue base",formatMillions(input.revenueTtm),"Prior period",formatMillions(input.revenuePriorTtm)],
  ["Base revenue growth",formatPct(model.revenueGrowth),"Growth input",formatPct(input.fy26RevenueGrowth)],
  ["Operating income · base",formatMillions(input.ebitTtm),"EBIT margin · base",formatPct(model.ebitMargin,1)],
  ["Tax rate",formatPct(input.taxRate,1),"Diluted shares",formatNumber(input.dilutedShares,0)+"m"],
  ["D&A · base",formatMillions(input.depreciation),"CapEx · base",formatMillions(input.capex)],
  ["Historical NWC cash release",formatMillions(input.historicalNwcCashRelease),"Forecast ΔNWC assumption","$0m / year"],
  ["Cash + short-term investments",formatMillions(input.cash+input.shortTermInvestments),"Total debt",formatMillions(input.totalDebt)],
  ["Net debt · leases excluded",formatMillions(model.netDebt),"Market capitalization",formatMillions(input.marketCap)],
  ["Reference share price",formatPrice(input.price),"Market snapshot",input.marketAsOf],
  ["Levered beta · 5Y monthly",formatNumber(input.beta,2),"Risk-free rate · 10Y",formatPct(input.riskFreeRate)],
  ["Equity risk premium",formatPct(input.equityRiskPremium),"Cost of debt · pre-tax",formatPct(model.costOfDebt)],
  ["Cost of equity · CAPM",formatPct(model.costOfEquity),"Cost of debt · after-tax",formatPct(model.afterTaxCostOfDebt)],
  ["Equity / debt weights",formatPct(model.equityWeight,1)+" / "+formatPct(model.debtWeight,1),"Terminal growth",formatPct(input.terminalGrowth,1)]
 ];
 const sourceLinks=[{label:"SEC EDGAR",url:"https://www.sec.gov/edgar/search/"},{label:"Model methodology",url:"https://github.com/piergiorgiorocchini-maker/optioncrafted-tools-demo/blob/main/docs/UNIVERSAL_FINANCIAL_DATA_ARCHITECTURE_2026-12-03.txt"}];

 return <section className="wacc-worksheet" aria-label="WACC discounted cash flow worksheet">
  <section className="wacc-overview">
   
   <div className="wacc-output-grid">
    <article className="wacc-fair-value"><span>Intrinsic Value / Share</span><strong>{formatPrice(model.fairValue)}</strong><small>{formatPct(model.upside,1)} vs. reference price {formatPrice(input.price)}</small></article>
    <article><span>Terminal value · forecast end</span><strong>{formatMillions(model.terminalValue)}</strong></article>
    <article><span>Enterprise value</span><strong>{formatMillions(model.enterpriseValue)}</strong></article>
    <article><span>Equity value</span><strong>{formatMillions(model.equityValue)}</strong><small>EV less net debt</small></article>

   </div>
  </section>
  <section className="wacc-panel wacc-sensitivity-panel">
   <div className="wacc-section-title"><div><span className="wacc-eyebrow">SENSITIVITY ANALYSIS</span></div></div>
   <div className="wacc-table-scroll"><table className="wacc-sensitivity-table"><thead><tr><th>WACC \ terminal growth</th>{model.terminalCases.map(growth=><th key={growth}>{formatPct(growth,1)}</th>)}</tr></thead><tbody>{model.waccCases.map((scenarioWacc,rowIndex)=><tr key={scenarioWacc}><th>{formatPct(scenarioWacc)}</th>{model.sensitivity[rowIndex].map((value,columnIndex)=><td className={rowIndex===1&&columnIndex===2?"wacc-base-case":""} key={columnIndex}>{Number.isFinite(value)?formatPrice(value):"N/A"}</td>)}</tr>)}</tbody></table></div>
   <p className="wacc-note">Only the discount rate and terminal growth change in this matrix. The explicit revenue path, operating margins, net debt and diluted share count remain fixed.</p>
  </section>
  <header className="wacc-panel wacc-heading">
   <div><span className="wacc-eyebrow">{input.company.toUpperCase()} · DISCOUNTED CASH FLOW</span><h3>WACC valuation worksheet</h3><p>Enterprise cash flows discounted at the weighted average cost of capital, then bridged to equity value per diluted share.</p></div>
   <div className="wacc-status"><span>DOCUMENTED INPUTS</span><small>Financials through {input.financialAsOf} · market snapshot {input.marketAsOf}</small></div>
  </header>
  <div className="wacc-kpis">
   <article><span>Cost of equity · CAPM</span><strong>{formatPct(model.costOfEquity)}</strong><small>Risk-free + beta × ERP</small></article>
   <article className="wacc-kpi-primary"><span>WACC · working rate</span><strong>{formatPct(model.wacc)}</strong><small>Market-value weights · after-tax debt cost</small></article>
   <article><span>Terminal growth</span><strong>{formatPct(input.terminalGrowth,1)}</strong><small>Long-run scenario assumption</small></article>
   <article><span>Normalized TTM FCFF</span><strong>{formatMillions(model.normalizedStartingFcff)}</strong><small>Forecast NWC normalized to zero</small></article>
  </div>
  <section className="wacc-panel wacc-bridge-details">
   <div className="wacc-section-title"><div><span className="wacc-eyebrow">VALUATION BRIDGE</span><h4>Enterprise value to equity value</h4></div></div>
   <div className="wacc-bridge-table"><div><span>PV explicit FCFF</span><strong>{formatMillions(model.pvExplicit)}</strong></div><div><span>PV terminal value</span><strong>{formatMillions(model.pvTerminal)}</strong></div><div><span>Net debt · excluding leases</span><strong>−{formatMillions(model.netDebt)}</strong></div><div><span>Diluted shares</span><strong>{formatNumber(input.dilutedShares,0)}m</strong></div><div><span>PV terminal value / EV</span><strong>{formatPct(model.terminalShare,1)}</strong></div></div>
  </section>
  <section className="wacc-panel">
   <div className="wacc-section-title"><div><span className="wacc-eyebrow">MODEL INPUTS</span><h4>Financial, capital and market assumptions</h4></div><span className="wacc-period">USD millions except per-share data and rates</span></div>
   <div className="wacc-table-scroll"><table className="wacc-input-table"><tbody>{metricRows.map((row,index)=><tr key={index}><th>{row[0]}</th><td>{row[1]}</td><th>{row[2]}</th><td>{row[3]}</td></tr>)}</tbody></table></div>
   <p className="wacc-note">{input.source??"Documented research scenario."} Forecast ΔNWC is normalized to zero. Rates are scenario assumptions, not necessarily current market observations.</p>
  </section>
  <section className="wacc-panel">
   <div className="wacc-section-title"><div><span className="wacc-eyebrow">EXPLICIT FORECAST · 5 YEARS</span><h4>Revenue fade and FCFF build</h4></div><span className="wacc-period">Growth fades linearly from TTM to terminal growth</span></div>
   <div className="wacc-table-scroll"><table className="wacc-forecast-table"><thead><tr><th>Fiscal year</th><th>Revenue growth</th><th>Revenue</th><th>EBIT margin</th><th>EBIT</th><th>Tax rate</th><th>NOPAT</th><th>D&amp;A</th><th>CapEx</th><th>ΔNWC</th><th>FCFF</th><th>Discount factor</th><th>PV of FCFF</th></tr></thead><tbody>{model.projections.map(row=><tr key={row.year}><th>FY{row.year}</th><td>{formatPct(row.growth)}</td><td>{formatNumber(row.revenue)}</td><td>{formatPct(row.ebitMargin,1)}</td><td>{formatNumber(row.ebit)}</td><td>{formatPct(row.taxRate,1)}</td><td>{formatNumber(row.nopat)}</td><td>{formatNumber(row.depreciation)}</td><td>{formatNumber(row.capex)}</td><td>—</td><td><strong>{formatNumber(row.fcff)}</strong></td><td>{formatPct(row.discountFactor,1)}</td><td><strong>{formatNumber(row.pvFcff)}</strong></td></tr>)}</tbody><tfoot><tr><th>Financial base</th><td>{formatPct(model.revenueGrowth)}</td><td>{formatNumber(input.revenueTtm)}</td><td>{formatPct(model.ebitMargin,1)}</td><td>{formatNumber(input.ebitTtm)}</td><td>{formatPct(input.taxRate,1)}</td><td>{formatNumber(input.ebitTtm*(1-input.taxRate))}</td><td>{formatNumber(input.depreciation)}</td><td>{formatNumber(input.capex)}</td><td>{formatMillions(input.historicalNwcCashRelease)} historical</td><td><strong>{formatNumber(model.normalizedStartingFcff)}</strong></td><td>—</td><td>—</td></tr></tfoot></table></div>
   <p className="wacc-formula-note">FCFF = EBIT × (1 − tax) + D&amp;A − CapEx + ΔNWC. EBIT margin, D&amp;A/revenue and CapEx/revenue stay at TTM levels; share-based compensation remains an operating expense.</p>
  </section>
  <footer className="wacc-sources"><strong>Sources and dates</strong><span>Official filings supply the financial statements; public market and macro references supply beta, price, rates and terminal-growth proxy.</span><div>{sourceLinks.map(source=><a href={source.url} key={source.label} target="_blank" rel="noreferrer">{source.label} ↗</a>)}</div></footer>
 </section>;
}
