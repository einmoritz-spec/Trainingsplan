// Cloudflare-Worker "trainingsplan-widget" (https://trainingsplan-widget.einmoritz.workers.dev)
// Brücke zwischen der App und dem Android-Widget: Die App schickt nach jeder Änderung die
// Tagessummen von HEUTE (kcal, Protein, Kohlenhydrate, Fett, Ziel-kcal) per POST /sync, das
// Widget liest sie per GET /today. Gespeichert werden nur dieser eine Datensatz und die
// kcal-Summe der letzten 14 Tage (KV "KV", für die Wochen-Säulen im großen Widget).
// Keine einzelnen Lebensmittel, keine Schlüssel im Repo: Schreiben geht nur aus dem Browser
// dieser App heraus (Origin-Prüfung).
const ORIGIN='https://einmoritz-spec.github.io';
const num=(v,max)=>typeof v==='number'&&isFinite(v)&&v>=0&&v<=max;
export default { async fetch(req, env){
  const url=new URL(req.url);
  const cors={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Headers':'content-type','Access-Control-Allow-Methods':'POST,OPTIONS'};
  if(req.method==='OPTIONS') return new Response(null,{headers:cors});
  if(url.pathname==='/today'&&req.method==='GET'){
    const today=JSON.parse(await env.KV.get('today')||'{}'), days=JSON.parse(await env.KV.get('days')||'{}');
    return new Response(JSON.stringify({...today,days}),{headers:{'content-type':'application/json','cache-control':'no-store'}});
  }
  if(url.pathname==='/sync'&&req.method==='POST'){
    if(req.headers.get('origin')!==ORIGIN) return new Response('forbidden',{status:403});
    let b; try{ b=await req.json(); }catch(e){ return new Response('bad',{status:400,headers:cors}); }
    const goal=b.goal==null?null:b.goal;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(b.date||'')||!num(b.kcal,50000)||!num(b.p,5000)||!num(b.c,5000)||!num(b.f,5000)||(goal!==null&&!num(goal,50000))) return new Response('bad',{status:400,headers:cors});
    await env.KV.put('today',JSON.stringify({date:b.date,kcal:Math.round(b.kcal),p:Math.round(b.p),c:Math.round(b.c),f:Math.round(b.f),goal:goal===null?null:Math.round(goal),at:Date.now()}));
    const days=JSON.parse(await env.KV.get('days')||'{}'); days[b.date]=Math.round(b.kcal);
    const keep=Object.keys(days).sort().slice(-14), out={}; keep.forEach(k=>{out[k]=days[k];});
    await env.KV.put('days',JSON.stringify(out));
    return new Response('ok',{headers:cors});
  }
  return new Response('not found',{status:404});
}};
