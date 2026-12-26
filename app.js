{
const $=i=>document.getElementById(i),h=(t,p={},...k)=>{const e=document.createElement(t);for(const a in p){if(a==='class')e.className=p[a];else if(a.startsWith('on'))e[a]=p[a];else if(a in e&&a!=='style')e[a]=p[a];else e.setAttribute(a,p[a])}e.append(...k.flat().filter(x=>x!=null&&x!==false));return e};
const DIAS=['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'],MES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'),mm=s=>{s=Math.max(0,s);return Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0')};
const lunes=d=>{const x=new Date(d);x.setHours(12,0,0,0);x.setDate(x.getDate()-(x.getDay()+6)%7);return x};
const EST={audio:['Sin audio','#ff4d67'],grabar:['Sin grabar','#ff9d4d'],montar:['Sin montar','#c56bff'],subir:['Sin subir','#6ad7ff'],subido:['Subido','#8dff6a'],grabada:['Grabada','#8dff6a']};
const chip=e=>h('span',{class:'est',style:'--c:'+EST[e][1]},EST[e][0]);
let V=[],semana=lunes(new Date()),vista={n:'semana'},cargando=false,cola=[],subiendo=false,actual=null,otra=0,memo={},cierra=null,abriendo=true,ilegibles=0,maleta={n:'nada'},haciendo=false,vozGuardada=null;
const avisa=(t,mal)=>{$('aviso').hidden=!t;$('aviso').textContent=t||'';$('aviso').className=mal?'mal':''};
const espera=ms=>new Promise(r=>setTimeout(r,ms));
const ajuste=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem('w:'+k));localStorage.setItem('w:'+k,JSON.stringify(v))}catch(e){return null}};

// ---------- estado (lo de Drive más lo que aún está subiendo)
const enCola=(id,t)=>cola.some(e=>e.carpeta===id&&e.que===t);
const tieneVoz=t=>t.voces.length>0||enCola(t.id,'voz')||!!memo['voz:'+t.id],tieneClip=t=>t.clips.length>0||enCola(t.id,'clip');
const estToma=t=>tieneClip(t)?'grabada':tieneVoz(t)?'grabar':'audio';
function estVideo(v){if(v.subido)return'subido';if(v.montado)return'subir';const e=v.ver.map(estToma);return e.includes('audio')?'audio':e.includes('grabar')||!e.length?'grabar':'montar'}

async function cargar(){
  if(cargando)return;cargando=true;$('sync').disabled=true;$('sync').textContent='Leyendo…';
  try{const L=await Drive.arbol();for(const v of L)v.ver=await Drive.limpiarViejas(v);V=L;avisa('');await Memo.pon('arbol',V).catch(()=>{})}
  catch(e){if(e&&e.code==='sin_red')avisa('');else avisa(Drive.fallo(e)+(V.length?' Te enseño lo último que leí.':''),1)}
  cargando=false;$('sync').disabled=false;$('sync').textContent='Sincronizar';pinta();vaciar();llenar()}

// ---------- maleta: todo lo que hace falta para grabar sin cobertura, bajado al móvil y comprobado leyéndolo de él
const porGrabar=()=>{const hoy=new Date();hoy.setDate(hoy.getDate()-7);return V.filter(v=>!v.subido&&!v.montado&&v.fecha>=iso(hoy)&&(!v.ver.length||!v.ver.every(tieneClip)))};
async function llenar(){
  if(haciendo||!$('lleno').hidden)return;haciendo=true;const L=porGrabar(),T=L.flatMap(v=>v.ver);let audios=0,faltan=0,porque='';maleta={n:'baja',hechas:0,total:T.length};pintaMaleta();
  for(const t of T){if(!$('lleno').hidden){maleta={n:'nada'};haciendo=false;return}   // no estorbar mientras graba; sigue al salir
    try{await Drive.texto(t.guion);await Drive.texto(t.ficha);if(!await Drive.tieneTexto(t.guion)||!await Drive.tieneTexto(t.ficha))throw{code:'sin_red'};
      if(tieneVoz(t)){await vozDe(t);await vozGuardada;const z=await Memo.lee('voz:'+t.id);if(!z||!z.limpia||!z.walter)throw{code:'no_cabe'};audios++}}
    catch(e){faltan++;porque=Drive.fallo(e)}
    maleta.hechas++;pintaMaleta()}
  maleta=faltan?{n:'falta',faltan,porque}:{n:'lista',videos:L.length,tomas:T.length,audios};
  try{const q=await navigator.storage.estimate();maleta.libre=(q.quota-q.usage)/1e9}catch(e){}
  haciendo=false;pintaMaleta()}
function pintaMaleta(){const c=$('maleta');if(!c)return;const m=maleta,sin=navigator.onLine===false,suelta=!!(window.PUENTE&&PUENTE.offline),s=(n,a,b)=>n+' '+(n===1?a:b),P=[];
  c.hidden=!V.length||(m.n==='nada'&&!sin);
  if(sin)P.push(h('b',{},'Sin conexión: puedes grabar igual'),h('p',{class:'gris'},'Todo se guarda en el móvil.'+(suelta?' Si se cierra, vuelve a abrirla.':' No cierres ni recargues esta página hasta tener cobertura.')));
  if(m.n==='baja')P.push(h('b',{},'Guardando en el móvil… '+m.hechas+' de '+m.total),h('p',{class:'gris'},'No salgas de casa todavía.'));
  if(m.n==='falta')P.push(h('b',{class:'mal'},'Falta por bajar: '+s(m.faltan,'toma','tomas')),h('p',{class:'gris'},m.porque+(sin?'':' Pulsa Sincronizar.')));
  if(m.n==='lista'){if(!m.tomas)P.push(h('b',{},'No queda nada por grabar'));else P.push(h('b',{},'Listo para grabar sin cobertura'),h('p',{class:'gris'},'En el móvil: '+s(m.videos,'vídeo','vídeos')+', '+s(m.tomas,'toma con su guion','tomas con su guion')+' y '+s(m.audios,'audio','audios')+'.'+(sin?'':suelta?' Aunque la cierres, se abre sin cobertura.':' Deja esta página abierta: sin cobertura no se puede volver a abrir.')));
    if(m.libre<2)P.push(h('p',{class:'mal'},'Queda poco sitio en el móvil para vídeos. Libera espacio antes de salir.'))}
  c.replaceChildren(...P)}

