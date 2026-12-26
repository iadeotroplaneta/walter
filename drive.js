// Drive (a través del conector de la cuenta) y memoria del móvil.
// Safari a veces pierde los archivos (Blob) guardados en IndexedDB: «The object can not be found here».
// Por eso aquí nunca se guarda un Blob: se parte en trozos de bytes, y al acabar se comprueba que están todos.
// Con límite de tiempo: a veces Safari no contesta al abrir la memoria, y la app no puede quedarse esperando.
const limite=(p,ms)=>new Promise((ok,no)=>{const t=setTimeout(()=>no(Error('la memoria del móvil no responde')),ms);p.then(v=>{clearTimeout(t);ok(v)},e=>{clearTimeout(t);no(e)})});
const Memo=(()=>{let db;const T=4194304,abrir=()=>limite(abre1(),5000).catch(e=>{db=null;throw e}),abre1=()=>db||(db=new Promise((ok,no)=>{const r=indexedDB.open('walter',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>{r.result.onclose=()=>db=null;ok(r.result)};r.onerror=()=>{db=null;no(r.error)}}));
const op=(modo,f)=>abrir().then(d=>new Promise((ok,no)=>{const t=d.transaction('kv',modo),r=f(t.objectStore('kv'));t.oncomplete=()=>ok(r&&r.result);t.onerror=t.onabort=()=>no(t.error||Error('sin espacio'))}));
const crudo=k=>limite(op('readonly',s=>s.get(k)),10000),rango=k=>IDBKeyRange.bound(k+'#',k+'#\uffff');let serie=0;
async function pon(k,v){
  let g=v;if(v instanceof Blob||(v&&typeof v==='object'&&!Array.isArray(v)&&Object.values(v).some(x=>x instanceof Blob))){
    const id=Date.now().toString(36)+(serie++),parte=async(b,c)=>{const n=Math.ceil(b.size/T);for(let i=0;i<n;i++){const ab=await b.slice(i*T,(i+1)*T).arrayBuffer();await op('readwrite',s=>s.put(ab,k+'#'+id+c+i))}return{__trozos:n,id:id+c,type:b.type,size:b.size}};
    if(v instanceof Blob)g=await parte(v,'u');else{g={...v};let c=0;for(const p in v)if(v[p]instanceof Blob)g[p]=await parte(v[p],'c'+c+++'_')}
    for(const m of[g,...Object.values(g)])if(m&&m.__trozos!=null){let n=0;for(let i=0;i<m.__trozos;i++)n+=((await crudo(k+'#'+m.id+i))||{}).byteLength||0;if(n!==m.size)throw Error('faltan datos')}   // si falta algo, falla aquí y no se da por guardado
    await op('readwrite',s=>s.put(g,k));
    const ks=await op('readonly',s=>s.getAllKeys(rango(k)));for(const x of ks)if(!x.startsWith(k+'#'+id))await op('readwrite',s=>s.delete(x));return}
  await op('readwrite',s=>s.put(g,k))}
async function arma(k,g){const une=async m=>{const P=[];for(let i=0;i<m.__trozos;i++){const b=await crudo(k+'#'+m.id+i);if(!b)throw Error('faltan datos');P.push(new Blob([b]))}const b=new Blob(P,{type:m.type});if(b.size!==m.size)throw Error('faltan datos');return b};
  if(g&&g.__trozos!=null)return une(g);if(g&&typeof g==='object'&&!Array.isArray(g)&&!(g instanceof Blob)){const o={...g};for(const p in g)if(g[p]&&g[p].__trozos!=null)o[p]=await une(g[p]);return o}return g}
// Solo los bytes de a hasta z, sin montar el archivo entero: un vídeo completo puede dejar al iPhone sin memoria.
async function trozo(k,m,a,z){if(m instanceof Blob)return m.slice(a,z);z=Math.min(z,m.size);const P=[];
  for(let i=Math.floor(a/T);i*T<z;i++){const b=await crudo(k+'#'+m.id+i);if(!b)throw Error('faltan datos');P.push(b.slice(Math.max(0,a-i*T),Math.min(T,z-i*T)))}
  const b=new Blob(P,{type:m.type});if(b.size!==z-a)throw Error('faltan datos');return b}
return{pon,trozo,ficha:crudo,lee:k=>crudo(k).then(g=>arma(k,g)).catch(()=>undefined),quita:k=>op('readwrite',s=>{s.delete(rango(k));return s.delete(k)}),claves:()=>limite(op('readonly',s=>s.getAllKeys()),10000).then(l=>l.filter(k=>!k.includes('#')))}})();

const Drive=(()=>{
const S='Google Drive',CARPETA='application/vnd.google-apps.folder';let mcp,ficheros=false,modosDe=null,listo;
const conectar=()=>listo||(listo=(async()=>{mcp=window.claude?await window.claude.use('mcp'):null;if(!mcp){listo=null;throw{code:'capability_disabled'}}
  try{const l=await mcp.listTools();ficheros=!!l.fileArgs;modosDe=l.modos}catch(e){}})());
const datos=r=>{let p=r.payload;if(p==null){const t=(r.content||[]).find(b=>b.type==='text');p=t&&t.text}if(typeof p==='string')try{p=JSON.parse(p)}catch(e){}return p};
// Con poca cobertura una llamada puede quedarse colgada para siempre: tiene un tope de tiempo.
const tope=(p,ms)=>limite(p,ms).catch(e=>{throw/no responde/.test(e&&e.message)?{code:'server_unavailable'}:e});
async function llama(t,i,lectura){if(navigator.onLine===false)throw{code:'sin_red'};await tope(conectar(),70000);
  try{return await tope(mcp.callTool(S,t,i,lectura?{cache:false}:undefined),lectura?45000:300000)}
  catch(e){if(!lectura||!e.retryable)throw e;await new Promise(r=>setTimeout(r,Math.min(e.retryAfterMs||1500,15000)));return tope(mcp.callTool(S,t,i,{cache:false}),45000)}}
async function buscar(query){const out=new Map();let tk;
  for(let n=0;n<400;n++){const p=datos(await llama('search_files',{query,pageSize:100,excludeContentSnippets:true,...(tk?{pageToken:tk}:{})},true))||{},f=p.files||[],antes=out.size;f.forEach(x=>out.set(x.id,x));tk=p.nextPageToken;if(!tk||!f.length||out.size===antes)break}
  return[...out.values()]}
async function arbol(){
  const r=(await buscar("title = 'IA de otro planeta' and mimeType = '"+CARPETA+"'"))[0];if(!r)throw{code:'sin_carpeta'};
  return montar(await buscar("'"+r.id+"' in ancestors and mimeType != 'application/octet-stream'"),r.id)}
const nn=t=>(t||'').replace(/\s+/g,' ').trim();
function montar(F,raiz){
  const hijos=new Map();for(const f of F){if(!hijos.has(f.parentId))hijos.set(f.parentId,[]);hijos.get(f.parentId).push(f)}
  const de=(id,re)=>(hijos.get(id)||[]).filter(f=>f.mimeType===CARPETA).map(f=>({f,m:f.title.match(re)})).filter(x=>x.m),arch=id=>(hijos.get(id)||[]).filter(f=>f.mimeType!==CARPETA);
  const out=[];
  for(const a of de(raiz,/^(\d{4})$/))for(const m of de(a.f.id,/^(\d\d)-/))for(const d of de(m.f.id,/^(\d\d)-/))for(const v of de(d.f.id,/^V(\d+) - (.+)$/)){
    const A=arch(v.f.id),nom=A.map(x=>x.title);if(nom.includes('_ocultar.txt'))continue;   // vídeo pasado a otro día
    const completo=A.find(x=>x.title==='guion completo.txt');
    const tomas=de(v.f.id,/^T(\d+) - (.+)$/).map(t=>{const T=arch(t.f.id);return{id:t.f.id,k:+t.m[1],nombre:t.m[2],creada:t.f.createdTime,guion:T.find(x=>x.title==='guion.txt'),ficha:T.find(x=>x.title==='ficha.txt'),
      voces:voces(T),clips:clips(T),oculta:T.some(x=>x.title==='_ocultar.txt')}}).sort((p,q)=>p.k-q.k||q.creada.localeCompare(p.creada));
    out.push({id:v.f.id,n:+v.m[1],nombre:v.m[2],fecha:a.m[1]+'-'+m.m[1]+'-'+d.m[1],subir:(nom.map(x=>x.match(/^_subir_(\d{4}-\d\d-\d\d)\.txt$/)).filter(Boolean).map(x=>x[1]).sort().pop())||'',
      montado:nom.includes('_montado.txt')||nom.includes('final.mp4'),subido:nom.includes('_subido.txt'),marcas:A.filter(x=>x.title[0]==='_').map(x=>({id:x.id,title:x.title})),completo,tomas})}
  return out}
// Un vídeo grande va en trozos «toma.mp4.p01de05». El 01 se sube el último: si está, están todos.
// El árbol no pide los demás trozos (octet-stream), porque pueden ser más de cien.
function clips(T){const ok=T.filter(x=>/\.(mp4|mov|m4v|webm)$/i.test(x.title)).map(x=>x.title),g={};
  for(const x of T){const m=x.title.match(/^(.+\.(?:mp4|mov|m4v|webm))\.p(\d+)de(\d+)$/i);if(m){const k=m[1]+'|'+m[3];(g[k]=g[k]||{n:m[1],t:+m[3],s:new Set()}).s.add(+m[2])}}
  for(const k in g)if(g[k].s.has(1))ok.push(g[k].n);return ok}
// Las voces, igual: enteras o en trozos. ids: lo que hay que bajar, en orden.
function voces(T){const V=T.filter(x=>/^voz_.*\.wav$/i.test(x.title)).map(x=>({title:x.title,id:x.id,ids:[x.id]})),g={};
  for(const x of T){const m=x.title.match(/^(voz_.+\.wav)\.p(\d+)de(\d+)$/i);if(m){const k=m[1]+'|'+m[3];(g[k]=g[k]||{title:m[1],n:+m[3],p:[]}).p[m[2]-1]=x.id}}
  for(const k in g){const p=g[k].p.filter(Boolean);if(p.length===g[k].n)V.push({title:g[k].title,id:p[0],ids:p});else if(g[k].p[0])V.push({title:g[k].title})}
  return V.sort((p,q)=>q.title.localeCompare(p.title))}
// Las tomas viejas que quedaron en la carpeta no se enseñan: si una ya tiene el guion entero, es la única.
async function limpiarViejas(v){
  let L=v.tomas.filter((t,i,a)=>!t.oculta&&a.findIndex(u=>u.k===t.k&&!u.oculta)===i);
  if(L.length>1&&v.completo){const c=nn(await texto(v.completo));for(const t of L)if(t.guion&&nn(await texto(t.guion))===c&&c)return[t]}
  return L}
async function texto(f){if(!f)return'';const k='txt:'+f.id+':'+f.modifiedTime,ya=await Memo.lee(k);if(ya!=null)return ya;let r;
  try{r=await llama('read_file_content',{fileId:f.id},true)}
  catch(e){const v=(await Memo.claves().catch(()=>[])).filter(x=>x.startsWith('txt:'+f.id+':')).sort().pop(),t=v&&await Memo.lee(v);if(t!=null)return t;throw e}   // sin red vale el último que se bajó
  const p=datos(r),t=(typeof p==='string'?p:p&&p.fileContent||'').replace(/\r/g,'').replace(/[ \t]+\n/g,'\n').replace(/\\([^\w\s])/g,'$1').replace(/\n{3,}/g,'\n\n').trim();
  Memo.pon(k,t).catch(()=>{});return t}
async function bajar(id){const r=await llama('download_file_content',{fileId:id},true),p=datos(r)||{};
  let b=typeof p.content==='string'&&p.content.length>60?p.content:'';if(!b)for(const c of r.content||[])if(c.resource&&c.resource.blob)b=c.resource.blob;
  if(!b)throw{code:'sin_contenido'};const s=atob(b.replace(/-/g,'+').replace(/_/g,'/')),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return new Blob([u])}
const bajarTodo=async ids=>{const b=[];for(const id of ids)b.push(await bajar(id));return new Blob(b)};
const vocesDe=async id=>voces(await buscar("parentId = '"+id+"' and title contains 'voz_'")).filter(v=>v.ids);
const marca=(padre,title)=>llama('create_file',{title,parentId:padre,textContent:'Marca de la App de Walter',contentMimeType:'text/plain',disableConversionToGoogleType:true}).then(datos);
const tirar=id=>llama('trash_file',{fileId:id});
const b64=b=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result.slice(r.result.indexOf(',')+1));r.onerror=()=>no(r.error);r.readAsDataURL(b)});
const MB=1048576;
// Prueba lo más grande que admite el conector y va bajando si lo rechaza. e.hechos: trozos que Drive ya ha
// confirmado (nombre -> id), para seguir donde se quedó aunque se cierre la app.
async function subir(e,avisa,guarda){
  if(navigator.onLine===false)throw{code:'sin_red'};await tope(conectar(),70000);const modos=modosDe||[...(ficheros?[[20*MB,1],[8*MB,1]]:[]),[700*1024,0]];let ult;e.hechos=e.hechos||{};
  for(const[tam,fich]of modos){
    const n=Math.ceil(e.blob.size/tam),nom=i=>n>1?e.nombre+'.p'+String(i+1).padStart(2,'0')+'de'+String(n).padStart(2,'0'):e.nombre;
    const uno=async i=>{if(e.hechos[nom(i)])return;const tr=await Memo.trozo(e.k,e.blob,i*tam,(i+1)*tam),cont=fich?{$file:{data:tr,name:'trozo.'+e.nombre.split('.').pop(),type:e.tipo}}:await b64(tr);
      const f=datos(await llama('create_file',{title:nom(i),parentId:e.carpeta,base64Content:cont,contentMimeType:i?'application/octet-stream':e.tipo,disableConversionToGoogleType:true}));
      if(!f||!f.id||(f.fileSize!=null&&+f.fileSize!==tr.size))throw{code:'sin_confirmar'};
      e.hechos[nom(i)]=f.id;await guarda(e.hechos);avisa(Object.keys(e.hechos).filter(k=>k.endsWith('de'+String(n).padStart(2,'0'))).length/n)};
    try{
      if(n>1){let sig=1,mal=null;await Promise.all([0,1,2].map(async()=>{while(sig<n&&!mal){const i=sig++;try{await uno(i)}catch(x){mal=x}}}));if(mal)throw mal}
      await uno(0);avisa(1);return Array.from({length:n},(_,i)=>e.hechos[nom(i)])}
    catch(x){ult=x;if(!['bad_request','tool_error','transform_error','upstream_error','capability_disabled','server_unavailable'].includes(x&&x.code))throw x}}
  throw ult}
