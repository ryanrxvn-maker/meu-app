import { useState, useRef } from "react";

// === AUDIO ENGINE ===
async function dec(f){const c=new AudioContext({sampleRate:44100});const b=await c.decodeAudioData(await f.arrayBuffer());c.close();return b}

function fSil(b,k=.05){
  const d=b.getChannelData(0),sr=b.sampleRate,win=Math.floor(.02*sr),ks=Math.floor(k*sr),ms=Math.floor(.15*sr),rms=[];
  for(let i=0;i<d.length;i+=win){let s=0;const e=Math.min(i+win,d.length);for(let j=i;j<e;j++)s+=d[j]*d[j];rms.push({i,v:Math.sqrt(s/(e-i))})}
  const r=[];let st=-1;
  for(const x of rms){if(x.v<.008){if(st===-1)st=x.i}else{if(st!==-1&&x.i-st>=ms)r.push([Math.min(st+ks,x.i),Math.max(x.i-ks,st)]);st=-1}}
  if(st!==-1&&d.length-st>=ms)r.push([Math.min(st+ks,d.length),Math.max(d.length-ks,st)]);
  return r.filter(([a,b])=>b>a);
}

function rSil(b,s){const ch=b.numberOfChannels,sr=b.sampleRate;let rm=0;s.forEach(([a,c])=>rm+=c-a);const l=Math.max(b.length-rm,1),x=new AudioContext({sampleRate:sr}),n=x.createBuffer(ch,l,sr);for(let c=0;c<ch;c++){const o=b.getChannelData(c),d=n.getChannelData(c);let w=0,r=0;for(const[a,b2]of s){while(r<a&&r<o.length)d[w++]=o[r++];r=b2}while(r<o.length)d[w++]=o[r++]}x.close();return n}

function fBrk(b){const d=b.getChannelData(0),sr=b.sampleRate,dur=b.duration,ws=Math.floor(.05*sr),es=[];for(let i=0;i<d.length;i+=ws){let e=0;const end=Math.min(i+ws,d.length);for(let j=i;j<end;j++)e+=d[j]*d[j];es.push({p:i+ws/2,e:e/(end-i)})}const av=es.reduce((a,b)=>a+b.e,0)/es.length,th=av*.12,cs=[];let il=false,ls=0,me=1e9,mp=0;for(let i=0;i<es.length;i++){if(es[i].e<th){if(!il){il=true;ls=i;me=1e9}if(es[i].e<me){me=es[i].e;mp=es[i].p}}else if(il){if((i-ls)*ws/sr>=.06)cs.push({p:mp,d:(i-ls)*ws/sr,e:me});il=false}}const tp=Math.max(3,Math.min(20,Math.round(dur/12)));cs.sort((a,b)=>(b.d/(b.e+1e-10))-(a.d/(a.e+1e-10)));const pts=cs.slice(0,tp-1).map(c=>c.p/sr).sort((a,b)=>a-b);const f=[];let la=0;for(const p of pts){if(p-la>=1.5&&dur-p>=1){f.push(p);la=p}}return f}

function slc(b,s,e){const sr=b.sampleRate,ch=b.numberOfChannels,ss=Math.floor(s*sr),se=Math.min(Math.floor(e*sr),b.length),l=se-ss;if(l<=0)return null;const x=new AudioContext({sampleRate:sr}),n=x.createBuffer(ch,l,sr);for(let c=0;c<ch;c++){const src=b.getChannelData(c),dst=n.getChannelData(c);for(let i=0;i<l;i++)dst[i]=src[ss+i]}x.close();return n}

function toW(b){const nc=b.numberOfChannels,sr=b.sampleRate,ba=nc*2,dl=b.length*ba,ab=new ArrayBuffer(44+dl),v=new DataView(ab);const w=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};w(0,"RIFF");v.setUint32(4,36+dl,true);w(8,"WAVE");w(12,"fmt ");v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,nc,true);v.setUint32(24,sr,true);v.setUint32(28,sr*ba,true);v.setUint16(32,ba,true);v.setUint16(34,16,true);w(36,"data");v.setUint32(40,dl,true);let off=44;const chs=[];for(let c=0;c<nc;c++)chs.push(b.getChannelData(c));for(let i=0;i<b.length;i++)for(let c=0;c<nc;c++){let s=Math.max(-1,Math.min(1,chs[c][i]));v.setInt16(off,s<0?s*0x8000:s*0x7FFF,true);off+=2}return new Blob([ab],{type:"audio/wav"})}

