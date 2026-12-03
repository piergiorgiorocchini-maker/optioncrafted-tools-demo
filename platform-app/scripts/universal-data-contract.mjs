// Canonical Sheets export, phase 1. Input rows use the live header names.
const key=v=>String(v??"").trim().toUpperCase();
const str=v=>typeof v==="string"?v.trim():"";
const num=v=>typeof v==="number"&&Number.isFinite(v)?v:null;
const date=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}/.test(v)?v.slice(0,10):typeof v==="number"&&v>20000&&v<100000?new Date(Math.round((v-25569)*86400000)).toISOString().slice(0,10):null;
function table(rows,required){if(!Array.isArray(rows)||!rows.length)throw Error("Empty source table");const header=rows[0];for(const k of required)if(!header.includes(k))throw Error("Missing header: "+k);return rows.slice(1).map(row=>Object.fromEntries(header.map((h,i)=>[h,row[i]??null])));}
function unique(rows,field){const map=new Map();for(const r of rows){const k=key(r[field]);if(!k)continue;if(map.has(k))throw Error("Duplicate "+field+": "+k);map.set(k,r);}return map;}
export function buildUniversalSnapshot(tables){
 const assets=unique(table(tables.assets,["Ticker Ordinato","Currency"]),"Ticker Ordinato");
 const classifications=unique(table(tables.classifications,["Ticker","Instrument Type","Internal Valuation Profile"]),"Ticker");
 const fundamentals=unique(table(tables.fundamentals,["Ticker","Currency","EPS TTM","Free Cash Flow TTM"]),"Ticker");
 const manual=table(tables.manual,["Ticker","Metric ID","Period Type","Period End","Value","Scale","Currency","Review Status","Import Status"]);
 const metrics=["revenue","netIncome","operatingIncome","cashFromOperations","capex","epsDiluted","grossProfit","costOfRevenue","depreciationAndAmortization","interestExpense","dilutedShares","cash","currentAssets","currentLiabilities","inventory","totalAssets","totalLiabilities","equity","longTermDebt","shortTermDebt"];
 const groups=new Map();
 for(const r of manual){
  const symbol=key(r.Ticker),currency=key(r.Currency),metric=str(r["Metric ID"]),end=date(r["Period End"]),start=date(r["Period Start"]);
  if(!assets.has(symbol)||!currency||!metrics.includes(metric)||!end||key(r["Period Type"])!=="TTM"||key(r["Review Status"])!=="VERIFIED"||!["READY","IMPORTED","SKIPPED_SEC_PRESENT"].includes(key(r["Import Status"])))continue;
  const raw=num(r.Value),scale=Number(r.Scale);if(raw===null||![1,1000,1000000].includes(scale))continue;
  const groupKey=[symbol,currency,start,end].join("|");let g=groups.get(groupKey);if(!g){g={ticker:symbol,currency,periodStart:start,periodEnd:end,fiscalYear:String(r["Fiscal Year"]??""),facts:{}};groups.set(groupKey,g);}
  const fact={value:raw*scale,source:str(r.Source),sourceUrl:str(r["Source URL"]),unit:str(r.Unit),reviewStatus:"OPERATIONALLY_ACCEPTED",confidence:"Medium"};
  if(g.facts[metric]&&g.facts[metric].value!==fact.value)throw Error("Conflicting manual fact: "+groupKey+" "+metric);g.facts[metric]=fact;
 }
 const records=[];
 for(const [ticker,a] of assets){
  const c=classifications.get(ticker),f=fundamentals.get(ticker),currency=key(a.Currency)||key(f?.Currency);
  const classification=c?{name:str(c["Asset Name (from Assets)"]),instrumentType:key(c["Instrument Type"]),valuationProfile:key(c["Internal Valuation Profile"]),sector:str(c["Provider Sector (Reference)"]),status:key(c["Classification Verification Status"]),identifierType:str(c["Identifier Type"]),identifier:String(c.Identifier??""),exchange:str(c["Exchange / MIC"])}:null;
  const sameCurrency=f&&currency&&key(f.Currency)===currency;
  const fundamental=sameCurrency&&str(f["Primary Source"])&&!/^Seeded from Assets$/i.test(str(f["Primary Source"]))?{source:str(f["Primary Source"]),updatedAt:date(f["Fundamentals Updated"]),fiscalPeriod:str(f["Fiscal Period"]),confidence:str(f["Data Confidence"])||"Unspecified",revenueTtm:num(f["Revenue TTM"]),epsTtm:num(f["EPS TTM"]),normalizedEps5y:num(f["Normalized EPS 5Y"]),freeCashFlowTtm:num(f["Free Cash Flow TTM"]),fcfPerShare:num(f["FCF per Share"]),totalDebt:num(f["Total Debt"]),netDebt:num(f["Net Debt"]),bookValuePerShare:num(f["Book Value per Share"]),expectedEpsGrowth:num(f["Expected EPS Growth 5Y"])}:null;
  const matching=[...groups.values()].filter(g=>g.ticker===ticker&&g.currency===currency).sort((a,b)=>a.periodEnd.localeCompare(b.periodEnd));
  records.push({ticker,currency,classification,fundamental,manualTtm:matching.at(-1)??null});
 }
 if(!records.length)throw Error("Empty universe");return {schemaVersion:1,source:"Google Sheets master / operationally accepted manual facts",records};
}