// ---------- cola de subida: lo aceptado se guarda en el móvil y sube en cuanto se puede
async function encolar(e){const k='cola:'+Date.now()+Math.random().toString(36).slice(2,6);await Memo.pon(k,e);cola.push({...e,k});pinta();vaciar()}
async function vaciar(){
  if(subiendo||!cola.length)return;subiendo=true;clearTimeout(otra);
  for(const e of[...cola]){e.error='';actual=e;pintaCola();
    try{const ids=await Drive.subir(e,p=>{e.p=p;pintaCola()},x=>Memo.pon('prog:'+e.k,x).catch(()=>{}));await Memo.quita(e.k);await Memo.quita('prog:'+e.k);cola=cola.filter(x=>x!==e);
      const t=new Set(V.flatMap(v=>v.tomas.concat(v.ver)).filter(t=>t.id===e.carpeta));t.forEach(t=>{if(e.que==='clip')t.clips.push(e.nombre);else t.voces.unshift({title:e.nombre,id:ids[0],ids})});Memo.pon('arbol',V).catch(()=>{});pinta()}
    catch(x){e.error=Drive.fallo(x)}}
  subiendo=false;actual=null;pintaCola();if(cola.length&&navigator.onLine!==false)otra=setTimeout(vaciar,60000)}
function pintaCola(){const c=$('cola');if(!c)return;c.hidden=!cola.length;if(!cola.length)return;const e=actual||cola[0];
  c.replaceChildren(h('b',{},e.error?'Pendiente de subir a Drive: '+cola.length:'Subiendo a Drive… '+Math.round((e.p||0)*100)+' %'),h('p',{class:'gris'},e.error?e.error+' Está guardado en el móvil y subirá solo cuando haya conexión.':'Está guardado en el móvil. Si cierras la app, seguirá al volver a abrirla.'),e.error?h('button',{onclick:vaciar},'Reintentar'):h('div',{class:'barra'},h('i',{style:'width:'+(e.p||0)*100+'%'})))}

// ---------- copias de seguridad
// Borrador: lo grabado se guarda nada más parar, antes de revisarlo. Copia: un archivo aparte, fuera del navegador.
const borrador=(t,que)=>'borrador:'+t.id+':'+que;
const guardaBorrador=(t,que,v)=>Memo.pon(borrador(t,que),v).then(()=>{memo[borrador(t,que)]=1;return true},()=>false);
const tiraBorrador=(t,que)=>{delete memo[borrador(t,que)];return Memo.quita(borrador(t,que)).catch(()=>{})};
async function copia(b,nombre){try{const d=window.claude&&await window.claude.use('downloads');if(!d)return false;await d.save({filename:nombre,data:b});return true}catch(e){return false}}
const quiereCopia=()=>{const i=h('input',{type:'checkbox',id:'copia',checked:ajuste('copia')!==false,onchange(){ajuste('copia',i.checked)}});return{i,l:h('label',{class:'tic'},i,'Guardar también una copia en Archivos')}};

// ---------- pantallas
function ir(v){vista=v;try{sessionStorage.setItem('vista',JSON.stringify(v))}catch(e){}scrollTo(0,0);pinta()}
const video=()=>V.find(v=>v.id===vista.v),toma=()=>{const v=video();return v&&v.ver.find(t=>t.id===vista.t)};
$('atras').onclick=()=>ir(vista.n==='toma'?{n:'video',v:vista.v}:{n:'semana'});$('sync').onclick=cargar;
async function pinta(){
  const a=$('app');$('atras').hidden=vista.n==='semana';
  if(vista.n!=='semana'&&!video())vista={n:'semana'};if(vista.n==='toma'&&!toma())vista={n:'video',v:vista.v};
  const c=h('div',{id:'cola',class:'portal',style:'display:grid;gap:8px',hidden:true});
  let P;try{P=vista.n==='semana'?pSemana():vista.n==='video'?pVideo(video()):pToma(video(),toma())}catch(e){P=[h('p',{class:'mal'},'No he podido enseñar esto: '+(e.message||e)),h('button',{onclick:()=>ir({n:'semana'})},'Volver a la semana')]}
  a.replaceChildren(c,...P.filter(Boolean));if(!cola.length)c.style.display='none';pintaCola();pintaMaleta()}

function pSemana(){
  const fin=new Date(semana);fin.setDate(fin.getDate()+6);const esta=iso(semana)===iso(lunes(new Date()));
  $('tit').textContent=esta?'Esta semana':semana.getDate()+(semana.getMonth()!==fin.getMonth()?' '+MES[semana.getMonth()].slice(0,3):'')+' al '+fin.getDate()+' '+MES[fin.getMonth()].slice(0,3);
  const mueve=n=>()=>{semana.setDate(semana.getDate()+n);pinta()},filas=[];
  for(let i=0;i<7;i++){const d=new Date(semana);d.setDate(d.getDate()+i);const f=iso(d);
    const L=V.filter(v=>v.fecha===f||v.subir===f).sort((p,q)=>p.n-q.n);
    filas.push(h('div',{class:'dia'+(f===iso(new Date())?' hoy':'')},h('div',{class:'fecha'},DIAS[d.getDay()],h('b',{},d.getDate())),h('div',{class:'lista'},L.length?L.map(v=>{const g=v.ver.filter(tieneClip).length;
      return h('button',{class:'ficha',onclick:()=>ir({n:'video',v:v.id})},h('b',{},v.nombre),chip(estVideo(v)),h('span',{class:'gris'},(v.fecha===f?'Grabar':'')+(v.fecha===f&&v.subir===f?' y subir':v.subir===f?'Subir':'')+' · '+g+' de '+v.ver.length+(v.ver.length===1?' toma grabada':' tomas grabadas')))}):h('span',{class:'nada'},'Nada'))))}
  return[h('div',{id:'maleta',class:'portal',style:'display:grid;gap:8px',hidden:true}),h('div',{class:'fila'},h('button',{onclick:mueve(-7)},'‹ Antes'),h('button',{disabled:esta,onclick(){semana=lunes(new Date());pinta()}},'Hoy'),h('button',{onclick:mueve(7)},'Después ›')),ilegibles>0&&h('p',{class:'mal'},(ilegibles===1?'Hay una grabación guardada que el móvil no me deja leer ahora.':'Hay '+ilegibles+' grabaciones guardadas que el móvil no me deja leer ahora.')+' No se ha borrado. Cierra la app y ábrela otra vez.'),!V.length&&h('p',{class:'gris'},cargando||abriendo?'Leyendo tus carpetas de Drive…':'Todavía no hay vídeos. Pulsa Sincronizar.'),h('div',{},filas)]}

