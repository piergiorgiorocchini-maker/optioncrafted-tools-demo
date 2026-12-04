import type {RealAsset} from "../components/RealResearch";
export function makeManualExample():RealAsset{
 const price=Math.round(60+Math.random()*90),eps=Number((price/16).toFixed(2));
 return {ticker:"SIMULATION",name:"Fictional educational example",currency:"USD",price,eps,marketCap:null,avgVolume:null,beta:null,pe:null,high52:null,low52:null,drawdown52:null,dividendYield:0.025,dividendYieldBasis:"SIMULATED",sector:"",category:"Simulation",change1d:null,changeYtd:null,priceDate:""};
}