function mkC(bl,wh,vol){const sr=bl.sampleRate,l=Math.max(bl.length,wh.length),g=(vol/100)*.05,x=new AudioContext({sampleRate:sr}),o=x.createBuffer(2,l,sr),bd=bl.getChannelData(0),wd=wh.getChannelData(0),Le=o.getChannelData(0),Ri=o.getChannelData(1);for(let i=0;i<l;i++){const b=i<bd.length?bd[i]:0,w2=(i<wd.length?wd[i]:0)*g;Le[i]=Math.max(-1,Math.min(1,b+w2));Ri[i]=Math.max(-1,Math.min(1,-b+w2))}x.close();return o}

function pB(buf,cb){const c=new AudioContext(),s=c.createBufferSource();s.buffer=buf;s.connect(c.destination);s.onended=()=>{c.close();cb?.()};s.start();return{stop:()=>{try{s.stop();c.close()}catch(e){}}}}

async function dB(blob,nm){return new Promise(r=>{const rd=new FileReader();rd.onloadend=()=>{const a=document.createElement("a");a.href=rd.result;a.download=nm;document.body.appendChild(a);a.click();document.body.removeChild(a);r()};rd.readAsDataURL(blob)})}

function cr32(d){let c=0xFFFFFFFF;for(let i=0;i<d.length;i++){c^=d[i];for(let j=0;j<8;j++)c=(c>>>1)^(c&1?0xEDB88320:0)}return(c^0xFFFFFFFF)>>>0}