async function cambiarMarca(v,patron,nueva,b){b.disabled=true;
  try{for(const m of v.marcas.filter(m=>patron.test(m.title))){await Drive.tirar(m.id);v.marcas=v.marcas.filter(x=>x!==m)}if(nueva){const f=await Drive.marca(v.id,nueva);v.marcas.push({id:f.id,title:nueva})}avisa('');return true}
  catch(e){avisa(Drive.fallo(e),1);return false}finally{b.disabled=false}}
function pVideo(v){
  $('tit').textContent=v.nombre;
  const tic=(txt,k)=>{const i=h('input',{type:'checkbox',id:'m-'+k,checked:v[k],async onchange(){const q=i.checked;if(await cambiarMarca(v,new RegExp('^_'+k+'\\.txt$'),q&&'_'+k+'.txt',i))v[k]=q;pinta()}});return h('label',{class:'tic'},i,txt)};
  const dia=h('input',{type:'date',id:'dia-subir',value:v.subir,style:'font:inherit;font-size:16px;min-height:48px;width:100%;background:var(--caja);color:var(--ink);border:1px solid var(--linea);border-radius:14px;padding:0 12px',async onchange(){const q=dia.value;if(await cambiarMarca(v,/^_subir_/,q&&'_subir_'+q+'.txt',dia))v.subir=q;pinta()}});
  return[h('div',{},chip(estVideo(v)),h('p',{class:'gris'},'Rodaje: '+v.fecha.split('-').reverse().join('/'))),
    h('h2',{},v.ver.length===1?'1 toma':v.ver.length+' tomas'),
    ...v.ver.map(t=>{const s=h('span',{class:'gris'});if(t.ficha)Drive.texto(t.ficha).then(x=>s.textContent=portal(x).n).catch(()=>{});return h('button',{class:'ficha',onclick:()=>ir({n:'toma',v:v.id,t:t.id})},h('b',{},'Toma '+t.k+' · '+t.nombre),chip(estToma(t)),s)}),
    h('label',{class:'op'},'Día de subida',dia),h('div',{},tic('Ya está montado','montado'),tic('Ya está subido','subido'))]}

const FORMA={'Rectángulo alto':[50,230,560,1060],'Rectángulo ancho':[50,170,980,620],'Cuadrado':[190,170,700,700],'Grande':[50,150,980,1180]};
function portal(f){const m=f.match(/^PORTAL:\s*(.+?)\.?\s*$/m);if(!m)return{n:'Sin portal'};const k=Object.keys(FORMA).find(x=>m[1].startsWith(x));return{n:'Portal: '+m[1],r:FORMA[k]}}
function dibujo(r){const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 1080 1920');s.setAttribute('aria-hidden','true');
  const y=r&&r[3]>1100?1500:1150;s.innerHTML='<rect x="15" y="15" width="1050" height="1890" rx="110" fill="#05080a" stroke="#c9d1d3" stroke-width="30"/>'+(r?'<rect x="'+r[0]+'" y="'+r[1]+'" width="'+r[2]+'" height="'+r[3]+'" rx="70" fill="#8dff6a"/>':'')+'<circle cx="540" cy="'+y+'" r="150" fill="#c56bff"/><path d="M280 1890V'+(y+390)+'q0-200 200-200h120q200 0 200 200V1890Z" fill="#c56bff"/>';return s}

