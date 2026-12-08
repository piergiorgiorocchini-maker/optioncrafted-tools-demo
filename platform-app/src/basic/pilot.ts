export const ARTICLE_CASE = "csp-article";

// A fixed educational fixture: never use numeric query parameters or market APIs.
export const articlePut = {price:30.5,strike:27.5,premium:1.25,contracts:1,dte:106} as const;
export type BasicPutPreset = typeof articlePut;

export function pilotRecalculation(root: HTMLElement): (()=>void)|undefined {
  const {ocMetrics,ocNonce}=root.dataset;
  if (!ocMetrics || !ocNonce) return;
  const endpoint=new URL(ocMetrics,location.href);
  if(endpoint.origin!==location.origin) return;
  let sent=false;
  return ()=>{
    if(sent) return;
    sent=true;
    const body=new URLSearchParams({action:"oc_basic_first_recalc",nonce:ocNonce});
    void fetch(endpoint,{method:"POST",body,credentials:"same-origin",keepalive:true})
      .then(result=>{if(!result.ok) sent=false;})
      .catch(()=>{sent=false;});
  };
}