function mZ(files){const e=new TextEncoder();let o=0;const cd=[],lp=[];return Promise.all(files.map(f=>f.blob.arrayBuffer())).then(bs=>{for(let i=0;i<files.length;i++){const n=e.encode(files[i].name),d=new Uint8Array(bs[i]),c=cr32(d),l=new Uint8Array(30+n.length+d.length),v=new DataView(l.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint32(14,c,true);v.setUint32(18,d.length,true);v.setUint32(22,d.length,true);v.setUint16(26,n.length,true);l.set(n,30);l.set(d,30+n.length);lp.push(l);const ce=new Uint8Array(46+n.length),cv=new DataView(ce.buffer);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint32(16,c,true);cv.setUint32(20,d.length,true);cv.setUint32(24,d.length,true);cv.setUint16(28,n.length,true);cv.setUint32(42,o,true);ce.set(n,46);cd.push(ce);o+=l.length}const cs=cd.reduce((a,b)=>a+b.length,0),eo=new Uint8Array(22),ev=new DataView(eo.buffer);ev.setUint32(0,0x06054b50,true);ev.setUint16(8,files.length,true);ev.setUint16(10,files.length,true);ev.setUint32(12,cs,true);ev.setUint32(16,o,true);const all=[...lp,...cd,eo],tl=all.reduce((a,b)=>a+b.length,0),res=new Uint8Array(tl);let p=0;for(const x of all){res.set(x,p);p+=x.length}return new Blob([res],{type:"application/zip"})})}

// === COMPONENTS ===
function UZ({l,onF,f,t}){const r=useRef();return<div>{l&&<div style={{fontSize:9,color:"#555",fontFamily:"monospace",letterSpacing:1,marginBottom:5,textTransform:"uppercase"}}>{l}</div>}<div onClick={()=>r.current?.click()} style={{border:`1.5px dashed ${f?"#00d4aa":"#222"}`,borderRadius:10,padding:18,textAlign:"center",cursor:"pointer",background:f?"rgba(0,212,170,.03)":"transparent"}}><input ref={r} type="file" accept="audio/*,video/*" style={{display:"none"}} onChange={e=>e.target.files[0]&&onF(e.target.files[0])}/><div style={{fontSize:12,color:f?"#00d4aa":"#666"}}>{f?f.name:t}</div>{f&&<div style={{fontSize:10,color:"#00d4aa",fontFamily:"monospace",marginTop:3}}>{(f.size/1048576).toFixed(1)}MB</div>}</div></div>}

// === TABS ===
function SP({la}){
  const[f,setF]=useState(null);const[m,setM]=useState("full");const[ks,setKs]=useState(.05);const[pr,setPr]=useState(false);const[pts,setPts]=useState([]);const[pi,setPi]=useState(-1);const[zp,setZp]=useState(false);const pR=useRef();
  const run=async()=>{if(!f)return;setPr(true);setPts([]);try{let b=await dec(f);
    if(m==="sil"){const s=fSil(b,ks);const c=rSil(b,s);setPts([{b:toW(c),d:c.duration,bf:c}])}
    else if(m==="spl"){const sp=fBrk(b);const p=[];let pv=0;for(const s of sp){const x=slc(b,pv,s);if(x)p.push({b:toW(x),d:x.duration,bf:x});pv=s}const la2=slc(b,pv,b.duration);if(la2)p.push({b:toW(la2),d:la2.duration,bf:la2});setPts(p)}
    else{const s=fSil(b,ks);const c=rSil(b,s);const sp=fBrk(c);const p=[];let pv=0;for(const s2 of sp){const x=slc(c,pv,s2);if(x)p.push({b:toW(x),d:x.duration,bf:x});pv=s2}const la2=slc(c,pv,c.duration);if(la2)p.push({b:toW(la2),d:la2.duration,bf:la2});setPts(p)}}catch(e){alert(e.message)}setPr(false)};
  const play=i=>{if(pR.current){pR.current.stop();pR.current=null}if(pi===i){setPi(-1);return}setPi(i);pR.current=pB(pts[i].bf,()=>{setPi(-1);pR.current=null})};
  const dl=async i=>dB(pts[i].b,`part_${String(i+1).padStart(2,"0")}.wav`);
  const dlA=async()=>{setZp(true);const z=await mZ(pts.map((p,i)=>({name:`part_${String(i+1).padStart(2,"0")}.wav`,blob:p.b})));await dB(z,"split.zip");setZp(false)};
  const fm=s=>`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,"0")}`;
  return<div><h2 className="tt">Audio Split</h2><p className="td">Remova silêncios e divida por parágrafos</p>
    <div className="cd"><UZ f={f} onF={setF} t="Clique para importar"/></div>
    <div className="cd"><div className="rw"><div className="co"><div className="lb">Modo</div><select className="sl" value={m} onChange={e=>setM(e.target.value)}><option value="full">Silêncios + Dividir</option><option value="spl">Só Dividir</option><option value="sil">Só Silêncios</option></select></div>{m!=="spl"&&<div className="co" style={{maxWidth:140}}><div className="lb">Tolerância</div><input type="range" className="rn" min=".01" max=".5" step=".01" value={ks} onChange={e=>setKs(+e.target.value)}/><div style={{textAlign:"center",fontSize:10,color:"#6c63ff",fontFamily:"monospace"}}>{ks.toFixed(2)}s</div></div>}</div><button className="bt" disabled={!f||pr} onClick={run}>{pr?"Processando...":"Processar"}</button></div>
    {pts.length>0&&<div className="cd">{pts.length>1&&<div style={{textAlign:"right",marginBottom:8}}><button className="bs" onClick={dlA} disabled={zp}>{zp?"Gerando...":"📦 ZIP todos"}</button></div>}{pts.map((p,i)=><div key={i} className="ri"><div style={{display:"flex",alignItems:"center",gap:10}}><span className="rn2">{String(i+1).padStart(2,"0")}</span><span className="rd">{fm(p.d)}</span></div><div style={{display:"flex",gap:5}}><button className={`pb${pi===i?" on":""}`} onClick={()=>play(i)}>{pi===i?"■":"▶"}</button><button className="bs" onClick={()=>dl(i)}>↓</button></div></div>)}</div>}</div>;
}

function BR({la}){
  const[c,setC]=useState("");const[ol,setOl]=useState("pt");const[om,setOm]=useState("both");const[gn,setGn]=useState(false);const[sc,setSc]=useState([]);const[ci,setCi]=useState("");const[er,setEr]=useState("");
  const cp=(x,id)=>{navigator.clipboard.writeText(x);setCi(id);setTimeout(()=>setCi(""),1500)};
  const langs={pt:"Português BR",en:"English",es:"Español"};
  const gen=async()=>{if(!c.trim())return;setGn(true);setSc([]);setEr("");
    const lo=c.toLowerCase();const cl=["que","para","como","não"].filter(w=>lo.includes(` ${w} `)).length>=["the","and","you","that"].filter(w=>lo.includes(` ${w} `)).length?"pt":"en";
    let sch='"scene_number":0,"copy_excerpt":"","idea":""';
    if(om==="prompts")sch+=',"nano_banana_prompt":"","kling_prompt":""';
    if(om==="keywords")sch+=',"tiktok_keywords":[""]';
    if(om==="both")sch+=',"nano_banana_prompt":"","kling_prompt":"","tiktok_keywords":[""]';
    let ex="";
    if(om==="prompts"||om==="both")ex='Nano Banana: photorealistic, cinematic, 8k. Kling: subtle motion.';
    if(om==="keywords"||om==="both")ex+=` Keywords: 3 TikTok terms in ${langs[cl]}.`;
    if(om==="ideas")ex="Only ideas.";
    try{const r=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:"claude-sonnet-4-20250514",max_tokens:4000,messages:[{role:"user",content:`B-Roll director. Ideas in ${langs[ol]}. ${ex}\nCRITICAL: ONLY JSON array. No text before/after.\nSchema:[{${sch}}]\nCOPY:\n${c}`}]})});
    if(!r.ok)throw new Error("API "+r.status);const d=await r.json();if(d.error)throw new Error(d.error.message);
    let tx=(d.content||[]).map(x=>x.text||"").join("").replace(/```json\s*/g,"").replace(/```\s*/g,"").trim();
    const i1=tx.indexOf("["),i2=tx.lastIndexOf("]");if(i1<0||i2<0)throw new Error("Resposta inválida da IA");
    setSc(JSON.parse(tx.substring(i1,i2+1)))}catch(e){setEr(String(e.message))}setGn(false)};
  return<div><h2 className="tt">Agente de B-Rolls</h2><p className="td">Analise sua copy com IA</p>
    <div className="cd"><div className="lb">Copy</div><textarea className="ta" placeholder="Cole sua copy aqui..." value={c} onChange={e=>setC(e.target.value)}/></div>
    <div className="cd"><div className="rw"><div className="co"><div className="lb">Idioma</div><select className="sl" value={ol} onChange={e=>setOl(e.target.value)}>{Object.entries(langs).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></div><div className="co"><div className="lb">Saída</div><select className="sl" value={om} onChange={e=>setOm(e.target.value)}><option value="prompts">Prompts</option><option value="keywords">Keywords</option><option value="both">Completo</option><option value="ideas">Só ideias</option></select></div></div><button className="bt" disabled={!c.trim()||gn} onClick={gen}>{gn?"Analisando...":"Analisar copy"}</button></div>
    {gn&&<div style={{textAlign:"center",padding:24,color:"#6c63ff"}}>⏳ Analisando...</div>}
    {er&&<div className="er">{er}</div>}
    {sc.length>0&&sc.map((s,i)=><div key={i} className="cd" style={{background:"#111119"}}><span style={{fontSize:9,fontWeight:700,color:"#fff",background:"#6c63ff",padding:"2px 8px",borderRadius:10}}>Cena {s.scene_number||i+1}</span><div style={{fontSize:11,color:"#555",fontStyle:"italic",margin:"8px 0"}}>"{s.copy_excerpt}"</div>
      <div className="sb g"><div className="sbl">IDEIA</div><div className="sbt">{s.idea}</div><div className="sba"><button className={`bs${ci===`i${i}`?" ok":""}`} onClick={()=>cp(s.idea,`i${i}`)}>{ci===`i${i}`?"✓":"Copiar"}</button></div></div>
      {s.nano_banana_prompt&&<div className="sb"><div className="sbl">NANO BANANA</div><div className="sbt">{s.nano_banana_prompt}</div><div className="sba"><button className={`bs${ci===`n${i}`?" ok":""}`} onClick={()=>cp(s.nano_banana_prompt,`n${i}`)}>{ci===`n${i}`?"✓":"Copiar"}</button></div></div>}
      {s.kling_prompt&&<div className="sb y"><div className="sbl">KLING 2.5</div><div className="sbt">{s.kling_prompt}</div><div className="sba"><button className={`bs${ci===`k${i}`?" ok":""}`} onClick={()=>cp(s.kling_prompt,`k${i}`)}>{ci===`k${i}`?"✓":"Copiar"}</button></div></div>}
      {s.tiktok_keywords&&<div className="sb r"><div className="sbl">KEYWORDS</div><div style={{display:"flex",flexWrap:"wrap",gap:4,marginTop:4}}>{s.tiktok_keywords.map((k,j)=><span key={j} className="tg" onClick={()=>{navigator.clipboard.writeText(k)}}>{k}</span>)}</div></div>}
    </div>)}</div>;
}