const fallo=e=>e&&e.name==='NotFoundError'?'El iPhone ha perdido ese archivo de la app.':({needs_reauth:'Google Drive ha caducado. Vuelve a conectarlo en claude.ai, Ajustes, Conectores.',server_not_connected:'Google Drive no está conectado. Conéctalo en claude.ai, Ajustes, Conectores.',selection_required:'Tienes dos Google Drive conectados. Elige uno cuando te lo pregunte.',not_in_manifest:'La app no tiene permiso para usar tu Drive. Recarga y pulsa Permitir.',blocked_by_policy:'Este permiso de Drive está apagado en tus conectores.',approval_required:'Falta tu permiso para guardar en Drive. Vuelve a pulsar y acepta.',capability_disabled:'Aquí no hay conexión con Drive. Abre la app en Safari con tu cuenta de Claude.',not_granted:'La app no tiene permiso para usar tu Drive. Recarga y pulsa Permitir.',sin_red:'No hay conexión.',sin_puente:'Falta conectar la app con tu Drive. Ciérrala y ábrela para pegar el enlace.',no_cabe:'No hay sitio en el móvil para un audio.',sin_confirmar:'Drive aún no confirma que haya llegado. Lo vuelvo a mirar en un minuto.',sin_carpeta:'No encuentro la carpeta «IA de otro planeta» en tu Drive.',response_too_large:'Ese archivo es demasiado grande para bajarlo aquí.',rate_limited:'Drive pide ir más despacio. Espera un minuto.',server_unavailable:'Drive no responde. Prueba dentro de un momento.'}[e&&e.code]||'Drive ha fallado: '+((e&&(e.message||e.code))||'sin conexión'));
const tieneTexto=async f=>!f||await Memo.lee('txt:'+f.id+':'+f.modifiedTime)!=null;
return{tieneTexto,vocesDe,arbol,montar,clips,limpiarViejas,texto,bajar:bajarTodo,marca,tirar,subir,fallo}})();
