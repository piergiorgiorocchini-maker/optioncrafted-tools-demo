import {useSyncExternalStore} from "react";
import bundled from "./assetsSnapshot.json";
export interface MarketRecord {ticker:string;name:string;currency:string;price:number|null;priceDate:string;marketCap:number|null;avgVolume:number|null;beta:number|null;pe:number|null;eps:number|null;high52:number|null;low52:number|null;drawdown52:number|null;dividendYield:number;dividendYieldBasis:string;sector:string;category:string;change1d:number|null;changeYtd:number|null;}
export interface MarketSnapshot {source:string;sourceSheet:string;exportedAt:string;dataIsLive:boolean;records:MarketRecord[];}
type RecordRow=MarketRecord;
let current:MarketSnapshot=bundled;
const listeners=new Set<()=>void>();
const subscribe=(fn:()=>void)=>{listeners.add(fn);return ()=>{listeners.delete(fn);};};
export const getMarketSnapshot=()=>current;
export const useMarketSnapshot=()=>useSyncExternalStore(subscribe,getMarketSnapshot,getMarketSnapshot);
const numeric=(v:unknown):number|null=>typeof v==="number"&&Number.isFinite(v)?v:null;
const str=(v:unknown)=>typeof v==="string"?v:"";
export function normalizeMarketFeed(raw:unknown,previous:MarketSnapshot):MarketSnapshot|null{
 if(!Array.isArray(raw)||raw.length===0||raw.length<previous.records.length)return null;
 const old=new Map(previous.records.map(r=>[r.ticker,r]));
 const seen=new Set<string>();const records:RecordRow[]=[];let latest="";
 for(const r of raw){
  if(!r||typeof r!=="object")return null;
  const ticker=str(r.ticker).trim().toUpperCase(),currency=str(r.currency),stamp=str(r.lastUpdated);
  if(!ticker||seen.has(ticker)||!currency||!Number.isFinite(Date.parse(stamp)))return null;
  seen.add(ticker);
  const prior=old.get(ticker);
  if(prior?.currency&&prior.currency!==currency)return null;
  const price=numeric(r.defaultSpot);
  if(numeric(r.dividendYield)===null)return null;
  if(price!==null&&price<=0)return null;
  if(prior?.priceDate&&stamp.slice(0,10)<prior.priceDate)return null;
  if(stamp>latest)latest=stamp;
  const pct=(v:unknown)=>{const n=numeric(v);return n===null?null:n/100};
  records.push({ticker,name:str(r.name)===ticker?(prior?.name??ticker):str(r.name)||prior?.name||ticker,currency,price,priceDate:stamp.slice(0,10),marketCap:numeric(r.marketCap),avgVolume:numeric(r.averageVolume),beta:numeric(r.beta),pe:numeric(r.pe),eps:numeric(r.eps),high52:numeric(r.high52),low52:numeric(r.low52),drawdown52:pct(r.drawdown52W),dividendYield:pct(r.dividendYield)!,dividendYieldBasis:str(r.dividendYieldBasis)||"PROVIDER_UNVERIFIED",sector:str(r.sector)||prior?.sector||"",category:str(r.category)||prior?.category||"Unclassified",change1d:pct(r.dailyChange),changeYtd:pct(r.ytdChange)});
 }
 if(previous.records.some(r=>!seen.has(r.ticker)))return null;
 if(Date.parse(latest)<Date.parse(previous.exportedAt))return null;
 return {...previous,exportedAt:latest,records,dataIsLive:false};
}
let pending:Promise<void>|null=null;
export function refreshMarketSnapshot(){
 if(pending)return pending;
 pending=(async()=>{try{
 const url=new URL("../tools/probability-station/data/assets.json",new URL(".",window.location.href));
 const response=await fetch(url,{cache:"no-cache"});if(!response.ok)return;
 const next=normalizeMarketFeed(await response.json(),current);
 if(next&&JSON.stringify(next)!==JSON.stringify(current)){current=next;listeners.forEach(fn=>fn());}
 }catch{/* Preserve last good snapshot. */}})().finally(()=>{pending=null;});
 return pending;
}