function CA({la}){
  const mk=()=>({id:Math.random(),bf:null,wf:null,rs:null,bu:null,st:""});
  const[ps,setPs]=useState([mk()]);const[vol,setVol]=useState(30);const[pr,setPr]=useState(false);const[pi,setPi]=useState(-1);const[zp,setZp]=useState(false);const pR=useRef();
  const sF=(i,k,f)=>setPs(p=>{const n=[...p];n[i]={...n[i],[k]:f,rs:null,bu:null,st:""};return n});
  const run=async()=>{setPr(true);const v=ps.filter(p=>p.bf&&p.wf);if(!v.length){setPr(false);return}const u=[...ps];
    for(let i=0;i<ps.length;i++){if(!ps[i].bf||!ps[i].wf)continue;try{const bb=await dec(ps[i].bf);let wb=await dec(ps[i].wf);if(wb.sampleRate!==bb.sampleRate){const c=new OfflineAudioContext(1,Math.ceil(wb.duration*bb.sampleRate),bb.sampleRate);const s=c.createBufferSource();s.buffer=wb;s.connect(c.destination);s.start();wb=await c.startRendering()}const o=mkC(bb,wb,vol);u[i]={...u[i],rs:toW(o),bu:o,st:"✓"};setPs([...u])}catch(e){u[i]={...u[i],st:"Erro"};setPs([...u])}}setPs(u);setPr(false)};
  const pl=i=>{if(pR.current){pR.current.stop();pR.current=null}if(pi===i){setPi(-1);return}setPi(i);pR.current=pB(ps[i].bu,()=>{setPi(-1);pR.current=null})};
  const dl2=async i=>dB(ps[i].rs,`camo_${i+1}.wav`);
  const dA=async()=>{setZp(true);const z=await mZ(ps.filter(p=>p.rs).map((p,i)=>({name:`camo_${i+1}.wav`,blob:p.rs})));await dB(z,"camo.zip");setZp(false)};
  return<div><h2 className="tt">Camuflagem</h2><p className="td">BLACK + WHITE → áudio camuflado (até 10)</p>
    {ps.map((p,i)=><div key={p.id} className="cd" style={{position:"relative",borderColor:p.rs?"rgba(0,212,170,.3)":"#ffffff0a"}}><div style={{fontSize:9,fontWeight:700,color:"#6c63ff",marginBottom:8}}>Par {i+1}</div>{ps.length>1&&<button onClick={()=>setPs(x=>x.filter((_,j)=>j!==i))} style={{position:"absolute",top:10,right:12,background:"none",border:"none",color:"#555",cursor:"pointer",fontSize:13}}>✕</button>}<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}><UZ l="BLACK" f={p.bf} onF={f=>sF(i,"bf",f)} t="BLACK"/><UZ l="WHITE" f={p.wf} onF={f=>sF(i,"wf",f)} t="WHITE"/></div>{p.st&&<div style={{textAlign:"center",fontSize:10,color:"#00d4aa",fontFamily:"monospace",marginTop:6}}>{p.st}</div>}{p.rs&&<div style={{display:"flex",gap:6,justifyContent:"center",marginTop:8}}><button className={`pb${pi===i?" on":""}`} onClick={()=>pl(i)}>{pi===i?"■":"▶"}</button><button className="bs" onClick={()=>dl2(i)}>↓ Baixar</button></div>}</div>)}
    {ps.length<10&&<button className="bs" onClick={()=>setPs(p=>[...p,mk()])} style={{width:"100%",justifyContent:"center",padding:10,marginBottom:12}}>+ Adicionar par</button>}
    <div className="cd"><div className="lb">Volume WHITE: {vol}%</div><input type="range" className="rn" min="5" max="100" value={vol} onChange={e=>setVol(+e.target.value)}/><button className="bt bt2" disabled={!ps.some(p=>p.bf&&p.wf)||pr} onClick={run} style={{marginTop:10}}>{pr?"Processando...":"Processar tudo"}</button></div>
    {ps.some(p=>p.rs)&&<div style={{textAlign:"right",marginTop:6}}><button className="bs" onClick={dA} disabled={zp}>{zp?"Gerando...":"📦 ZIP todos"}</button></div>}</div>;
}

