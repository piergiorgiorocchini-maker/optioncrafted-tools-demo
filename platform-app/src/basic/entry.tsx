import {useState} from "react";
import {createRoot} from "react-dom/client";
import {OptionsCalculators,type BasicTool} from "./OptionsCalculators";
import {ARTICLE_CASE,articlePut,pilotRecalculation} from "./pilot";
import "./wordpress.css";

const tools = [["csp","Cash-Secured Put"],["covered-call","Covered Call"]] as const;
function BasicTools({pilot,onRecalculation,newsletterUrl}:{
  pilot:boolean;onRecalculation?:()=>void;newsletterUrl:string;
}) {
  const [selected,setSelected] = useState<BasicTool>("csp");
  return <div className="oc-basic-app">
    <nav aria-label="Basic calculators" className="oc-basic-tool-nav">
      {tools.map(([id,label])=><button type="button" key={id}
        aria-pressed={selected===id} onClick={()=>setSelected(id)}>{label}</button>)}
    </nav>
    <OptionsCalculators key={selected} tool={selected} preset={pilot&&selected==="csp"?articlePut:undefined}
      onRecalculation={selected==="csp"?onRecalculation:undefined} newsletterUrl={newsletterUrl}/>
  </div>;
}
for (const element of document.querySelectorAll<HTMLElement>("[data-oc-basic-tools]")) {
  const pilot=element.dataset.ocCase===ARTICLE_CASE;
  createRoot(element).render(<BasicTools pilot={pilot} onRecalculation={pilot?pilotRecalculation(element):undefined}
    newsletterUrl={element.dataset.ocNewsletter??""}/>);
}
