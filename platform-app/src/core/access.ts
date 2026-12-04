import type {AccountAccess,Feature,Tier} from "./contracts";
export type AccessState="unlocked"|"preview"|"hidden";
export const roles:readonly Tier[]=["basic","plus","pro","admin"];
const advanced:readonly Feature[]=["overview","discover","tools","company","valuation","premium-analysis","options","probability","portfolio","research","academy","dcf","margin","account"];
const manualValuation=new Set(["","required-return","graham","lynch","dividend"]);
const manualOptions=new Set(["","csp","covered-call"]);
export function effectiveRole(account:AccountAccess,now=Date.now()):Tier{
 if(account.role==="admin")return "admin";
 const s=account.subscription;
 if(s&&(s.status==="active"||s.status==="trialing")&&s.validUntil&&Date.parse(s.validUntil)>now)return s.plan;
 return "basic";
}
// Plus deliberately has only the Basic grants until its product scope is approved.
export function isAdvanced(tier:Tier){return tier==="pro"||tier==="admin";}
export function accessState(tier:Tier,feature:Feature,subpage=""):AccessState{
 if(feature==="admin")return tier==="admin"?"unlocked":"hidden";
 if(isAdvanced(tier))return advanced.includes(feature)?"unlocked":"hidden";
 if(feature==="account"||feature==="academy")return "unlocked";
 if(feature==="valuation"&&manualValuation.has(subpage))return "unlocked";
 if(feature==="options"&&manualOptions.has(subpage))return "unlocked";
 return advanced.includes(feature)?"preview":"hidden";
}
export function canAccess(tier:Tier,feature:Feature){return accessState(tier,feature)==="unlocked";}
// Client preview only. Production role, purchased courses and paid entitlements must come from authenticated server.