// Guion -> trozos. [pausa 8] o cualquier [indicación] salen en morado; las pausas se respetan al limpiar el audio.
function partir(t){
  t=t.replace(/(¡Que no frena!)(?!\s*\[)/,'$1 [pausa 8]');const P=[],pausas=[];
  for(const x of t.split(/(\[[^\]]+\]|\(pausa[^)]*\))/i)){if(!x.trim())continue;
    if(/^[\[(]/.test(x)){const d=x.slice(1,-1),m=d.match(/pausa\D*(\d+(?:[.,]\d+)?)?/i);if(m){const s=m[1]?+m[1].replace(',','.'):2;pausas.push(s);P.push({d:'Pausa: cállate '+s+(s===1?' segundo':' segundos')})}else P.push({d})}else P.push({t:x.trim()})}
  return{P,pausas}}
const pintaGuion=P=>P.map(p=>p.d?h('span',{class:'dir'},p.d):p.t);

function pToma(v,t){
  $('tit').textContent='Toma '+t.k+' · '+t.nombre;
  const g=h('div',{class:'guion'},'Leyendo el guion…'),p=h('div'),f=h('p',{class:'gris'}),info=h('details',{},h('summary',{},'Cómo se graba'),f),voz=h('div'),b1=h('button',{class:tieneVoz(t)?'':'si',disabled:true},tieneVoz(t)?'Grabar otro audio':'Grabar audio'),b2=h('button',{class:tieneVoz(t)?'si':'',disabled:true},tieneClip(t)?'Grabar otro vídeo':'Grabar vídeo');
  Promise.all([Drive.texto(t.guion),Drive.texto(t.ficha)]).then(([a,b])=>{
    const G=partir(a||'Esta toma no tiene guion.');g.replaceChildren(...pintaGuion(G.P));b1.disabled=b2.disabled=false;b1.onclick=()=>grabarVoz(t,G);b2.onclick=()=>grabarVideo(t,G);
    const q=portal(b);p.replaceChildren(h('div',{class:'portal'},dibujo(q.r),h('div',{},h('b',{},q.n),h('p',{class:'gris'},q.r?'Deja libre la zona verde: ahí se abre el portal.':'Encuadre normal, sin dejar hueco.'))));
    f.textContent=b.replace(/^(SIN )?PORTAL:.*\n?(Deja hueco.*\n?)?/m,'').trim()}).catch(e=>g.replaceChildren(h('span',{class:'mal'},Drive.fallo(e))));
  if(tieneVoz(t)){const c=h('button',{style:'width:100%',async onclick(){c.disabled=true;c.textContent='Preparando…';try{await Audio2.despertar(false);const z=await vozDe(t);voz.replaceChildren(h('audio',{controls:true,src:URL.createObjectURL(z.walter),'aria-label':'Audio aceptado con la voz de Walter'}))}catch(e){c.disabled=false;c.textContent='Escuchar el audio aceptado';avisa(Drive.fallo(e),1)}}},'Escuchar el audio aceptado');voz.append(c)}
  const dos=que=>async v=>{const G=partir(await Drive.texto(t.guion).catch(()=>''));await Audio2.despertar(false);if(que==='voz')repasoVoz(t,G,await Audio2.muestras(v),v);else repasoVideo(t,G,v.bl,v.tipo,v.alto)};
  const pend=['voz','clip'].filter(q=>memo[borrador(t,q)]).map(q=>h('div',{class:'portal',style:'display:grid;gap:8px'},h('b',{},q==='voz'?'Tienes un audio sin revisar':'Tienes un vídeo sin revisar'),h('button',{class:'si',async onclick(){const v=await Memo.lee(borrador(t,q));try{await dos(q)(v)}catch(e){avisa('No he podido abrirlo: '+(e.message||e),1)}}},'Revisar')));
  const elige=(txt,tipo,f)=>{const i=h('input',{type:'file',accept:tipo,style:'width:100%;font-size:16px;min-height:44px',async onchange(){const x=i.files[0];if(!x)return;try{await f(x)}catch(e){avisa('No he podido abrir ese archivo: '+(e.message||e),1)}}});return h('label',{class:'op'},txt,i)};
  const rescate=h('details',{},h('summary',{},'Usar un archivo del móvil'),elige('Audio','audio/*,.m4a,.wav,.mp3',dos('voz')),elige('Vídeo','video/*',x=>dos('clip')({bl:x,tipo:/quicktime/.test(x.type)||/\.mov$/i.test(x.name)?'video/quicktime':x.type||'video/mp4',alto:null})));
  return[chip(estToma(t)),...pend,p,h('div',{class:'fila'},b1,b2),voz,tieneClip(t)&&h('button',{onclick:()=>verClip(t)},'Ver el último vídeo'),h('h2',{},'Guion'),g,info,rescate,
    h('button',{class:'gris',async onclick(e){e.target.disabled=true;try{await Drive.marca(t.id,'_ocultar.txt');v.ver=v.ver.filter(x=>x!==t);t.oculta=true;ir({n:'video',v:v.id})}catch(x){avisa(Drive.fallo(x),1);e.target.disabled=false}}},'Quitar esta toma de la app')]}

async function vozDe(t){   // {limpia, walter} como WAV; si lo del móvil falta o no se puede leer, se baja de Drive
  let z=await Memo.lee('voz:'+t.id),ult=t.voces[0];const guarda=()=>vozGuardada=Memo.pon('voz:'+t.id,z).then(()=>memo['voz:'+t.id]=1,()=>{});
  if(z&&(!ult||!ult.ids||enCola(t.id,'voz')||z.nombre>=ult.title))try{
    const x=await Audio2.muestras(z.limpia);if(z.efecto===Audio2.EFECTO){await z.walter.slice(0,64).arrayBuffer();return z}
    z={...z,walter:Audio2.wav(await Audio2.walter(x)),efecto:Audio2.EFECTO};guarda();return z}catch(e){}
  const e=cola.find(e=>e.carpeta===t.id&&e.que==='voz');let limpia,nombre;
  if(e)try{limpia=new Blob([await(await Memo.trozo(e.k,e.blob,0,e.blob.size)).arrayBuffer()],{type:'audio/wav'});nombre=e.nombre}catch(x){}
  if(!limpia){try{if(!ult||!ult.ids)ult=(await Drive.vocesDe(t.id))[0];if(!ult)throw{name:'NotFoundError'};limpia=await Drive.bajar(ult.ids);nombre=ult.title}
    catch(e){if(z&&z.efecto===Audio2.EFECTO)try{await Audio2.muestras(z.limpia);return z}catch(x){}throw e}}   // sin red, mejor el audio que ya había que ninguno
  z={nombre,limpia,walter:Audio2.wav(await Audio2.walter(await Audio2.muestras(limpia))),efecto:Audio2.EFECTO};guarda();return z}
async function verClip(t){const b=await Memo.lee('clip:'+t.id);if(!b)return avisa('Ese vídeo no está en este móvil. Míralo en Drive, en la carpeta de la toma.');abre();const u=URL.createObjectURL(b);$('lleno').append(h('video',{class:'ver',src:u,controls:true,playsInline:true}),h('button',{async onclick(e){const g=e.target;try{const d=window.claude&&await window.claude.use('downloads');if(!d)throw{code:'unavailable'};await d.save({filename:'toma_'+t.k+'_'+hora()+(b.type.includes('webm')?'.webm':'.mp4'),data:b});g.textContent='Guardado'}catch(x){g.textContent=x.code==='declined'?'No guardado. Pulsa para repetir':'Aquí no se puede guardar'}}},'Guardar también en el móvil'),h('button',{onclick(){URL.revokeObjectURL(u);cerrar()}},'Cerrar'))}

// ---------- pantalla completa
function abre(c=''){$('lleno').className=c;$('lleno').replaceChildren();$('lleno').hidden=false;document.body.style.overflow='hidden'}
function cerrar(){if(cierra){const f=cierra;cierra=null;f()}$('lleno').hidden=true;$('lleno').replaceChildren();document.body.style.overflow='';try{if(navigator.audioSession)navigator.audioSession.type='auto'}catch(e){}pinta();setTimeout(llenar,400)}
const permiso=(e,q)=>e.name==='NotAllowedError'?'No hay permiso para '+q+'. Abre la app en Safari, no en la app de Claude, y pulsa Permitir. Si ya lo has hecho, recarga la página.':e.name==='NotFoundError'?'No encuentro '+q+'.':'No he podido abrir '+q+': '+(e.message||e.code);
const formato=l=>l.find(t=>MediaRecorder.isTypeSupported(t))||'';
const MICRO={echoCancellation:false,noiseSuppression:false,autoGainControl:false};
const hora=()=>{const d=new Date();return iso(d)+'_'+[d.getHours(),d.getMinutes(),d.getSeconds()].map(x=>String(x).padStart(2,'0')).join('')};
async function despierto(){try{return await navigator.wakeLock.request('screen')}catch(e){return null}}

// ---------- grabar audio
function grabarVoz(t,G){
  abre();let flujo,rec,on=false,t0,reloj,vela,tam=ajuste('letra')||34;
  const lee=h('div',{class:'lee',style:'font-size:'+tam+'px'},pintaGuion(G.P)),est=h('span',{class:'past',role:'status'},'Lee el guion y pulsa Grabar'),b=h('button',{class:'rec'},'Grabar'),no=h('button',{class:'corto',onclick:()=>cerrar()},'Salir');
  const letra=n=>()=>{tam=Math.min(64,Math.max(22,tam+n));lee.style.fontSize=tam+'px';ajuste('letra',tam)};
  $('lleno').append(h('div',{class:'fila'},est,no),lee,h('div',{class:'fila',style:'flex:none'},h('button',{onclick:letra(-4),'aria-label':'Letra más pequeña'},'A−'),b,h('button',{onclick:letra(4),'aria-label':'Letra más grande'},'A+')));b.style.flex='none';
  cierra=()=>{on=false;clearInterval(reloj);if(rec&&rec.state!=='inactive'){rec.onstop=null;rec.stop()}flujo&&flujo.getTracks().forEach(x=>x.stop());vela&&vela.release()};
  b.onclick=async()=>{
    if(on){on=false;clearInterval(reloj);b.disabled=true;est.textContent='Poniendo la voz de Walter…';rec.stop();return}
    b.disabled=true;
    try{await Audio2.despertar(true);flujo=await navigator.mediaDevices.getUserMedia({audio:{...MICRO,channelCount:1}});
      if($('lleno').hidden){flujo.getTracks().forEach(x=>x.stop());return}
      const tr=[],m=formato(['audio/mp4','audio/webm;codecs=opus','audio/webm']);rec=new MediaRecorder(flujo,{mimeType:m||undefined,audioBitsPerSecond:256e3});
      rec.ondataavailable=e=>e.data.size&&tr.push(e.data);
      rec.onstop=async()=>{flujo.getTracks().forEach(x=>x.stop());vela&&vela.release();const cr=new Blob(tr,{type:rec.mimeType||'audio/mp4'});await guardaBorrador(t,'voz',cr);
        try{const x=await Audio2.muestras(cr);cierra=null;repasoVoz(t,G,x,cr)}catch(e){est.textContent='No he podido leer la grabación: '+(e.message||e);b.disabled=false;b.className='rec';b.textContent='Grabar'}};
      flujo.getAudioTracks()[0].onended=()=>on&&b.onclick();
      rec.start();on=true;t0=Date.now();vela=await despierto();b.className='rec on';b.textContent='Parar';lee.scrollTop=0;reloj=setInterval(()=>est.textContent='Grabando · '+mm((Date.now()-t0)/1000),250)}
    catch(e){flujo&&flujo.getTracks().forEach(x=>x.stop());est.textContent=permiso(e,'el micrófono')}b.disabled=false}}

async function repasoVoz(t,G,x,crudo){
  abre();try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch(e){}
  const cp=quiereCopia(),au=h('audio',{controls:true}),inf=h('p',{role:'status'},'Poniendo la voz de Walter…'),si=h('button',{class:'si',disabled:true},'Aceptar y subir'),cor=h('input',{type:'checkbox',id:'cortar',checked:true}),ori=h('input',{type:'checkbox',id:'orig'});let z,turno=0,U=[];
  const suelta=()=>{U.forEach(u=>URL.revokeObjectURL(u));U=[]};
  const hacer=async()=>{const n=++turno;si.disabled=true;inf.className='';inf.textContent='Poniendo la voz de Walter…';await espera(60);
    const r=Audio2.preparar(x,G.pausas,cor.checked);if(!r.x.length){inf.className='mal';inf.textContent='No se oye ninguna voz. Rechaza y vuelve a grabar.';return}
    const w=await Audio2.walter(r.x);if(n!==turno)return;z={limpia:Audio2.wav(r.x),walter:Audio2.wav(w),efecto:Audio2.EFECTO};suelta();U=[URL.createObjectURL(z.walter),URL.createObjectURL(z.limpia)];au.src=U[+ori.checked];si.disabled=false;
    inf.textContent='Has grabado '+mm(r.antes)+' y queda en '+mm(r.x.length/Audio2.SR)+'.'+(r.faltan>0?' Ojo: el guion pide '+G.pausas.length+(G.pausas.length===1?' pausa larga':' pausas largas')+' y no '+(r.faltan===1&&G.pausas.length===1?'la':'las')+' encuentro.':'');if(r.faltan>0)inf.className='mal'};
  cor.onchange=()=>hacer().catch(e=>inf.textContent='Ha fallado: '+e.message);ori.onchange=()=>{if(U.length)au.src=U[+ori.checked]};cierra=()=>{turno++;au.pause();suelta()};
  si.onclick=async()=>{si.disabled=true;const nombre='voz_'+hora()+'.wav';try{await Memo.pon('voz:'+t.id,{nombre,...z});memo['voz:'+t.id]=1;await encolar({carpeta:t.id,nombre,tipo:'audio/wav',que:'voz',blob:z.limpia});if(cp.i.checked&&crudo){inf.textContent='Guardado en la app. Acepta para tener la copia en Archivos.';await copia(crudo,'voz_'+hora()+(/webm/.test(crudo.type)?'.webm':'.m4a'))}await tiraBorrador(t,'voz');cerrar()}catch(e){inf.className='mal';inf.textContent='No cabe en el móvil. Libera espacio y pulsa otra vez. No cierres esta pantalla. '+(e&&e.message||'');si.disabled=false}};
  $('lleno').append(h('h2',{},'¿Te gusta?'),h('div',{class:'pie'},au,inf,h('label',{class:'tic'},cor,'Quitar las pausas, como el montador'),h('label',{class:'tic'},ori,'Oírlo sin la voz de Walter'),cp.l),h('div',{class:'fila',style:'flex:none'},h('button',{async onclick(){await tiraBorrador(t,'voz');cerrar();grabarVoz(t,G)}},'Rechazar y repetir'),si));
  hacer().catch(e=>{inf.className='mal';inf.textContent='Ha fallado: '+e.message})}

// ---------- grabar vídeo
async function grabarVideo(t,G){
  abre('cam');await Audio2.despertar(false).catch(()=>{});
  let cam,frontal=!!ajuste('frontal'),z=null,xl,xw,estado='nada',reloj,rec,F=[],lienzo=false,ab=0,urlPista='',N=0;
  const ver=h('video',{class:'fondo',playsInline:true,muted:true,autoplay:true}),est=h('span',{class:'past',role:'status'},'Abriendo la cámara…'),gran=h('div',{class:'gran'}),b=h('button',{class:'rec',disabled:true},'Grabar'),barra=h('div',{class:'barra',hidden:true},h('i')),gira=h('button',{class:'corto'},'Girar'),altavoz=h('audio',{preload:'auto'}),prueba=h('button',{},'Probar si se oye'),sal=h('button',{class:'corto',onclick:()=>cerrar()},'Salir');
  const sel=(id,l,o,d)=>{const s=h('select',{id,onchange(){ajuste(id,s.value)}},o.map(([v,n])=>h('option',{value:v},n)));const g=ajuste(id);s.value=o.some(x=>x[0]===g)?g:d;return{s,l:h('label',{class:'op'},l,s)}};
  const cuenta=sel('cuenta','Temporizador',[0,3,5,8,10,15,20,30,45,60].map(n=>[''+n,n?n+' segundos':'Sin espera']),'5'),fin=sel('fin','Al acabar el audio',[['3','Parar a los 3 s'],['5','Parar a los 5 s'],['10','Parar a los 10 s'],['0','Paro yo']],'5');
  const modo=sel('modo','Sonido del vídeo',[['pre','Solo el audio pregrabado'],['fusion','Pregrabado y real juntos'],['real','Solo el audio real']],'pre'),amb=h('input',{type:'range',id:'amb',min:0,max:150,value:ajuste('amb')??40,onchange(){ajuste('amb',+amb.value)}}),ambL=h('label',{class:'op'},'Volumen del audio real',amb);
  const M=()=>z?modo.s.value:'real',op=h('div',{class:'pie'},prueba,h('div',{class:'fila'},cuenta.l,fin.l),modo.l,ambL);
  $('lleno').append(altavoz,ver,h('div',{class:'fila'},est,gira,sal),gran,h('div',{class:'pie'},op,barra,b));
  const pon=()=>{prueba.hidden=modo.l.hidden=fin.l.hidden=!z;ambL.hidden=M()!=='fusion'};pon();
  const corta=()=>{cam&&cam.getTracks().forEach(x=>{x.onended=null;x.stop()});cam=null};
  async function abrir(){const n=++ab;b.disabled=true;corta();const mic=M()!=='pre';
    try{await Audio2.despertar(mic);
      // En horizontal a propósito: pedida en vertical, Safari 26 graba tumbado. Cámara y micro van en la misma petición.
      const pide=id=>navigator.mediaDevices.getUserMedia({video:{facingMode:frontal?'user':'environment',width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:30}},audio:mic?{...MICRO,...(id?{deviceId:{exact:id}}:{})}:false});
      let c=await pide();
      if(mic){const L=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audioinput'),ip=L.find(d=>/iphone|integrad|built-in/i.test(d.label)),ac=c.getAudioTracks()[0].getSettings().deviceId;   // el micro del móvil, no el de los cascos
        if(ip&&ip.deviceId&&ac&&ip.deviceId!==ac){c.getTracks().forEach(x=>x.stop());c=await pide(ip.deviceId)}}
      if(n!==ab||$('lleno').hidden){c.getTracks().forEach(x=>x.stop());return}
      cam=c;ver.srcObject=c;ver.style.transform=frontal?'scaleX(-1)':'';await ver.play();
      c.getVideoTracks()[0].onended=()=>{if(estado==='graba')parar();est.textContent='La cámara se ha cortado. Pulsa Girar.'};
      est.textContent=z?'Lista · audio de '+mm(xl.length/Audio2.SR):'Lista · con tu audio real';b.disabled=false}
    catch(e){if(n===ab)est.textContent=permiso(e,mic?'la cámara o el micrófono':'la cámara')}}
  modo.s.addEventListener('change',()=>{pon();abrir()});gira.onclick=()=>{frontal=!frontal;ajuste('frontal',frontal);abrir()};
  const calla=()=>{altavoz.pause();F.forEach(f=>{try{f.onended=null;f.stop()}catch(e){}});F=[]};
  // Lo que se oye sale de un <audio>, no de Web Audio: con el móvil en silencio, el iPhone calla Web Audio.
  // Avisos y voz van en una sola pista para que todo arranque con la misma pulsación.
  function ponPista(s,conVoz){const SR=Audio2.SR;N=Math.max(s,1.6);const v=conVoz?xw:new Float32Array(0),y=new Float32Array(Math.ceil(N*SR)+v.length+SR);
    const pip=(t,f,d)=>{const o=Math.round(t*SR),L=Math.round(d*SR);for(let i=0;i<L;i++)y[o+i]=.6*Math.sin(2*Math.PI*f*i/SR)*Math.min(1,i/400,(L-i)/400)};
    if(s>=3)pip(N-3,880,.15);if(s>=3)pip(N-2,880,.15);pip(N-1.25,1500,.35);y.set(v,Math.ceil(N*SR));
    if(urlPista)URL.revokeObjectURL(urlPista);urlPista=URL.createObjectURL(Audio2.wav(y));altavoz.src=urlPista}
  cierra=()=>{ab++;if(urlPista)URL.revokeObjectURL(urlPista);estado='nada';clearInterval(reloj);calla();if(rec&&rec.state!=='inactive'){rec.onstop=null;rec.stop()}corta()};
  if(tieneVoz(t)){est.textContent='Cargando tu audio…';try{z=await vozDe(t);xl=await Audio2.muestras(z.limpia);xw=await Audio2.muestras(z.walter)}catch(e){z=null;op.prepend(h('p',{class:'past mal'},'No he podido cargar tu audio grabado: '+Drive.fallo(e)+' Si grabas ahora, saldrá solo el sonido real. Puedes salir y grabar otro audio.'))}pon()}
  if($('lleno').hidden)return;await abrir();
  const parado=()=>{estado='nada';clearInterval(reloj);gran.textContent='';op.hidden=gira.hidden=sal.hidden=false;barra.hidden=true;b.className='rec';b.textContent='Grabar';b.style.outline=''};
  prueba.onclick=()=>{if(estado!=='nada')return;if(!altavoz.paused){altavoz.pause();return}ponPista(0,true);altavoz.onpause=altavoz.onended=()=>prueba.textContent='Probar si se oye';prueba.textContent='Parar la prueba';altavoz.play().catch(e=>est.textContent='No puedo reproducir el audio: '+e.message)};
  b.onclick=async()=>{
    if(estado==='cuenta'){calla();parado();est.textContent='Cancelado';return}if(estado==='graba')return parar();if(estado!=='nada')return;
    estado='cuenta';const s=+cuenta.s.value;altavoz.onpause=altavoz.onended=null;prueba.textContent='Probar si se oye';ponPista(s,M()!=='real');
    const suena=altavoz.play();   // lo primero de la pulsación, o el iPhone no deja sonar
    op.hidden=gira.hidden=sal.hidden=true;b.className='rec on';b.textContent='Parar';est.textContent='Prepárate';let c;
    try{c=await Audio2.despertar(M()!=='pre');await suena}catch(e){if(estado==='cuenta'){calla();parado();est.textContent='No puedo reproducir el audio: '+(e.message||e)}return}
    if(estado!=='cuenta')return;
    const tic=()=>{const q=N-altavoz.currentTime;if(altavoz.paused){calla();parado();est.textContent='El audio se ha parado. Pulsa Grabar otra vez.';return}gran.textContent=s&&q>.8?Math.ceil(q):'';if(q<=.8){clearInterval(reloj);gran.textContent='';graba(c)}};tic();if(estado==='cuenta')reloj=setInterval(tic,40)};
  function pista(){const v=ver,p=cam.getVideoTracks()[0],s=p.getSettings(),alto=v.videoHeight>v.videoWidth;if(!lienzo&&!ajuste('lienzo')&&(!s.width||(s.height>s.width)===alto))return{p,fin(){}};
    const c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;const g=c.getContext('2d',{alpha:false});let vivo=true;const pin=()=>{if(!vivo)return;g.drawImage(v,0,0,c.width,c.height);v.requestVideoFrameCallback?v.requestVideoFrameCallback(pin):requestAnimationFrame(pin)};pin();const q=c.captureStream(30).getVideoTracks()[0];return{p:q,fin(){vivo=false;q.stop()}}}
  async function graba(c){
    const mez=c.createMediaStreamDestination(),m=M(),tr=[],P=pista(),base=c.createConstantSource(),extra=+fin.s.value;let mic,vela,t0;
    base.offset.value=1e-5;base.connect(mez);base.start();
    if(m!=='pre'){mic=c.createMediaStreamSource(new MediaStream(cam.getAudioTracks()));const g=c.createGain();g.gain.value=m==='fusion'?amb.value/100:1;mic.connect(g);g.connect(mez)}
    try{rec=new MediaRecorder(new MediaStream([P.p,...mez.stream.getAudioTracks()]),{mimeType:formato(['video/mp4;codecs=avc1.640028,mp4a.40.2','video/mp4','video/webm'])||undefined,videoBitsPerSecond:12e6,audioBitsPerSecond:192e3});
      rec.ondataavailable=e=>e.data.size&&tr.push(e.data);
      rec.onstart=()=>{const falta=N-altavoz.currentTime,dur=m==='real'?0:xl.length/Audio2.SR;t0=performance.now()/1000+falta;let avisado=false;
        if(dur){const l=c.createBufferSource();l.buffer=Audio2.buffer(xl);l.connect(mez);if(falta>0)l.start(c.currentTime+falta);else l.start(0,-falta);F=[l]}   // al vídeo va la voz limpia, a la vez que suena la de Walter
        barra.hidden=!dur;reloj=setInterval(()=>{const s=performance.now()/1000-t0;if(dur&&s>0&&s<dur-.5&&altavoz.paused&&!avisado){avisado=true;b.style.outline='4px solid var(--rojo)'}if(!dur){est.textContent='Grabando · '+mm(s);return}barra.firstChild.style.width=Math.min(100,s/dur*100)+'%';est.textContent=avisado&&s<dur?'¡Tu audio ha dejado de oírse! Para y repite.':s<dur?'Grabando · quedan '+mm(Math.min(dur,dur-s+.99)):'Audio terminado';if(extra&&s>dur+extra)parar()},200)};
      rec.onerror=e=>est.textContent='La grabación ha fallado: '+((e.error||{}).message||'');
      rec.onstop=()=>{calla();P.fin();base.stop();mic&&mic.disconnect();vela&&vela.release();const alto=ver.videoHeight>ver.videoWidth,tipo=(rec.mimeType||'video/mp4').split(';')[0],bl=new Blob(tr,{type:tipo});parado();if(!bl.size){est.textContent='No se ha grabado nada. Prueba otra vez.';return}corta();cierra=null;est.textContent='Guardando en el móvil…';b.disabled=true;guardaBorrador(t,'clip',{bl,tipo,alto}).then(ok=>repasoVideo(t,G,bl,tipo,alto,ok))};
      estado='graba';est.textContent='Grabando';rec.start();vela=await despierto();if(estado!=='graba'&&vela)vela.release()}
    catch(e){P.fin();base.stop();parado();est.textContent='No he podido grabar: '+e.message}}
  function parar(){if(rec&&rec.state!=='inactive'){estado='para';clearInterval(reloj);est.textContent='Guardando la toma…';rec.stop()}}}

