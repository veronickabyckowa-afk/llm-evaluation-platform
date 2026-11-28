// Browser-only demo adapter. The FastAPI version remains available in app/.
const STORE = "evaldesk.demo.v1";
let records = [];
try { const saved=JSON.parse(localStorage.getItem(STORE)||"[]"); if(Array.isArray(saved)) records=saved; } catch {}
function persist(){try{localStorage.setItem(STORE,JSON.stringify(records));return true;}catch{return false;}}
function reply(data,status=200){return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json"}});}
async function demoFetch(path,options={}){
  if(path==="/api/evaluations"&&options.method==="POST"){
    const x=JSON.parse(options.body), keys=x.criteria;
    if(!["prompt","answer_a","answer_b","model_a","model_b"].every(k=>typeof x[k]==="string"&&x[k].trim()) || !Array.isArray(keys)||!keys.length||keys.length>10||new Set(keys).size!==keys.length||!["A","B","tie","neither"].includes(x.preference)||!["scores_a","scores_b"].every(k=>Object.keys(x[k]).length===keys.length&&keys.every(c=>Number.isInteger(x[k][c])&&x[k][c]>=1&&x[k][c]<=5))) return reply({detail:"Complete the responses and rubric."},422);
    const item={id:Date.now(),created_at:new Date().toISOString(),...x};records.unshift(item);
    if(!persist()){records.shift();return reply({detail:"Browser storage is full or disabled."},507);}
    return reply(item,201);
  }
  if(path==="/api/evaluations")return reply(records);
  if(path==="/api/stats"){
    const models=new Map(),preferences={};
    for(const r of records){
      preferences[r.preference]=(preferences[r.preference]||0)+1;
      for(const side of ["a","b"]){
        const name=r["model_"+side];if(!models.has(name))models.set(name,{scores:[],wins:0});
        const m=models.get(name);m.scores.push(...Object.values(r["scores_"+side]));if(r.preference===side.toUpperCase())m.wins++;
      }
    }
    return reply({total:records.length,preferences,models:[...models].sort(([a],[b])=>a.localeCompare(b)).map(([name,m])=>({name,mean_score:Math.round(m.scores.reduce((a,b)=>a+b,0)/m.scores.length*100)/100,score_count:m.scores.length,wins:m.wins}))});
  }
  return reply({detail:"Unavailable in browser demo."},404);
}
function download(format){
  let content=JSON.stringify(records,null,2);
  if(format==="csv"){
    const fields=["id","created_at","prompt","model_a","model_b","answer_a","answer_b","criteria","scores_a","scores_b","preference","notes"];
    const cell=value=>{let s=typeof value==="object"?JSON.stringify(value):String(value??"");if(/^[=+@-]/.test(s.trimStart()))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
    content=[fields.join(","),...records.map(r=>fields.map(k=>cell(r[k])).join(","))].join("\r\n");
  }
  const url=URL.createObjectURL(new Blob([content],{type:format==="csv"?"text/csv":"application/json"}));
  const link=document.createElement("a");link.href=url;link.download="evaluations."+format;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
document.addEventListener("DOMContentLoaded",()=>{
  document.querySelectorAll("[data-export]").forEach(a=>a.addEventListener("click",e=>{e.preventDefault();download(a.dataset.export);}));
  document.getElementById("clearDemo").addEventListener("click",()=>{if(confirm("Clear all saved demo reviews in this browser?")){records=[];persist();refresh().catch(e=>status(e.message));}});
});
