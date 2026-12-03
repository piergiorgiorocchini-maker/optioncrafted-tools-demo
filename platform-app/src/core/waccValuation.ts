import {getMarketSnapshot} from "../data/marketDataStore";
import researchOverrides from "../data/waccResearchOverrides.json";
import {googleSheetsSecAnnualHistory} from "../data/googleSheetsSecFinancials";
import {verifiedFinancialProfile} from "../data/verifiedFinancials";
export type WaccInputs={
 ticker:string;
 company:string;
 forecastBaseYear?:number;
 source?:string;
 financialAsOf:string;
 marketAsOf:string;
 revenueTtm:number;
 revenuePriorTtm:number;
 fy26RevenueGrowth:number;
 ebitTtm:number;
 interestExpenseTtm:number;
 priorYearDebt:number;
 totalDebt:number;
 cash:number;
 shortTermInvestments:number;
 depreciation:number;
 capex:number;
 historicalNwcCashRelease:number;
 taxRate:number;
 dilutedShares:number;
 price:number;
 marketCap:number;
 beta:number;
 riskFreeRate:number;
 equityRiskPremium:number;
 terminalGrowth:number;
};

// Legacy research scenarios are data, not ticker-specific model logic.
const overrides=researchOverrides.records as WaccInputs[];
export function getWaccInputs(ticker:string,currency="USD"):WaccInputs|null {
 if(currency!=="USD")return null;
 const symbol=ticker.trim().toUpperCase();
 const override=overrides.find(r=>r.ticker===symbol);
 if(override)return override;
 if(verifiedFinancialProfile(symbol)!=="NON_FINANCIAL_CORPORATION")return null;
 const market=getMarketSnapshot().records.find(r=>r.ticker===symbol&&r.currency===currency);
 const history=googleSheetsSecAnnualHistory(symbol,currency),latest=history.at(-1),prior=history.at(-2);
 if(!market||!latest||!prior)return null;
 const fields=[latest.revenue,prior.revenue,latest.operatingIncome,latest.interestExpense,prior.totalDebt,latest.totalDebt,latest.cash,latest.shortTermInvestments,latest.depreciationAndAmortization,latest.capex,latest.dilutedShares,market.price,market.marketCap,market.beta];
 if(fields.some(x=>typeof x!=="number"||!Number.isFinite(x)))return null;
 const [revenue,priorRevenue,ebit,interest,priorDebt,debt,cash,investments,da,capex,shares,price,marketCap,beta]=fields as number[];
 if(revenue<=0||priorRevenue<=0||shares<=0||price<=0||marketCap<=0||beta<0||debt<0||priorDebt<0||interest<0||capex<0||cash<0||investments<0||(debt+priorDebt)<=0)return null;
 const m=(n:number)=>n/1e6;
 return {ticker:symbol,company:market.name,financialAsOf:latest.periodEnd,marketAsOf:market.priceDate??"N/D",revenueTtm:m(revenue),revenuePriorTtm:m(priorRevenue),fy26RevenueGrowth:revenue/priorRevenue-1,ebitTtm:m(ebit),interestExpenseTtm:m(interest),priorYearDebt:m(priorDebt),totalDebt:m(debt),cash:m(cash),shortTermInvestments:m(investments),depreciation:m(da),capex:m(capex),historicalNwcCashRelease:0,taxRate:0.21,dilutedShares:m(shares),price,marketCap:m(marketCap),beta,riskFreeRate:0.04,equityRiskPremium:0.055,terminalGrowth:0.025,forecastBaseYear:Number(latest.fiscalYear),source:"SEC annual financials; USD scenario defaults: tax 21%, risk-free 4%, ERP 5.5%, terminal growth 2.5%, forecast delta NWC zero"};
}
export const formatMillions=(value:number)=>"$"+new Intl.NumberFormat("en-US",{maximumFractionDigits:1}).format(value)+"m";
export const formatNumber=(value:number,digits=1)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:digits}).format(value);
export const formatPct=(value:number,digits=2)=>(value*100).toFixed(digits)+"%";
export const formatPrice=(value:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(value);

export function buildModel(input:WaccInputs){
 const revenueGrowth=input.revenueTtm/input.revenuePriorTtm-1;
 const ebitMargin=input.ebitTtm/input.revenueTtm;
 const depreciationRatio=input.depreciation/input.revenueTtm;
 const capexRatio=input.capex/input.revenueTtm;
 const costOfEquity=input.riskFreeRate+input.beta*input.equityRiskPremium;
 const costOfDebt=input.interestExpenseTtm/((input.priorYearDebt+input.totalDebt)/2);
 const afterTaxCostOfDebt=costOfDebt*(1-input.taxRate);
 const equityWeight=input.marketCap/(input.marketCap+input.totalDebt);
 const debtWeight=input.totalDebt/(input.marketCap+input.totalDebt);
 const wacc=equityWeight*costOfEquity+debtWeight*afterTaxCostOfDebt;
 const netDebt=input.totalDebt-input.cash-input.shortTermInvestments;
 const normalizedStartingFcff=input.ebitTtm*(1-input.taxRate)+input.depreciation-input.capex;
 let previousRevenue=input.revenueTtm;
 const projections=Array.from({length:5},(_,index)=>{
  const year=index+1;
  const growth=revenueGrowth+(input.terminalGrowth-revenueGrowth)*year/5;
  const revenue=previousRevenue*(1+growth);
  previousRevenue=revenue;
  const ebit=revenue*ebitMargin;
  const nopat=ebit*(1-input.taxRate);
  const depreciation=revenue*depreciationRatio;
  const capex=revenue*capexRatio;
  const deltaNwc=0;
  const fcff = nopat + depreciation - capex + deltaNwc;
  const discountFactor=1/Math.pow(1+wacc,year);
  return {year:(input.forecastBaseYear??Number(input.financialAsOf.slice(0,4)))+year,growth,revenue,ebitMargin,ebit,taxRate:input.taxRate,nopat,depreciation,capex,deltaNwc,fcff,discountFactor,pvFcff:fcff*discountFactor};
 });
 const finalFcff=projections[projections.length-1].fcff;
 const terminalValue=finalFcff*(1+input.terminalGrowth)/(wacc-input.terminalGrowth);
 const pvTerminal=terminalValue*projections[projections.length-1].discountFactor;
 const pvExplicit=projections.reduce((total,row)=>total+row.pvFcff,0);
 const enterpriseValue=pvExplicit+pvTerminal;
 const equityValue=enterpriseValue-netDebt;
 const fairValue=equityValue/input.dilutedShares;
 const waccCases=[wacc-0.005,wacc,wacc+0.005];
 const terminalCases=[0.03,0.035,input.terminalGrowth];
 const sensitivity=waccCases.map((scenarioWacc)=>terminalCases.map((growth)=>{
  const forecastPv=projections.reduce((total,row,index)=>total+row.fcff/Math.pow(1+scenarioWacc,index+1),0);
  if(scenarioWacc<=growth)return NaN;
  const terminalAtYear5=finalFcff*(1+growth)/(scenarioWacc-growth);
  const presentValue=terminalAtYear5/Math.pow(1+scenarioWacc,5);
  return (forecastPv+presentValue-netDebt)/input.dilutedShares;
 }));
 return {revenueGrowth,ebitMargin,depreciationRatio,capexRatio,costOfEquity,costOfDebt,afterTaxCostOfDebt,equityWeight,debtWeight,wacc,netDebt,normalizedStartingFcff,projections,terminalValue,pvTerminal,pvExplicit,enterpriseValue,equityValue,fairValue,upside:fairValue/input.price-1,terminalShare:pvTerminal/enterpriseValue,waccCases,terminalCases,sensitivity};
}


// The same underlying FCFF/WACC model powers both the worksheet and the
// published valuation bridge. Missing tickers never inherit Adobe assumptions.
export function getWaccValuation(ticker:string,currency:string="USD"){
 if(currency!=="USD")return null;
 const input=getWaccInputs(ticker,currency);
 if(!input||input.ticker.toUpperCase()!==ticker.toUpperCase())return null;
 if(!Number.isFinite(input.dilutedShares)||input.dilutedShares<=0)return null;
 const result=buildModel(input);
 if(!Number.isFinite(result.wacc)||result.wacc<=input.terminalGrowth)return null;
 if(!Number.isFinite(result.fairValue)||result.fairValue<=0)return null;
 return {value:result.fairValue,wacc:result.wacc,financialAsOf:input.financialAsOf,marketAsOf:input.marketAsOf,method:"FCFF discounted at WACC",quality:0.7};
}