async function repasoVideo(t,G,bl,tipo,alto,seguro=true){
  abre();const cp=quiereCopia(),u=URL.createObjectURL(bl),v=h('video',{class:'ver',src:u,playsInline:true,muted:true,preload:'auto'}),inf=h('p',{role:'status'},'Poniendo la voz de Walter…'),b=h('button',{disabled:true},'Ver'),r=h('input',{type:'range',min:0,max:1000,value:0,'aria-label':'Posición'}),si=h('button',{class:'si'},'Aceptar y subir'),ori=h('input',{type:'checkbox',id:'orig'}),au=h('audio',{preload:'auto'});let U=[];
  await Audio2.despertar(false);
  const junta=()=>{if(U.length&&Math.abs(au.currentTime-v.currentTime)>.12)au.currentTime=v.currentTime},suena=()=>{if(!U.length||v.currentTime>=(au.duration||1e9))return;junta();au.play().catch(()=>{})};
  v.onplaying=()=>{b.textContent='Pausa';suena()};v.onpause=v.onended=()=>{b.textContent='Ver';au.pause()};v.onwaiting=()=>au.pause();v.ontimeupdate=()=>{if(v.duration&&isFinite(v.duration))r.value=v.currentTime/v.duration*1000};
  r.oninput=()=>{v.pause();if(isFinite(v.duration))v.currentTime=r.value/1000*v.duration};b.onclick=()=>{if(v.paused){if(v.ended)v.currentTime=0;const p=v.play();suena();p.catch(e=>inf.textContent='No se puede ver aquí: '+e.message)}else v.pause()};
  ori.onchange=()=>{if(!U.length)return;au.src=U[+ori.checked];if(!v.paused)suena()};
  v.onloadedmetadata=()=>{if(alto!=null&&alto!==(v.videoHeight>v.videoWidth)){ajuste('lienzo',true);inf.dataset.mal=1;inf.className='mal';inf.textContent='Ha salido tumbado. Ya lo he corregido: repite la toma.'}};
  cierra=()=>{au.pause();v.pause();[u,...U].forEach(x=>URL.revokeObjectURL(x))};
  si.onclick=async()=>{si.disabled=true;const nombre='toma_'+hora()+(tipo.includes('webm')?'.webm':tipo.includes('quicktime')?'.mov':'.mp4');try{await encolar({carpeta:t.id,nombre,tipo,que:'clip',blob:bl});if(cp.i.checked){inf.className='';inf.textContent='Guardado en la app. Acepta para tener la copia en Archivos.';await copia(bl,nombre.replace(/\.mov$/,'.mp4'))}await tiraBorrador(t,'clip');Memo.pon('clip:'+t.id,bl).catch(()=>{});cerrar()}catch(e){inf.className='mal';inf.textContent='No cabe en la app. Acepta la copia en Archivos, libera espacio y pulsa otra vez.';await copia(bl,nombre);si.disabled=false}};
  $('lleno').append(au,v,h('div',{class:'pie'},h('div',{class:'fila'},h('div',{class:'corto'},b),r),inf,h('label',{class:'tic'},ori,'Oírlo sin la voz de Walter'),cp.l,!seguro&&h('p',{class:'mal'},'El móvil está sin espacio: no cierres esta pantalla sin aceptar.')),h('div',{class:'fila',style:'flex:none'},h('button',{async onclick(){await tiraBorrador(t,'clip');cerrar();grabarVideo(t,G)}},'Descartar y repetir'),si));
  try{const x=await Audio2.muestras(bl);const w=await Audio2.walter(x);U=[URL.createObjectURL(Audio2.wav(w)),URL.createObjectURL(Audio2.wav(x))];au.src=U[+ori.checked];if(!inf.dataset.mal)inf.textContent='Así sonará. '+(bl.size/1048576).toFixed(0)+' MB · '+v.videoWidth+'×'+v.videoHeight}
  catch(e){v.muted=false;if(!inf.dataset.mal)inf.textContent='Aquí se oye sin la voz de Walter: este móvil no me deja sacar el sonido del vídeo.'}b.disabled=false}

