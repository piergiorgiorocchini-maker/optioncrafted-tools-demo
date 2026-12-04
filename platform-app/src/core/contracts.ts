export type Tier = "basic" | "plus" | "pro" | "admin";
export type Feature = "overview"|"discover"|"tools"|"company"|"valuation"|"premium-analysis"|"options"|"probability"|"portfolio"|"research"|"academy"|"admin"|"dcf"|"margin"|"account";
export interface Security { ticker:string; name:string; sector:string; currency:string; snapshotDate:string; price:number; eps:number; fcfPerShare:number; roic:number; buyBelow:number; }
export interface MarketDataProvider { listSecurities():Promise<Security[]>; getSecurity(ticker:string):Promise<Security|null>; }
export interface Product {id:string;name:string;category:"strategy"|"course"|"research"|"subscription";access:Feature[];}

export interface AccountAccess { userId:string; role:Tier; courseIds:readonly string[]; subscription:{plan:"plus"|"pro";status:"active"|"trialing"|"past_due"|"canceled";validUntil:string|null}|null; }
