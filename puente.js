// Fuera de Claude: guarda la app en el móvil para abrirla sin cobertura y habla con Drive
// a través del programa de Google Apps Script del dueño (google/codigo.gs). Aquí no hay ningún dato suyo.
window.PUENTE=(()=>{
const BUENO=/^https:\/\/script\.google\.com\/macros\/s\/[\w-]{20,}\/exec$/,lee=()=>{try{return localStorage.getItem('w:con')||''}catch(e){return''}},pon=u=>{try{localStorage.setItem('w:con',u)}catch(e){}};
const deHash=()=>{const m=location.hash.match(/^#con=(.+)$/);if(!m)return'';const u=decodeURIComponent(m[1]);return BUENO.test(u)?u:''};
const E=(t,p={},...k)=>{const e=document.createElement(t);Object.assign(e,p);e.append(...k);return e};
const P={offline:false,instalada:navigator.standalone===true||matchMedia('(display-mode: standalone)').matches};

// El icono guarda siempre el enlace con el que se instaló: solo se hace caso a uno que no se haya visto ya.
const vistoLee=()=>{try{return localStorage.getItem('w:visto')||''}catch(e){return''}},vistoPon=u=>{try{localStorage.setItem('w:visto',u)}catch(e){}};

// ---------- la app entera, guardada en el móvil
P.guardada=(async()=>{if(!('serviceWorker'in navigator))return false;try{await navigator.serviceWorker.register('sw.js');await navigator.serviceWorker.ready;P.offline=true}catch(e){P.offline=!!navigator.serviceWorker.controller}return P.offline})();

// ---------- ventanas propias
function ventana(...k){const v=E('section',{className:'ventana'},...k);document.body.append(v);return v}
function conectar(){
  const h=deHash(),ya=lee(),visto=vistoLee();if(h&&(!ya||(!P.instalada&&h!==visto)))pon(h);if(h)vistoPon(h);
  document.body.append(E('footer',{className:'pie-con'},E('button',{textContent:'Cambiar la conexión con Drive',onclick:()=>pide('',true)})));
  if(!P.instalada&&/iPhone|iPad/.test(navigator.userAgent)){
    const v=ventana(E('h2',{textContent:'Instala la app en tu iPhone'}),E('p',{textContent:'1. Toca Compartir en Safari.\n2. Elige «Añadir a pantalla de inicio».\n3. Ábrela siempre desde ese icono.'}),E('p',{className:'gris',textContent:'Lo que grabes aquí, en Safari, no aparece en la app del icono.'}));
    if(lee()){const c=E('button',{textContent:'Copiar la conexión con Drive'});c.onclick=()=>navigator.clipboard.writeText(lee()).then(()=>c.textContent='Copiada. Pégala en la app si te la pide',()=>c.textContent='No se ha podido copiar');v.append(c)}
    v.append(E('button',{textContent:'Usarla aquí sin instalar',onclick(){v.remove();if(!lee())pide()}}));return}
  if(h&&ya&&h!==ya&&visto&&h!==visto)pide(h,true);else if(!lee())pide()}
function pide(nueva='',otra=false){
  const i=E('input',{type:'url',value:nueva,placeholder:'https://script.google.com/…/exec',id:'con'}),m=E('p',{className:'gris'}),b=E('button',{className:'si',textContent:'Conectar'});i.setAttribute('aria-label','Enlace de conexión');
  const v=ventana(E('h2',{textContent:otra?'Cambiar la conexión con Drive':'Conecta la app con tu Drive'}),E('p',{textContent:'Pega el enlace de tu programa de Google.'+(otra?' Lo que tengas grabado en el móvil no se borra.':'')}),i,m,b,E('button',{textContent:'Ahora no',onclick:()=>v.remove()}));
  b.onclick=async()=>{const t=i.value.trim(),k=t.match(/#con=(.+)$/),u=k?decodeURIComponent(k[1]):t;if(!BUENO.test(u)){m.textContent='Ese enlace no vale. Empieza por https://script.google.com y acaba en /exec.';return}
    b.disabled=true;m.textContent='Probando…';const antes=lee();pon(u);
    try{const r=await mcp.callTool('','search_files',{query:"title = 'IA de otro planeta'"});if(!r.payload.files.length)throw{message:'no encuentro la carpeta IA de otro planeta'};v.remove();document.getElementById('sync').click()}
    catch(e){pon(antes);b.disabled=false;m.textContent='No ha conectado: '+(e.code==='server_unavailable'?'Google no responde. Mira que en «Quién tiene acceso» ponga «Cualquier usuario».':/No encuentro la carpeta/i.test(e.message)?'ese programa no ve la carpeta «IA de otro planeta». Seguramente está hecho con otra cuenta de Google.':e.message||e.code)}}}

// ---------- Drive
const b64=b=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result.slice(r.result.indexOf(',')+1));r.onerror=()=>no(r.error);r.readAsDataURL(b)});
const mcp={listTools:async()=>({modos:[[6*1048576,1]]}),   // tamaño de cada trozo de vídeo
  async callTool(s,t,i){const u=lee();if(!u)throw{code:'sin_puente'};
    const d={...i};if(d.base64Content&&d.base64Content.$file)d.base64Content=await b64(d.base64Content.$file.data);
    let j;try{const r=await fetch(u,{method:'POST',body:JSON.stringify({t,i:d}),credentials:'omit'});j=await r.json()}catch(e){throw{code:'server_unavailable'}}   // sin cabeceras: Google no admite la consulta previa de CORS
    if(j.error)throw{code:'tool_error',message:j.error};return{payload:j.ok}}};

// ---------- copia en Archivos: el iPhone solo deja compartir justo después de tocar un botón
const downloads={save:({filename,data})=>new Promise((ok,no)=>{const f=new File([data],filename,{type:data.type});
  if(!navigator.canShare||!navigator.canShare({files:[f]})){const u=URL.createObjectURL(data);E('a',{href:u,download:filename}).click();setTimeout(()=>URL.revokeObjectURL(u),60000);return ok({status:'saved'})}
  const m=E('p',{className:'gris',textContent:'Elige «Guardar en Archivos».'}),v=ventana(E('h2',{textContent:'Guarda la copia'}),m,E('button',{className:'si',textContent:'Guardar en Archivos',onclick(){navigator.share({files:[f]}).then(()=>{v.remove();ok({status:'saved'})},e=>m.textContent=e.name==='AbortError'?'No se ha guardado. Vuelve a tocar o sáltatela.':'No se ha podido: '+e.message)}}),E('button',{textContent:'Saltar la copia',onclick(){v.remove();no({code:'declined'})}}))})};
window.claude={use:async n=>n==='mcp'?mcp:n==='downloads'?downloads:null};
addEventListener('DOMContentLoaded',conectar);
return P})();