function CL({la}){
  const[v,setV]=useState("");const[m,setM]=useState("");const tot=v&&m?parseFloat(v)*parseFloat(m):0;
  const fm=n=>n.toLocaleString(la==="pt"?"pt-BR":"en-US",{style:"currency",currency:la==="pt"?"BRL":"USD"});
  return<div><h2 className="tt">Calculadora</h2><p className="td">Valor por minuto × minutagem</p>
    <div className="cd"><div className="rw"><div className="co"><div className="lb">R$/min</div><input className="ci" type="number" placeholder="0.00" value={v} onChange={e=>setV(e.target.value)}/></div><div className="co"><div className="lb">Minutos</div><input className="ci" type="number" placeholder="0" value={m} onChange={e=>setM(e.target.value)}/></div></div></div>
    {tot>0&&<div className="cd"><div className="lb">Total</div><div style={{fontFamily:"'Sora'",fontSize:32,fontWeight:800,background:"linear-gradient(135deg,#6c63ff,#00d4aa)",WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent",textAlign:"center",padding:16}}>{fm(tot)}</div><div style={{textAlign:"center",fontSize:11,color:"#555",fontFamily:"monospace"}}>{v} × {m} min</div></div>}</div>;
}

const css=`@import url('https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap');
*{margin:0;padding:0;box-sizing:border-box}body,#root{background:#0a0a0f;color:#eee;font-family:'Sora',sans-serif;min-height:100vh}
.hd{display:flex;align-items:center;justify-content:space-between;padding:16px 28px;background:#111119;border-bottom:1px solid #ffffff0a}
.lo h1{font-weight:800;font-size:19px;background:linear-gradient(135deg,#6c63ff,#00d4aa);-webkit-background-clip:text;-webkit-text-fill-color:transparent}
.tb{display:flex;padding:0 28px;background:#111119;border-bottom:1px solid #ffffff0a;overflow-x:auto}
.t{padding:13px 20px;font-size:11px;font-weight:600;color:#444;cursor:pointer;border:none;background:none;border-bottom:2px solid transparent;white-space:nowrap}.t:hover{color:#777}.t.on{color:#6c63ff;border-bottom-color:#6c63ff}
.mn{max-width:940px;margin:0 auto;padding:28px 20px}
.tt{font-size:20px;font-weight:700;margin-bottom:3px}.td{font-size:12px;color:#444;margin-bottom:20px}
.cd{background:#111119;border:1px solid #ffffff0a;border-radius:12px;padding:20px;margin-bottom:14px}
.lb{font-family:'JetBrains Mono';font-size:8px;font-weight:600;color:#444;letter-spacing:2px;text-transform:uppercase;margin-bottom:5px}
.rw{display:flex;gap:12px;flex-wrap:wrap;margin-bottom:12px;align-items:end}.co{display:flex;flex-direction:column;gap:4px;flex:1;min-width:120px}
.sl{background:#19192a;border:1px solid #ffffff0a;border-radius:7px;padding:9px 10px;color:#eee;font-size:13px;width:100%;outline:0;font-family:'Sora'}.sl:focus{border-color:#6c63ff}.sl option{background:#111119}
.rn{-webkit-appearance:none;width:100%;height:3px;border-radius:3px;background:#222;outline:0}.rn::-webkit-slider-thumb{-webkit-appearance:none;width:14px;height:14px;border-radius:50%;background:#6c63ff;cursor:pointer}
.ta{background:#19192a;border:1px solid #ffffff0a;border-radius:10px;padding:14px;color:#eee;font-size:13px;line-height:1.7;width:100%;min-height:130px;resize:vertical;outline:0;font-family:'Sora'}.ta:focus{border-color:#6c63ff}
.ci{background:#19192a;border:1px solid #ffffff0a;border-radius:10px;padding:14px;color:#eee;font-family:'Sora';font-size:22px;width:100%;text-align:center;font-weight:700;outline:0}.ci:focus{border-color:#6c63ff}.ci::placeholder{color:#333;font-size:14px;font-weight:400}
.bt{display:flex;align-items:center;justify-content:center;width:100%;padding:13px;border:0;border-radius:10px;background:linear-gradient(135deg,#6c63ff,#00d4aa);color:#fff;font-family:'Sora';font-size:12px;font-weight:600;cursor:pointer;transition:.2s}.bt:hover:not(:disabled){opacity:.9}.bt:disabled{opacity:.3;cursor:not-allowed}.bt2{background:linear-gradient(135deg,#ff6b6b,#ffa07a)}
.bs{display:inline-flex;align-items:center;gap:3px;padding:5px 11px;border:1px solid #ffffff0a;border-radius:5px;background:#19192a;color:#777;font-size:11px;font-weight:600;cursor:pointer;font-family:'Sora'}.bs:hover{border-color:#6c63ff;color:#6c63ff}.bs.ok{border-color:#00d4aa;color:#00d4aa}
.ri{background:#19192a;border:1px solid #ffffff0a;border-radius:8px;padding:10px 14px;display:flex;align-items:center;justify-content:space-between;margin-bottom:5px}.ri:hover{border-color:#ffffff12}
.rn2{font-family:'JetBrains Mono';font-size:9px;color:#6c63ff;background:rgba(108,99,255,.08);padding:3px 7px;border-radius:4px}.rd{font-family:'JetBrains Mono';font-size:10px;color:#444}
.pb{padding:3px 10px;border-radius:5px;border:1px solid #ffffff0a;background:#111119;color:#6c63ff;font-family:'JetBrains Mono';font-size:9px;cursor:pointer}.pb:hover{border-color:#6c63ff}.pb.on{color:#ff6b6b;border-color:#ff6b6b}
.sb{padding:10px;border-radius:7px;margin-top:7px;border-left:3px solid #6c63ff;background:rgba(108,99,255,.03)}.sb.g{border-left-color:#00d4aa}.sb.r{border-left-color:#ff6b6b}.sb.y{border-left-color:#ffd93d}
.sbl{font-family:'JetBrains Mono';font-size:7px;letter-spacing:2px;text-transform:uppercase;margin-bottom:3px;color:#6c63ff}.sb.g .sbl{color:#00d4aa}.sb.r .sbl{color:#ff6b6b}.sb.y .sbl{color:#ffd93d}
.sbt{font-size:12px;line-height:1.5}.sba{display:flex;justify-content:flex-end;margin-top:4px}
.tg{padding:3px 8px;background:rgba(108,99,255,.05);border:1px solid #ffffff0a;border-radius:12px;font-family:'JetBrains Mono';font-size:9px;color:#6c63ff;cursor:pointer}.tg:hover{border-color:#6c63ff}
.er{background:rgba(255,107,107,.05);border:1px solid rgba(255,107,107,.15);border-radius:7px;padding:10px;color:#ff6b6b;font-size:11px;margin-top:10px;font-family:'JetBrains Mono'}
@media(max-width:700px){.rw{flex-direction:column}.hd{padding:10px 14px}.tb{padding:0 14px}.mn{padding:16px}}`;

export default function App(){
  const[tab,setTab]=useState(0);
  const[la,setLa]=useState("pt");
  const tabs=["Audio Split","Agente B-Rolls","Camuflagem","Calculadora"];
  return<><style>{css}</style><div>
    <header className="hd"><div className="lo"><h1>DR SCALE <span style={{fontWeight:400,fontSize:11,color:"#333",letterSpacing:4,marginLeft:8,fontFamily:"'JetBrains Mono'"}}>LAB</span></h1></div><div style={{display:"flex",gap:8,alignItems:"center"}}><span style={{fontSize:9,color:"#00d4aa",fontFamily:"'JetBrains Mono'"}}>● ONLINE</span><select value={la} onChange={e=>setLa(e.target.value)} style={{background:"#19192a",border:"1px solid #ffffff0a",borderRadius:5,padding:"4px 8px",color:"#eee",fontSize:11,cursor:"pointer",outline:"none"}}><option value="pt">PT</option><option value="en">EN</option></select></div></header>
    <nav className="tb">{tabs.map((n,i)=><button key={i} className={`t${tab===i?" on":""}`} onClick={()=>setTab(i)}>{n}</button>)}</nav>
    <main className="mn">{tab===0&&<SP la={la}/>}{tab===1&&<BR la={la}/>}{tab===2&&<CA la={la}/>}{tab===3&&<CL la={la}/>}</main>
  </div></>;
}