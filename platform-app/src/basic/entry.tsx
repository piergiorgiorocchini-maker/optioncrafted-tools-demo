import {useState} from "react";
import {createRoot} from "react-dom/client";
import {BasicWorkspace} from "../components/BasicWorkspace";
import "./wordpress.css";

const groups = [
  {feature:"options", label:"Options", tools:[["csp","Cash-Secured Put"],["covered-call","Covered Call"]]},
  {feature:"valuation", label:"Valuation", tools:[["required-return","Required Return"],["graham","Graham Valuation"],["lynch","Lynch Valuation"],["dividend","Dividend Value"]]},
] as const;
type Feature = (typeof groups)[number]["feature"];

function BasicTools() {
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
    <BasicWorkspace key={selected.tool} feature={selected.feature} tab={selected.tool} />
  </div>;
}

for (const element of document.querySelectorAll("[data-oc-basic-tools]")) {
  createRoot(element).render(<BasicTools/>);
}
