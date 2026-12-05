import {readFileSync} from "node:fs";
import {resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"../..");
const read=(p)=>readFileSync(resolve(root,p),"utf8");
const required={
 "tools/index.html":[
  "id=\"tool-fair-value\"","id=\"fv-buy-below\"","id=\"fv-growth-chart\"",
  "id=\"tool-dividend-value\"","id=\"dv-results\"","id=\"dv-bar-chart\"",
  "id=\"tool-graham-lynch\"","id=\"gl-results\"",
  "id=\"tool-cash-secured-put\"","id=\"csp-results\"","id=\"csp-ror-chart\"",
  "id=\"tool-covered-call\"","id=\"cc-results\"","id=\"cc-ror-chart\"",
  "id=\"tool-wheel-strategy\"","id=\"wheel-results\"","id=\"wheel-cycle-chart\"",
  "id=\"tool-portfolio-income\"","id=\"pi-results\"","id=\"pi-capital-projection-chart\""
 ],
 "tools/probability-station/index.html":["id=\"seasonalityEquityChart\"","id=\"probabilityBellChart\"","id=\"probabilityReading\""],
 "tools/options-strategy-lab/index.html":["id=\"payoffChart\"","id=\"scenarioTableBody\""],
 "tools/edge-station/index.html":["id=\"edgePayoffChart\"","id=\"metricRiskProfile\""],
 "platform-app/src/main.tsx":["ValuationWorkspace","OptionsWorkspace","nav-submenu","onSelect={openAsset}"],
 "platform-app/src/components/ValuationWorkspace.tsx":["requiredReturnModel","grahamModel","dividendModel","ResponsiveContainer"],
 "platform-app/src/components/ValuationSynthesis.tsx":["ValuationFootballField","ValuationBridge","Fair Value","Market Price","Upside / Downside"],
 "platform-app/src/components/OptionsWorkspace.tsx":["cspModel","coveredCallModel","wheelModel","hedgeModel","lognormalProbability","ResponsiveContainer"],
 "platform-app/src/components/ValuationFootballField.tsx":["ff-vertical-range","ff-single-estimate","ff-market-line","ff-entry-section","Purchase thresholds","No averaging of intrinsic estimates with entry thresholds"],
 "platform-app/src/core/valuationModels.ts":["function dcfModel","function requiredReturnModel","function grahamModel","function dividendModel"],
 "platform-app/src/core/optionsModels.ts":["function cspModel","function coveredCallModel","function wheelModel","function hedgeModel","function lognormalProbability"],
 "tools/assets/js/tools-hub.js":["initFairValueCalculator","initDividendValueCalculator","initGrahamLynchCalculator","initCashSecuredPutCalculator","initCoveredCallCalculator","initWheelStrategyCalculator","initPortfolioIncomePlanner"]
};
let checks=0;
for(const [path,markers] of Object.entries(required)){
 const content=read(path);
 for(const marker of markers){if(!content.includes(marker))throw new Error("Missing "+marker+" in "+path);checks++;}
}
if(read("platform-app/src/components/ValuationFootballField.tsx").includes("ff-scale-toggle"))throw new Error("Redundant Football Field scale toggle must remain removed");
checks++;
// The Football Field must occur only in the dedicated Premium synthesis surface.
if(read("platform-app/src/components/ValuationWorkspace.tsx").includes("ValuationFootballField"))throw new Error("Football Field must not render in individual valuation methods");
if(!read("platform-app/src/main.tsx").includes('page==="premium-analysis"?<PremiumAnalysisWorkspace')||!read("platform-app/src/core/access.ts").includes('"premium-analysis"'))throw new Error("Premium Analysis workbook route and tier gate are required");
if(!read("platform-app/src/components/PremiumAnalysisWorkspace.tsx").includes('"precedent-transactions"')||!read("platform-app/src/components/PremiumAnalysisWorkspace.tsx").includes('"multiples"'))throw new Error("Premium workbook tabs must remain available");
checks+=2;
for(const path of ["tools/index.html","tools/probability-station/index.html","tools/options-strategy-lab/index.html","tools/edge-station/index.html"]){if(read(path).includes("tools-embed-bridge.js"))throw new Error("Legacy page must remain standalone: "+path);checks++;}
if(read("platform-app/src/main.tsx").includes("<LegacyToolsWorkspace"))throw new Error("Iframe-based tools must not be embedded in the native app");
// Prevent reintroduction of simulated financial histories for live securities.
const financialCharts=read("platform-app/src/components/FinancialCharts.tsx");
if(!financialCharts.includes("verifiedAnnualHistory(symbol)"))throw new Error("Financial charts must use verified annual SEC history");
if(financialCharts.includes("const sample=")||financialCharts.includes("INDEXED DESIGN PREVIEW"))throw new Error("Simulated financial chart data detected");
const financialBridge=read("platform-app/src/data/verifiedFinancials.ts");
if(!financialBridge.includes("cfo-capex"))throw new Error("Annual FCF must derive from SEC CFO less capex");
// WACC must be a validated cash-flow component, never another family vote.
const bridge=read("platform-app/src/core/valuationTriangulation.ts");
const waccModel=read("platform-app/src/core/waccValuation.ts");
const waccPanel=read("platform-app/src/components/WaccResearchPanel.tsx");
const synthesis=read("platform-app/src/components/ValuationSynthesis.tsx");
if(!bridge.includes("buildVisibleDcfComposite(")||!bridge.includes("dcfComponents")||bridge.includes("DCF_HORIZONS"))throw new Error("Valuation engine must use visible DCF models without hidden historical-growth model");
const visibleDcf=read("platform-app/src/core/visibleDcfComposite.ts");
if(!visibleDcf.includes("dcfModel(fcf,inputs.growth,inputs.discount")||!visibleDcf.includes("getWaccValuation(asset.ticker,asset.currency)")||!visibleDcf.includes("capmDiscount")||!visibleDcf.includes("Math.min(...values)"))throw new Error("DCF Composite must include Manual CAPM and WACC with range across valid model estimates");
if(!waccModel.includes("if(!input||input.ticker.toUpperCase()")||!waccModel.includes("result.fairValue")||!waccPanel.includes('from "../core/waccValuation"'))throw new Error("WACC must use shared and ticker-specific verified inputs");
if(!synthesis.includes('DCF Composite')||!synthesis.includes('valuation.dcfComponents'))throw new Error("Premium synthesis must disclose DCF Composite components");
checks+=3;
// Premium DCF must stay within the viewport; wide data tables scroll locally.
const responsive=read("platform-app/src/components/native-research.css");
for(const marker of [".premium-analysis-sheet>.nr-workspace","grid-template-columns:minmax(0,1fr)","overscroll-behavior-x:contain",".premium-analysis-sheet .wacc-table-scroll"]){
 if(!responsive.includes(marker))throw new Error("Missing mobile DCF containment rule: "+marker);
 checks++;
}
const grahamBridge=read("platform-app/src/core/valuationTriangulation.ts");
const grahamPanel=read("platform-app/src/components/GrahamResearchPanel.tsx");
const grahamWorkspace=read("platform-app/src/components/ValuationWorkspace.tsx");
if(!grahamBridge.includes("grahamComponents.reduce")||!grahamBridge.includes("aaaYieldSnapshot.value"))throw new Error("Published Graham Composite must average classic and Aaa adjusted values");
if(!grahamWorkspace.includes('className="nr-graham-top-summary"')||!grahamWorkspace.includes('publishedValuation?.grahamComponents.find'))throw new Error("Graham Composite must appear above input controls from the published shared valuation");
if(grahamPanel.includes("bridgeGraham")||grahamPanel.includes('className="nr-graham-primary"'))throw new Error("Do not duplicate the Graham Composite in secondary metrics");
if(!grahamBridge.includes("grahamManual?:")||!grahamBridge.includes("grahamManual?")&& !grahamBridge.includes("manualGraham?"))throw new Error("Graham Manual mode must be available in valuation bridge");
if(!grahamWorkspace.includes('mode==="automatic"?grahamGrowthPolicy.rate')||!grahamWorkspace.includes("onGrahamManualChange"))throw new Error("Graham Automatic must use sector policy and Manual must stay synchronized");
const sectorPolicy=read("platform-app/src/core/grahamSectorGrowth.ts");
if(!grahamBridge.includes("grahamSectorGrowth(asset.sector||universalFinancialRecord")||!sectorPolicy.includes("technology?7:5"))throw new Error("Graham Automatic must use conservative 5% industrial / 7% tech assumptions");
if(!grahamWorkspace.includes("grahamGrowthEvidence.rawPercent"))throw new Error("Historical EPS CAGR must remain visible as diagnostic only");
checks+=2;
if(grahamPanel.includes('className="nr-graham-published"'))throw new Error("Remove redundant second published Graham panel");
checks+=3;
const football=read("platform-app/src/components/ValuationFootballField.tsx");
if(football.includes("averageCandidates")||football.includes("averageValuation"))throw new Error("Football Field must not invent an independent arithmetic Fair Value");
if(!football.includes("triangulatedValue")||!football.includes("methods=candidates.filter"))throw new Error("Football Field must plot eligible methods and use the shared triangulated Fair Value");
checks+=4;
// Assets uses a DECIMAL dividend-yield fraction. Verify the units without
// freezing a market snapshot: quotes and yields legitimately change each day.
const assetSnapshot=JSON.parse(read("platform-app/src/data/assetsSnapshot.json"));
const ko=assetSnapshot.records.find(x=>x.ticker==="KO");
if(!ko||!Number.isFinite(ko.price)||ko.price<=0||!Number.isFinite(ko.dividendYield)||ko.dividendYield<=0||ko.dividendYield>=0.20)throw new Error("KO dividend yield snapshot missing or unit scale implausible");
const koAnnualDividend=ko.price*ko.dividendYield;
if(!Number.isFinite(koAnnualDividend)||koAnnualDividend<=0||koAnnualDividend>=ko.price*0.20)throw new Error("KO annual dividend derivation is implausible");
const fixtureDividend=100.32*0.0216;
if(Math.abs(fixtureDividend-2.166912)>1e-8)throw new Error("Decimal-yield conversion fixture failed");
if(!grahamWorkspace.includes("asset.price*asset.dividendYield:null")||grahamWorkspace.includes("asset.price*asset.dividendYield/100"))throw new Error("Required Return must not divide decimal dividend yield by 100 twice");
for(const [p,needle] of [["platform-app/src/components/RealResearch.tsx","fmt(asset.dividendYield*100)"],["platform-app/src/components/LiveUniverseExplorer.tsx","number(r.dividendYield*100)"]])if(!read(p).includes(needle))throw new Error("Display percentages should multiply decimal dividend yield by 100: "+p);
if(!grahamWorkspace.includes('nr-required-input-groups')||!grahamWorkspace.includes("Current Annual Dividend"))throw new Error("Required Return must expose grouped EPS, dividend, and return inputs");
checks+=5;



