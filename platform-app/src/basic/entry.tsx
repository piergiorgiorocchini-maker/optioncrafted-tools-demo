import {useState} from "react";
import {createRoot} from "react-dom/client";
import {BasicWorkspace} from "../components/BasicWorkspace";
import {ARTICLE_CASE,articlePut,pilotRecalculation} from "./pilot";
import "./wordpress.css";

const groups = [
  {feature:"options", label:"Options", tools:[["csp","Cash-Secured Put"],["covered-call","Covered Call"]]},
  {feature:"valuation", label:"Valuation", tools:[["required-return","Required Return"],["graham","Graham Valuation"],["lynch","Lynch Valuation"],["dividend","Dividend Value"]]},
] as const;
type Feature = (typeof groups)[number]["feature"];

function BasicTools({pilot,onRecalculation}:{pilot:boolean;onRecalculation?:()=>void}) {
  const [selected,setSelected] = useState<{feature:Feature; tool:string}>({feature:"options",tool:"csp"});
  return <div className="oc-basic-app">
    <p>Start with a prefilled example or enter your own numbers. No live market data or paid subscription is required.</p>
    <nav aria-label="Basic calculators" className="oc-basic-tool-nav">
      {groups.map(group=><div key={group.feature} role="group" aria-label={group.label}>
        <strong>{group.label}</strong>
        <div>{group.tools.map(([id,label])=><button type="button" key={id}
          aria-pressed={selected.tool===id} onClick={()=>setSelected({feature:group.feature,tool:id})}>{label}</button>)}</div>
      </div>)}
    </nav>
    <BasicWorkspace key={selected.tool} feature={selected.feature} tab={selected.tool} preset={pilot&&selected.tool==="csp"?articlePut:undefined} onRecalculation={onRecalculation} />
  </div>;
}

for (const element of document.querySelectorAll<HTMLElement>("[data-oc-basic-tools]")) {
  const pilot=element.dataset.ocCase===ARTICLE_CASE;
  createRoot(element).render(<BasicTools pilot={pilot} onRecalculation={pilot?pilotRecalculation(element):undefined}/>);
}