// ---------- arranque
(async()=>{try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist().catch(()=>{})}catch(e){}
  // Primero se pinta; lo guardado se lee después y sin cargar los vídeos, que pueden pesar más de 100 MB.
  let ant;try{ant=JSON.parse(sessionStorage.getItem('vista'))}catch(e){}pinta();
  const A=await Memo.lee('arbol');if(A&&!V.length)V=A;if(ant&&V.length&&vista.n==='semana')vista=ant;pinta();
  try{for(const k of await Memo.claves()){if(k.startsWith('voz:')||k.startsWith('borrador:'))memo[k]=1;
    if(k.startsWith('cola:')&&!cola.some(x=>x.k===k))try{const e=await Memo.ficha(k);if(e)cola.push({...e,k,hechos:await Memo.lee('prog:'+k)})}catch(x){ilegibles++}}}
  catch(e){ilegibles=Math.max(1,ilegibles)}
  abriendo=false;pinta();cargar();if(window.PUENTE)PUENTE.guardada.then(pintaMaleta)})();
addEventListener('online',()=>{pinta();vaciar();if($('lleno').hidden)cargar()});addEventListener('offline',()=>{pintaMaleta();pintaCola()});document.addEventListener('visibilitychange',()=>document.visibilityState==='visible'&&vaciar());
}
