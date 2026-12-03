import snapshot from "./universalFinancialSnapshot.json";
type Fact={value:number;source:string;sourceUrl:string;unit:string;reviewStatus:string;confidence:string};
type Entry={ticker:string;currency:string;classification:{name:string;instrumentType:string;valuationProfile:string;sector:string;status:string}|null;fundamental:{source:string;updatedAt:string|null;fiscalPeriod:string;confidence:string;revenueTtm:number|null;epsTtm:number|null;normalizedEps5y:number|null;freeCashFlowTtm:number|null;fcfPerShare:number|null;totalDebt:number|null;netDebt:number|null;bookValuePerShare:number|null;expectedEpsGrowth:number|null}|null;manualTtm:{ticker:string;currency:string;periodStart:string|null;periodEnd:string;fiscalYear:string;facts:Record<string,Fact>}|null};
const entries=new Map((snapshot.records as unknown as Entry[]).map(r=>[r.ticker,r]));
export function universalFinancialRecord(ticker:string,currency?:string){const row=entries.get(ticker.trim().toUpperCase());return row&&(!currency||row.currency===currency.trim().toUpperCase())?row:null;}
export function acceptedManualFcf(ticker:string,currency?:string){
 const row=universalFinancialRecord(ticker,currency),ttm=row?.manualTtm;if(!row||!ttm)return null;
 const v=(key:string)=>{const n=ttm.facts[key]?.value;return typeof n==="number"&&Number.isFinite(n)?n:null;};
 const cfo=v("cashFromOperations"),capex=v("capex");if(cfo===null||capex===null||capex<0)return null;
 const fcf=cfo-capex,reported=v("dilutedShares"),income=v("netIncome"),eps=v("epsDiluted");
 const implied=income!==null&&eps!==null&&income!==0&&eps!==0&&income/eps>0?income/eps:null;
 const shares=reported!==null&&reported>0?reported:implied;
 return {perShare:shares!==null?fcf/shares:null,annualAmount:null,ttmAmount:fcf,currency:row.currency,periodEnd:ttm.periodEnd,basis:"Accepted manual TTM · "+(reported!==null&&reported>0?"reported diluted shares":implied!==null?"implied shares (net income / diluted EPS)":"share denominator unavailable"),warning:"Operationally accepted Google Sheets facts; not independently SEC reconciled. Implied shares are indicative and require matching income/EPS basis.",sourceUrl:ttm.facts.cashFromOperations?.sourceUrl||null};
}
