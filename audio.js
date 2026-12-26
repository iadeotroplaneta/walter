// Sonido: limpiar la voz como el montador y ponerle la voz de Walter.
const Audio2=(()=>{
const SR=48000;let ctx=null;
async function despertar(mic){
  try{if(navigator.audioSession)navigator.audioSession.type=mic?'play-and-record':'playback'}catch(e){}
  if(!ctx)ctx=new(window.AudioContext||window.webkitAudioContext)();
  if(ctx.state!=='running')await ctx.resume();return ctx}
async function muestras(blob){   // cualquier audio o vídeo -> mono a 48 kHz
  const c=new(window.OfflineAudioContext||window.webkitOfflineAudioContext)(1,1,SR),b=await c.decodeAudioData(await blob.arrayBuffer());
  const o=new OfflineAudioContext(1,Math.max(1,Math.ceil(b.duration*SR)),SR),s=o.createBufferSource();s.buffer=b;s.connect(o.destination);s.start();
  return(await o.startRendering()).getChannelData(0)}
// pausas: segundos de cada silencio pedido en el guion, en orden. Los demás silencios largos se cortan.
function preparar(x,pausas,cortar){
  const F=480,n=Math.floor(x.length/F),r=new Float32Array(n);
  for(let i=0;i<n;i++){let e=0;for(let k=0;k<F;k++)e+=x[i*F+k]**2;r[i]=Math.sqrt(e/F)}
  const ord=[...r].sort((a,b)=>a-b),suelo=ord[Math.floor(n*.1)]||0,voz=ord[Math.floor(n*.95)]||0,um=Math.max(voz*.05,Math.min(suelo*2.5,voz*.25));
  if(voz<1e-4)return{x:new Float32Array(0),faltan:pausas.length,antes:x.length/SR};
  const habla=[];for(let i=0;i<n;i++)if(r[i]>um){const u=habla[habla.length-1];if(u&&i-u[1]<=12)u[1]=i+1;else habla.push([i,i+1])}
  const T=habla.filter(h=>h[1]-h[0]>=6).map(h=>[Math.max(0,h[0]-10),Math.min(n,h[1]+14)]);   // ruidos de menos de 60 ms, fuera
  if(!T.length)return{x:new Float32Array(0),faltan:pausas.length,antes:x.length/SR};
  const huecos=[];for(let i=1;i<T.length;i++)huecos.push({i,d:(T[i][0]-T[i-1][1])/100});
  const marc=huecos.filter(h=>h.d>=1).sort((a,b)=>b.d-a.d).slice(0,pausas.length).sort((a,b)=>a.i-b.i),pide=new Map();
  if(marc.length===pausas.length)marc.forEach((h,k)=>pide.set(h.i,pausas[k]));else marc.forEach(h=>pide.set(h.i,h.d));
  const pz=[];T.forEach((t,i)=>{if(i){const d=(t[0]-T[i-1][1])/100;pz.push(pide.has(i)?pide.get(i):cortar&&d>.35?.12:Math.max(0,d))}pz.push(t)});
  let largo=0;for(const p of pz)largo+=Array.isArray(p)?(p[1]-p[0])*F:Math.round(p*SR);
  const y=new Float32Array(largo+SR*.4|0);let o=SR*.1|0,pico=1e-6;
  for(const p of pz){if(!Array.isArray(p)){o+=Math.round(p*SR);continue}
    const a=p[0]*F,L=(p[1]-p[0])*F;for(let k=0;k<L&&o+k<y.length;k++){const v=x[a+k]*Math.min(1,k/240,(L-k)/240);y[o+k]=v;pico=Math.max(pico,Math.abs(v))}o+=L}
  const g=Math.min(20,.85/pico);for(let i=0;i<y.length;i++)y[i]*=g;
  return{x:y,faltan:pausas.length-marc.length,antes:x.length/SR}}
// Subir el tono: la misma cuenta que VOZ DE WALTER hace en directo.
function tono(x,r){
  const N=x.length,y=new Float32Array(N),XF=256,min=Math.ceil(XF*r)+8;let p=-1200,q=0,f=0;
  const en=t=>{const i=Math.floor(t),a=t-i;return i<0||i+1>=N?0:x[i]*(1-a)+x[i+1]*a},X=i=>i<0||i>=N?0:x[i];
  const salto=()=>{const c=Math.floor(p)+min-8,n=600;let mejor=-2,L=480,ea=1e-9;for(let k=0;k<n;k+=3)ea+=X(c-k)**2;
    for(let l=130;l<=960;l+=2){let s=0,e=1e-9;for(let k=0;k<n;k+=3){const v=X(c-k-l);s+=X(c-k)*v;e+=v*v}s/=Math.sqrt(ea*e);if(s>mejor+.02){mejor=s;L=l}}return L};
  for(let i=0;i<N;i++){if(!f&&i-p<min){q=p;p-=salto();f=XF}let v=en(p);if(f){const a=f/XF;v=v*(1-a)+en(q)*a;q+=r;f--}y[i]=v;p+=r}
  return y}
// Efecto «Walter suave»: los mismos ajustes que marca/voz.json en el PC, hechos a mano porque
// el compresor del navegador sube el volumen solo y estropearía el control de las eses.
const EFECTO=2;   // súbelo al cambiar el efecto: los audios guardados se vuelven a preparar
function filtro(x,tipo,f,g=0,Q=Math.SQRT1_2){
  const w=2*Math.PI*f/SR,c=Math.cos(w),al=Math.sin(w)/(2*Q),A=10**(g/40),r=2*Math.sqrt(A)*al;
  let[b0,b1,b2,a0,a1,a2]=tipo==='alto'?[(1+c)/2,-1-c,(1+c)/2,1+al,-2*c,1-al]:tipo==='bajo'?[(1-c)/2,1-c,(1-c)/2,1+al,-2*c,1-al]:tipo==='campana'?[1+al*A,-2*c,1-al*A,1+al/A,-2*c,1-al/A]
    :[A*(A+1+(A-1)*c+r),-2*A*(A-1+(A+1)*c),A*(A+1+(A-1)*c-r),A+1-(A-1)*c+r,2*(A-1-(A+1)*c),A+1-(A-1)*c-r];   // estante agudo
  b0/=a0;b1/=a0;b2/=a0;a1/=a0;a2/=a0;const y=new Float32Array(x.length);let p=0,q=0,u=0,v=0;
  for(let i=0;i<x.length;i++){const e=x[i],s=b0*e+b1*p+b2*q-a1*u-a2*v;q=p;p=e;v=u;u=s;y[i]=s}return y}
function compresor(x,umbral,ratio,ataque,caida,codo){   // como acompressor de FFmpeg
  const T=umbral*Math.LN10/20,k=Math.log(codo)/2,K0=T-k,K1=T+k,C1=(K1-T)/ratio+T,at=Math.min(1,4000/(ataque*SR)),re=Math.min(1,4000/(caida*SR)),y=new Float32Array(x.length),min=Math.exp(2*K0);let n=0;
  for(let i=0;i<x.length;i++){const e=x[i]*x[i];n+=(e-n)*(e>n?at:re);let g=1;
    if(n>min){const s=Math.log(n)/2;let o=(s-T)/ratio+T;if(s<K1){const d=K1-K0,t=(s-K0)/d,m0=d,m1=d/ratio,t2=t*t,t3=t2*t;o=(2*t3-3*t2+1)*K0+(t3-2*t2+t)*m0+(3*t2-2*t3)*C1+(t3-t2)*m1}g=Math.exp(o-s)}
    y[i]=x[i]*g}return y}
function volumen(x){   // LUFS, sin contar los silencios
  const k=filtro(filtro(x,'estante',1682,4,.7072),'alto',38,0,.5),B=SR*.4|0,P=[];
  for(let i=0;i+B<=k.length||i===0;i+=B/4|0){let e=0;const n=Math.min(B,k.length-i);for(let j=0;j<n;j++)e+=k[i+j]**2;P.push(e/n)}
  const L=p=>-.691+10*Math.log10(p+1e-12),med=a=>a.reduce((s,v)=>s+v,0)/(a.length||1),a=P.filter(p=>L(p)>-70),c=L(med(a))-10;return a.length?L(med(a.filter(p=>L(p)>c))):-70}
const sube=(x,db)=>{const g=10**(db/20);return x.map(v=>v*g)};
async function walter(x){
  const pausa=()=>new Promise(r=>setTimeout(r));   // deja respirar a la pantalla
  let y=tono(sube(x,Math.min(40,-20-volumen(x))),1.189207);await pausa();
  y=filtro(filtro(filtro(y,'alto',80),'campana',300,-3.5,1),'campana',3000,3.5,.9);
  const lo=filtro(filtro(y,'bajo',4600),'bajo',4600),hi=compresor(filtro(filtro(y,'alto',4600),'alto',4600),-35,5,1,50,4);await pausa();
  for(let i=0;i<y.length;i++)y[i]=lo[i]+hi[i];
  y=compresor(compresor(filtro(y,'estante',11000,1.5,.5),-22,2,20,180,6),-16,3,5,90,4);await pausa();
  y=sube(y,Math.min(30,-14-volumen(y)));
  for(let i=0;i<y.length;i++){const a=Math.abs(y[i]);if(a>.6)y[i]=Math.sign(y[i])*(.6+.24*Math.tanh((a-.6)/.24))}   // sin pasar de -1,5 dB
  return y}
function wav(x){const N=x.length,b=new DataView(new ArrayBuffer(44+N*2)),t=(o,s)=>[...s].forEach((c,i)=>b.setUint8(o+i,c.charCodeAt(0)));
  t(0,'RIFF');b.setUint32(4,36+N*2,true);t(8,'WAVEfmt ');b.setUint32(16,16,true);b.setUint16(20,1,true);b.setUint16(22,1,true);b.setUint32(24,SR,true);b.setUint32(28,SR*2,true);b.setUint16(32,2,true);b.setUint16(34,16,true);t(36,'data');b.setUint32(40,N*2,true);
  const d=new Int16Array(b.buffer,44);for(let i=0;i<N;i++)d[i]=Math.max(-1,Math.min(1,x[i]))*32767;return new Blob([b.buffer],{type:'audio/wav'})}
function buffer(x){const b=ctx.createBuffer(1,x.length,SR);b.getChannelData(0).set(x);return b}
return{SR,despertar,muestras,preparar,tono,walter,volumen,EFECTO,wav,buffer,get ctx(){return ctx}}})();
