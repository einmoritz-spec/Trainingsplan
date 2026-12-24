// Cloudflare-Worker "trainingsplan-widget" (https://trainingsplan-widget.einmoritz.workers.dev)
// Brücke zwischen der App und dem Android-Widget: Die App schickt nach jeder Änderung die
// Tagessummen von HEUTE (kcal, Protein, Kohlenhydrate, Fett, Ziel-kcal) per POST /sync, das
// Widget liest sie per GET /today?k=<Schlüssel>. Gespeichert werden je Schlüssel nur dieser eine
// Datensatz und die kcal-Summe der letzten 14 Tage (KV "KV", für die Wochen-Säulen im großen
// Widget). Keine einzelnen Lebensmittel.
// Zugriff: Jedes Gerät erzeugt in der App einen zufälligen Schlüssel (128 Bit). Ohne ihn gibt es
// weder Lesen noch Schreiben; im KV steht nur sein Hash. {key, off:true} löscht die Daten, ohne
// neue Einträge verfallen sie nach 40 Tagen von selbst.
const ORIGIN='https://einmoritz-spec.github.io';
const KEEP={expirationTtl:40*86400};
const num=(v,max)=>typeof v==='number'&&isFinite(v)&&v>=0&&v<=max;
const slot=async key=>{
  if(typeof key!=='string'||!/^[0-9a-f]{32}$/.test(key)) return null;
  const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
  return 'u:'+[...new Uint8Array(h)].map(b=>b.toString(16).padStart(2,'0')).join('');
};
export default { async fetch(req, env){
  const url=new URL(req.url);
  const cors={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Headers':'content-type','Access-Control-Allow-Methods':'POST,OPTIONS'};
  if(req.method==='OPTIONS') return new Response(null,{headers:cors});
  if(url.pathname==='/today'&&req.method==='GET'){
    const id=await slot(url.searchParams.get('k'));
    if(!id) return new Response('forbidden',{status:403});
    const data=JSON.parse(await env.KV.get(id)||'{}');
    return new Response(JSON.stringify({...data.today,days:data.days||{}}),{headers:{'content-type':'application/json','cache-control':'no-store'}});
  }
  if(url.pathname==='/sync'&&req.method==='POST'){
    if(req.headers.get('origin')!==ORIGIN) return new Response('forbidden',{status:403});
    let b; try{ b=await req.json(); }catch(e){ b=null; }
    if(!b||typeof b!=='object') return new Response('bad',{status:400,headers:cors});
    const id=await slot(b.key);
    if(!id) return new Response('forbidden',{status:403,headers:cors});
    if(b.off===true){ await env.KV.delete(id); return new Response('ok',{headers:cors}); }
    const goal=b.goal==null?null:b.goal;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(b.date||'')||!num(b.kcal,50000)||!num(b.p,5000)||!num(b.c,5000)||!num(b.f,5000)||(goal!==null&&!num(goal,50000))) return new Response('bad',{status:400,headers:cors});
    const today={date:b.date,kcal:Math.round(b.kcal),p:Math.round(b.p),c:Math.round(b.c),f:Math.round(b.f),goal:goal===null?null:Math.round(goal),at:Date.now()};
    const days=JSON.parse(await env.KV.get(id)||'{}').days||{}; days[b.date]=today.kcal;
    const keep=Object.keys(days).sort().slice(-14), out={}; keep.forEach(k=>{out[k]=days[k];});
    await env.KV.put(id,JSON.stringify({today,days:out}),KEEP);
    return new Response('ok',{headers:cors});
  }
  return new Response('not found',{status:404});
}};