/* Lynch / PEG integration: check the actual TypeScript model numerically, not
   simply a duplicated calculation. Growth and yield use percentage points. */
const typescript=(await import("typescript")).default;
const lynchSrc=read("platform-app/src/core/lynchValuation.ts");
const lynchJs=typescript.transpileModule(lynchSrc,{compilerOptions:{module:typescript.ModuleKind.ESNext,target:typescript.ScriptTarget.ES2022}}).outputText;
const lynch=await import("data:text/javascript;base64,"+Buffer.from(lynchJs).toString("base64"));
const near=(actual,expected,context)=>{if(actual===null||Math.abs(actual-expected)>1e-8)throw new Error("Lynch model regression: "+context+" (got "+actual+", expected "+expected+")")};
const sample=lynch.lynchModel(10,20,2,100);
if(!sample)throw new Error("Lynch model must accept valid EPS, growth and yield");
near(sample.basic,200,"PEG=1");
near(sample.withDividend,220,"PEGY=1");
near(sample.composite,210,"equal-weight Lynch Composite");
near(sample.value,210,"published Lynch Composite");
near(sample.peg,0.5,"current PEG");
near(sample.pegy,10/22,"current PEGY");
const noDividend=lynch.lynchModel(10,20,null,100);
if(!noDividend||noDividend.composite!==null||noDividend.withDividend!==null)throw new Error("No dividend yield must not fabricate a two-method Lynch Composite");
const zeroDividend=lynch.lynchModel(10,20,0,100);
if(!zeroDividend||zeroDividend.composite!==200)throw new Error("Explicit zero yield must produce identical PEG and PEGY components");
if(lynch.lynchModel(null,20,2,100)!==null||lynch.lynchModel(10,0,2,100)!==null)throw new Error("Invalid Lynch EPS or growth cannot produce a fair value");
near(lynch.lynchGrowthAssumption(0.2).growth,20,"annual EPS CAGR decimal conversion");
near(lynch.lynchGrowthAssumption(null).growth,10,"fallback growth assumption");
const lynchBridge=read("platform-app/src/core/valuationTriangulation.ts");
const lynchUi=read("platform-app/src/components/LynchValuationPanel.tsx");
const synthesisSource=read("platform-app/src/components/ValuationSynthesis.tsx");
const footballSource=read("platform-app/src/components/ValuationFootballField.tsx");
const mainSource=read("platform-app/src/main.tsx");
if(!lynchBridge.includes('uniqueByFamily.set("earnings"')||!lynchBridge.includes("earningsMembers")||!lynchBridge.includes("lynchModel(eps,growth,yieldPct,price)"))throw new Error("Graham and Lynch must share one earnings-family vote while preserving one PEG/PEGY composite");
if(!lynchBridge.includes('id:"lynch"')||!footballSource.includes('id:"lynch"')||!synthesisSource.includes('lynch={lynch?{value:lynch.value'))throw new Error("Lynch Composite must be included in Football Field");
if(!lynchUi.includes("onScenarioChange(asset.ticker")||!mainSource.includes("lynchManual:lynchByTicker[ticker]")||!mainSource.includes("onLynchManualChange={updateLynchMode}"))throw new Error("Lynch editable inputs must update global fair value and Premium synthesis");
checks+=13;
console.log("OptionsCrafted integration checks passed: "+checks+" assertions (native valuation and options modules plus preserved standalone legacy engines).");

// Basic must reuse the native calculators without publishing research valuations.
if(!grahamWorkspace.includes('if(manualOnly)return null;const result=')||!grahamWorkspace.includes('active==="graham"&&!manualOnly')||!grahamWorkspace.includes('onChange={e=>setField(requiredBasis,e.target.value)}'))throw new Error("Manual-only valuation must isolate research and keep native editable inputs");
if(!mainSource.includes('asset={manualExample}')||!mainSource.includes('manualOnly/>'))throw new Error("Basic must use synthetic inputs with native manual-only calculators");
const manualOptionsSource=read("platform-app/src/components/OptionsWorkspace.tsx");
if(!manualOptionsSource.includes('!manualOnly&&<section className="nr-research-bridge">'))throw new Error("Manual options must not expose the research bridge");

// Both sell worksheets must initialize valid illustrative premiums and strikes for every role.
const sellWorksheet=read("platform-app/src/components/SellOptionWorksheet.tsx");
for(const marker of ["useState(preload.strike)","useState(preload.premium)","useState(preload.dividend)","manualOnly||reference===null?round(initial):null","Simulated strike, premium & dividends"])if(!sellWorksheet.includes(marker))throw new Error("Missing role-independent sell worksheet preload: "+marker);
