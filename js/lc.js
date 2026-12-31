/* LC 받아쓰기 */
const CDN='https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.2/+esm';
const $=s=>document.querySelector(s);
const audio=$('#audio'), script=$('#script'), wave=$('#wave');
const fmt=t=>{t=Math.max(0,Math.floor(t));return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')};
let segs=[], els=[], words=[], curW=null, peaks=[], dur=0, activeIdx=-1, pps=30, vs=0, lastUser=0, drag=null, bulk=false, lastFile=null, curName='', noScroll=0;
let cancel=false, busy=false, lib=null, tr=null, trKey='', device='webgpu', wordMode=true;
/* ---------- 화면 상태 ---------- */
function status(msg,err){const s=$('#status');s.style.display=msg?'block':'none';s.textContent=msg||'';s.className=err?'err':''}
function progress(p){const b=$('#bar');b.style.display=p==null?'none':'block';b.firstElementChild.style.width=(p||0)*100+'%'}
/* ---------- 파일 불러오기 ---------- */
const input=$('#file');
$('#pick').onclick=$('#pick2').onclick=()=>input.click();
input.onchange=()=>input.files[0]&&start(input.files[0]);
const main=$('#main');
main.addEventListener('dragover',e=>{e.preventDefault();$('#drop').classList.add('over')});
main.addEventListener('dragleave',()=>$('#drop').classList.remove('over'));
main.addEventListener('drop',e=>{e.preventDefault();$('#drop').classList.remove('over');e.dataTransfer.files[0]&&start(e.dataTransfer.files[0])});
$('#stop').onclick=()=>{cancel=true;status('중단하는 중…')};
let pendingJson=null;
/* ---------- JSON 저장 / 불러오기 (스크립트 파일로만 보관) ---------- */
function applyJson(d){
segs=[];els=[];words=[];curW=null;activeIdx=-1;script.innerHTML='';
if(d.name)curName=d.name;
bulk=true;unpack(d);bulk=false;relabel();
$('#drop').style.display='none';script.style.display='block';
}
$('#jsave').onclick=()=>{
if(!segs.length){status('저장할 스크립트가 없어요. 음성 파일을 먼저 변환해 주세요.',true);return}
const d=pack();
const url=URL.createObjectURL(new Blob([JSON.stringify(d)],{type:'application/json;charset=utf-8'}));
const a=document.createElement('a');
a.href=url;a.download=(curName||'lc').replace(/\.[^.]+$/,'')+'_script.json';
document.body.appendChild(a);a.click();a.remove();
setTimeout(()=>URL.revokeObjectURL(url),2000);
status('스크립트를 JSON 파일로 저장했어요.');
};
$('#jload').onclick=()=>{if(busy)status('변환 중에는 불러올 수 없어요.',true);else $('#jfile').click()};
$('#jfile').onchange=async e=>{
const f=e.target.files[0];e.target.value='';if(!f)return;
try{
const d=JSON.parse(await f.text());
if(!d||!Array.isArray(d.lines)||!d.lines.length)throw new Error('스크립트 파일이 아니에요.');
if(audioUrl){
applyJson(d);
status('스크립트를 불러왔어요.'+(d.name&&curName&&d.name!==curName?' (음성 파일 이름이 달라요: '+d.name+')':''),d.name&&curName&&d.name!==curName);
}else{
pendingJson=d;applyJson(d);
status('스크립트를 불러왔어요. 같은 음성 파일을 고르면 파형과 재생이 연결돼요.');
}
}catch(err){status('불러오기 오류: '+err.message,true)}
};
function loadScriptData(d){
if(!d||!Array.isArray(d.lines)||!d.lines.length){status('스크립트 파일이 아니에요.',true);return}
if(busy){status('변환 중에는 불러올 수 없어요.',true);return}
const had=!!audioUrl;
if(!had)pendingJson=d;
applyJson(d);
status('스크립트 클라우드에서 불러왔어요.'+(had?'':' 같은 음성 파일을 고르면 파형과 재생이 연결돼요.'));
}
addEventListener('message',e=>{const m=e.data||{};if(m.t==='sc-load')loadScriptData(m.data)});
async function start(file){
if(busy){cancel=true;while(busy)await new Promise(r=>setTimeout(r,100))}
cancel=false;busy=true;wordMode=true;lastFile=file;
segs=[];els=[];words=[];curW=null;peaks=[];activeIdx=-1;vs=0;script.innerHTML='';
$('#drop').style.display='none';script.style.display='block';
$('#model').disabled=true;$('#stop').style.display='';
try{
setAudio(null);
status('음성 파일을 읽는 중…');progress(0);
const hq=await hqWav(file);
const buf=await file.arrayBuffer();
const ctx=new (window.AudioContext||window.webkitAudioContext)({sampleRate:16000});
const ab=await ctx.decodeAudioData(buf);ctx.close();
const ch=ab.numberOfChannels,n=ab.length,pcm=new Float32Array(n);
for(let c=0;c<ch;c++){const d=ab.getChannelData(c);for(let i=0;i<n;i++)pcm[i]+=d[i]/ch}
dur=ab.duration;setAudio(hq||wavBlob(pcm,ab.sampleRate));makePeaks(pcm);draw();
curName=file.name;
if(pendingJson){
const d=pendingJson;pendingJson=null;applyJson(d);
if(d.name&&d.name!==file.name)status('불러온 스크립트는 다른 음성 파일('+d.name+')으로 만든 거예요. 내용이 맞는지 확인해 주세요.',true);
}else{await getModel($('#model').value);await transcribe(pcm,16000)}
status(cancel?'변환을 중단했어요. 지금까지의 스크립트는 그대로 쓸 수 있어요.':'변환이 끝났어요. 단어를 눌러 그 부분부터 들어 보세요.'+(wordMode?'':' (이 환경에서는 단어 시간이 근사치예요)'));
}catch(e){console.error(e);status('오류: '+(e.message||e)+' (인터넷 연결과 파일 형식을 확인해 주세요)',true)}
progress(null);busy=false;$('#model').disabled=false;$('#stop').style.display='none';
}
/* ---------- 재생용 WAV: 파형·스크립트를 만든 바로 그 소리를 틀어 시간 어긋남을 없앰 ---------- */
function wavBlob(s,sr){
const n=s.length,d=new Int16Array(n),h=new DataView(new ArrayBuffer(44));
for(let i=0;i<n;i++){const v=Math.max(-1,Math.min(1,s[i]));d[i]=v<0?v*32768:v*32767}
const str=(o,t)=>{for(let i=0;i<t.length;i++)h.setUint8(o+i,t.charCodeAt(i))};
str(0,'RIFF');h.setUint32(4,36+n*2,true);str(8,'WAVE');str(12,'fmt ');
h.setUint32(16,16,true);h.setUint16(20,1,true);h.setUint16(22,1,true);
h.setUint32(24,sr,true);h.setUint32(28,sr*2,true);h.setUint16(32,2,true);h.setUint16(34,16,true);
str(36,'data');h.setUint32(40,n*2,true);
return new Blob([h,d],{type:'audio/wav'});
}
/* 재생용은 44.1kHz로 따로 풀어서 만듦. 메모리 부족 등으로 실패하면 null → 16kHz로 재생 */
async function hqWav(file){
let ctx;
try{
ctx=new (window.AudioContext||window.webkitAudioContext)({sampleRate:44100});
const ab=await ctx.decodeAudioData(await file.arrayBuffer());
const ch=ab.numberOfChannels,s=ab.getChannelData(0);
if(ch>1){
for(let c=1;c<ch;c++){const d=ab.getChannelData(c);for(let i=0;i<s.length;i++)s[i]+=d[i]}
for(let i=0;i<s.length;i++)s[i]/=ch;
}
return wavBlob(s,ab.sampleRate);
}catch(e){console.warn('고음질 재생 준비 실패',e);return null}
finally{ctx?.close()}
}
let audioUrl='';
function setAudio(blob){
audio.pause();playBtn.classList.remove('playing');
const old=audioUrl;audioUrl=blob?URL.createObjectURL(blob):'';
if(blob)audio.src=audioUrl;else audio.removeAttribute('src');
audio.load();
if(old)URL.revokeObjectURL(old);
}
/* ---------- 모델 ---------- */
let modelCached=false;
async function hasCachedModel(key){
try{
if(!('caches' in self))return false;
const names=await caches.keys();
for(const n of names){
const c=await caches.open(n);
const reqs=await c.keys();
if(reqs.some(r=>r.url.includes('whisper-'+key)))return true;
}
}catch(e){}
return false;
}
async function load(key,dev){
lib=lib||await import(CDN);lib.env.allowLocalModels=false;
const cb=p=>{if(p.status==='progress'&&!modelCached)status(`변환 모델을 내려받는 중 ${Math.round(p.progress)}% (한 번만 받아요)`)};
const opt=dev==='webgpu'?{device:'webgpu',dtype:'fp32',progress_callback:cb}:{dtype:'q8',progress_callback:cb};
return lib.pipeline('automatic-speech-recognition','Xenova/whisper-'+key,opt);
}
async function getModel(key){
if(tr&&trKey===key)return;
modelCached=await hasCachedModel(key);
status(modelCached?'저장된 변환 모델을 불러오는 중…':'처음이라 변환 모델을 내려받는 중… (한 번만 받아요)');
try{if(!navigator.gpu)throw 0;device='webgpu';tr=await load(key,'webgpu')}
catch{device='wasm';tr=await load(key,'wasm')}
trKey=key;
}
async function run(win){
try{return await tr(win,{return_timestamps:wordMode?'word':true})}
catch(e){
if(device==='webgpu'){device='wasm';tr=await load(trKey,'wasm');return run(win)}
if(wordMode){wordMode=false;return run(win)}
throw e;
}
}
/* ---------- 변환 (조용한 지점에서 30초 이하로 잘라 순서대로) ---------- */
function cutPoint(s,pos,sr){
const end=pos+30*sr;if(end>=s.length)return s.length;
const f=Math.floor(sr*.1);let best=end,bv=1e9;
for(let p=end-10*sr;p<=end-f;p+=f){let v=0;for(let i=p;i<p+f;i+=8)v+=Math.abs(s[i]);if(v<bv){bv=v;best=p+(f>>1)}}
return best;
}
/* ---------- 단어 시간 → 줄 나누기 (문장부호, 쉼, 목소리가 바뀌는 곳) ---------- */
function toWords(chunks,base,winEnd){
const out=[],bad=/^[\[(].*[\])]$/;
for(const c of chunks){
const t=c.text.trim();if(!t||bad.test(t))continue;
const s=base+(c.timestamp[0]||0),e=c.timestamp[1]!=null?base+c.timestamp[1]:null;
if(wordMode){out.push({s,e:Math.max(s+.05,e??s+.3),t});continue}
const tk=t.split(/\s+/),tot=tk.reduce((p,x)=>p+x.length+1,0),E=e??winEnd;let a=s;
tk.forEach(x=>{const b=a+(E-s)*(x.length+1)/tot;out.push({s:a,e:b,t:x});a=b});
}
return out;
}
const ABBR=/^(mr|mrs|ms|dr|st|inc|co|ltd|no|vs|a\.m|p\.m|u\.s)\.$/i;
function turn(ws,i,th){
const B=ws.slice(Math.max(0,i-3),i).map(x=>x.f0).filter(Boolean),A=ws.slice(i,i+3).map(x=>x.f0).filter(Boolean);
if(!B.length||!A.length)return false;
const m=a=>a.slice().sort((x,y)=>x-y)[a.length>>1],b=m(B),a=m(A);
return (b>=th)!==(a>=th)&&Math.max(a,b)/Math.min(a,b)>1.25;
}
function groupLines(ws){
const lines=[],th=thresh();let cur=[];
ws.forEach((w,i)=>{
const p=ws[i-1];
if(p){
const gap=w.s-p.e;
if((/[.?!]["”']?$/.test(p.t)&&!ABBR.test(p.t))||gap>.8||(gap>=.2&&turn(ws,i,th))){lines.push(cur);cur=[]}
}
cur.push(w);
});
if(cur.length)lines.push(cur);
return lines;
}
async function transcribe(s,sr){
let pos=0;
while(pos<s.length&&!cancel){
const end=cutPoint(s,pos,sr),win=s.subarray(pos,end);
let e=0;for(let i=0;i<win.length;i+=16)e+=Math.abs(win[i]);
if(e/(win.length/16)>.002){
status(`스크립트로 바꾸는 중… ${Math.round(end/s.length*100)}%`);
const out=await run(win);
const ws=toWords(out.chunks||[],pos/sr,end/sr);
ws.forEach(w=>w.f0=pitchOf(s,Math.floor(w.s*sr),Math.min(s.length,Math.floor(w.e*sr))));
for(const L of groupLines(ws))addLine(L,pitchOf(s,Math.floor(L[0].s*sr),Math.min(s.length,Math.floor(L[L.length-1].e*sr))));
}
pos=end;progress(pos/s.length);
}
}
/* ---------- 스크립트 목록 ---------- */
function addLine(ws,f0){
const seg={start:ws[0].s,f0,g:'u',words:ws};segs.push(seg);
const d=document.createElement('div');
d.className='line';d.tabIndex=0;d.setAttribute('role','button');
d.innerHTML=`<span class="t">${fmt(seg.start)}</span><span class="g u">?</span><span class="x"></span>`;
ws.forEach(w=>{const sp=document.createElement('span');sp.className='w';sp.textContent=w.t;sp.dataset.i=words.length;words.push(w);w.el=sp;d.lastChild.append(sp,' ')});
d._seg=seg;
d.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();play(seg.start)}};
script.appendChild(d);els.push(d);
if(!bulk)relabel();
}
const play=t=>{audio.currentTime=Math.max(0,t);audio.play()};
script.onclick=e=>{
const l=e.target.closest('.line');if(!l)return;
if(getSelection().toString().trim()||Date.now()-lastDrag<250)return;
if(e.target.closest('.g')){const g=l._seg;g.fix=g.g==='f'?'m':'f';relabel();return}
const w=e.target.closest('.w');
noScroll=Date.now()+1500;
if(w)hoverWord(w);
play(w?words[w.dataset.i].s:l._seg.start);
};
function sync(){
const t=audio.currentTime;let a=-1;
for(let i=0;i<segs.length&&segs[i].start<=t;i++)a=i;
if(a!==activeIdx){
els[activeIdx]?.classList.remove('on');activeIdx=a;
if(a>=0){els[a].classList.add('on');if(Date.now()>noScroll)els[a].scrollIntoView({block:'center',behavior:'smooth'})}
}
let el=null;
if(a>=0){const W=segs[a].words;for(let j=0;j<W.length&&W[j].s<=t;j++)el=W[j].el}
if(el!==curW){curW?.classList.remove('on');el?.classList.add('on');curW=el}
$('#clock').textContent=fmt(t)+' / '+fmt(dur);
}
/* ---------- 남/여 추정 (문장별 목소리 높낮이) ---------- */
function pitchOf(s,a,b){
const n=Math.floor((b-a)/2);if(n<1200)return null;
const d=new Float32Array(n);for(let i=0;i<n;i++)d[i]=(s[a+2*i]+s[a+2*i+1])/2;
const N=256,H=240,L0=20,L1=114,fr=[];let mx=0;
for(let f=0;f+N+L1+1<n;f+=H){let e=0;for(let i=0;i<N;i++)e+=d[f+i]*d[f+i];fr.push([f,e]);if(e>mx)mx=e}
let c=fr.filter(x=>x[1]>mx*.25);
if(c.length>40)c=Array.from({length:40},(_,k)=>c[Math.floor(k*c.length/40)]);
const out=[];
for(const [f] of c){
const r=[];let best=0;
for(let l=L0-1;l<=L1+1;l++){
let ac=0,m=0;for(let i=0;i<N;i++){const x=d[f+i],y=d[f+i+l];ac+=x*y;m+=x*x+y*y}
const v=m?2*ac/m:0;r.push(v);if(l>=L0&&l<=L1&&v>best)best=v;
}
if(best<.6)continue;
for(let k=1;k<r.length-1;k++)if(r[k]>r[k-1]&&r[k]>=r[k+1]&&r[k]>=.9*best){out.push(8000/(L0-1+k));break}
}
if(out.length<3)return null;
out.sort((p,q)=>p-q);return out[out.length>>1];
}
function thresh(){
const v=segs.filter(s=>s.f0).map(s=>Math.log(s.f0));
if(v.length<10)return 165;
let c1=Math.log(120),c2=Math.log(210);
for(let k=0;k<10;k++){
const A=[],B=[];v.forEach(x=>(Math.abs(x-c1)<Math.abs(x-c2)?A:B).push(x));
if(!A.length||!B.length)return 165;
c1=A.reduce((p,q)=>p+q)/A.length;c2=B.reduce((p,q)=>p+q)/B.length;
}
return Math.exp(c2-c1)>1.3?Math.min(200,Math.max(135,Math.exp((c1+c2)/2))):165;
}
function relabel(){
const th=thresh();
segs.forEach((s,i)=>{
s.g=s.fix||(!s.f0?'u':s.f0>=th?'f':'m');
const b=s.gEl||(s.gEl=els[i].querySelector('.g'));
const cls='g '+s.g,txt=s.g==='f'?'여':s.g==='m'?'남':'?',tt=(s.f0?Math.round(s.f0)+'Hz · ':'')+'누르면 남/여가 바뀌어요';
if(b.className!==cls)b.className=cls;
if(b.textContent!==txt)b.textContent=txt;
if(b.title!==tt)b.title=tt;
});
drawKey='';
}
/* ---------- 파형 (확대한 구간만 그리고, 마우스로 좌우 이동) ---------- */
const PK=50;
function makePeaks(s){
const size=Math.floor(16000/PK),N=Math.floor(s.length/size);
peaks=new Float32Array(N);let m=0;
for(let i=0;i<N;i++){let v=0;for(let j=i*size;j<(i+1)*size;j+=4){const a=Math.abs(s[j]);if(a>v)v=a}peaks[i]=v;if(v>m)m=v}
if(m)for(let i=0;i<N;i++)peaks[i]/=m;
}
const viewW=()=>wave.clientWidth;
const clampView=()=>{vs=Math.max(0,Math.min(vs,Math.max(0,dur-viewW()/pps)))};
function zoom(f,ax){ax=ax??viewW()/2;const t=vs+ax/pps;pps=Math.min(300,Math.max(5,pps*f));vs=t-ax/pps;clampView()}
function draw(){
const w=wave.clientWidth,h=wave.clientHeight,r=devicePixelRatio||1;
if(wave.width!==Math.round(w*r)){wave.width=Math.round(w*r);wave.height=Math.round(h*r)}
const g=wave.getContext('2d');g.setTransform(r,0,0,r,0,0);g.clearRect(0,0,w,h);
if(!peaks.length||!dur)return;
const t=audio.currentTime,mid=h/2+6,X=s=>(s-vs)*pps;
if(activeIdx>=0){
const a=segs[activeIdx].start,e=segs[activeIdx+1]?.start??dur;
g.fillStyle='rgba(3,199,90,.12)';g.fillRect(X(a),10,(e-a)*pps,h-10);
}
for(let x=0;x<w;x+=3){
const a0=Math.floor((vs+x/pps)*PK),a1=Math.max(a0+1,Math.ceil((vs+(x+3)/pps)*PK));
let v=0;for(let i=Math.max(0,a0);i<a1&&i<peaks.length;i++)if(peaks[i]>v)v=peaks[i];
const a=Math.max(2,Math.sqrt(v)*(h-18));
g.fillStyle=vs+(x+1.5)/pps<t?'#1565c0':'#cfd5dc';
g.fillRect(x,mid-a/2,2,a);
}
segs.forEach((s,i)=>{
const x=X(s.start);if(x<-6||x>w+6)return;
const k=i===activeIdx?4.5:3;
g.fillStyle=s.g==='f'?'#ff6fa5':s.g==='m'?'#4c8dff':'#aab2bd';
g.beginPath();g.moveTo(x,5-k);g.lineTo(x+k,5);g.lineTo(x,5+k);g.lineTo(x-k,5);g.fill();
});
const px=X(t);g.fillStyle='#1b1d21';g.fillRect(px-1,10,2,h-10);
}
wave.onpointerdown=e=>{drag={x:e.clientX,vs,moved:false};wave.setPointerCapture(e.pointerId);lastUser=performance.now()};
wave.onpointermove=e=>{
if(!drag)return;const dx=e.clientX-drag.x;
if(Math.abs(dx)>4)drag.moved=true;
if(drag.moved){wave.classList.add('drag');vs=drag.vs-dx/pps;clampView();lastUser=performance.now()}
};
wave.onpointerup=e=>{
if(drag&&!drag.moved&&dur){audio.currentTime=Math.min(dur,Math.max(0,vs+(e.clientX-wave.getBoundingClientRect().left)/pps))}
wave.classList.remove('drag');drag=null;
};
wave.onpointercancel=()=>{wave.classList.remove('drag');drag=null};
wave.addEventListener('wheel',e=>{
e.preventDefault();lastUser=performance.now();
if(e.ctrlKey||e.metaKey)zoom(e.deltaY<0?1.25:.8,e.clientX-wave.getBoundingClientRect().left);
else{vs+=(Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY)/pps;clampView()}
},{passive:false});
$('#zi').onclick=()=>zoom(1.5);
$('#zo').onclick=()=>zoom(1/1.5);
addEventListener('resize',clampView);
/* ---------- 재생 컨트롤 ---------- */
const playBtn=$('#play');
playBtn.onclick=()=>audio.paused?audio.play():audio.pause();
$('#back').onclick=()=>audio.currentTime=Math.max(0,audio.currentTime-5);
$('#fwd').onclick=()=>audio.currentTime=Math.min(dur||audio.duration||0,audio.currentTime+5);
const rates=[1,1.25,1.5,.75];let ri=0;
$('#rate').onclick=()=>{ri=(ri+1)%rates.length;audio.defaultPlaybackRate=audio.playbackRate=rates[ri];$('#rate').textContent=rates[ri]+'x'};
audio.onplay=()=>playBtn.classList.add('playing');
audio.onpause=audio.onended=()=>playBtn.classList.remove('playing');
audio.onseeked=()=>{sync();if(!drag){const x=(audio.currentTime-vs)*pps;if(x<0||x>viewW()){vs=audio.currentTime-viewW()*.4/pps;clampView()}}};
let drawKey='';
(function loop(){
if(!audio.paused){
sync();
if(!drag&&performance.now()-lastUser>2000){vs+=(audio.currentTime-viewW()*.4/pps-vs)*.2;clampView()}
}
const k=audio.currentTime+'|'+vs+'|'+pps+'|'+activeIdx+'|'+segs.length+'|'+viewW()+'|'+peaks.length;
if(k!==drawKey){drawKey=k;draw()}
requestAnimationFrame(loop);
})();
addEventListener('keydown',e=>{
if(['SELECT','INPUT'].includes(e.target.tagName))return;
if(e.key===' '&&e.target.tagName!=='BUTTON'){e.preventDefault();playBtn.click()}
if(e.key==='ArrowLeft')$('#back').click();
if(e.key==='ArrowRight')$('#fwd').click();
});
/* ---------- 단어 클릭 해석 & 드래그 문장 해석 (구글 번역, 인터넷 필요) ---------- */
const tip=$('#tip'),pop=$('#pop'),qCache={};
let hTimer=null,hSeq=0,dSeq=0,lastDrag=0,dragText='',hoverOn=true,dragOn=true;
const esc=t=>String(t||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const cleanWord=t=>(t||'').replace(/^[^a-zA-Z]+|[^a-zA-Z'-]+$/g,'').trim();
const translate=q=>EngTranslate.detailed(q,'en','ko');
function place(el,rect,above){
el.style.visibility='hidden';el.style.display=el===pop?'flex':'block';
const w=el.offsetWidth||220,h=el.offsetHeight||40,m=10;
const left=Math.max(m,Math.min(rect.left+rect.width/2-w/2,innerWidth-w-m));
let top=above?rect.top-h-8:rect.bottom+8;
if(above&&top<m)top=rect.bottom+8;
if(!above&&top+h>innerHeight-m)top=Math.max(m,rect.top-h-8);
el.style.left=Math.round(left)+'px';el.style.top=Math.round(top)+'px';el.style.visibility='visible';
}
function hoverCancel(){clearTimeout(hTimer);hSeq++;tip.style.display='none'}
function hoverWord(el){
if(!hoverOn||pop.style.display==='flex')return;
const w=cleanWord(el.textContent);if(w.length<2)return;
clearTimeout(hTimer);const my=++hSeq;
hTimer=setTimeout(async()=>{
if(my!==hSeq)return;
const key='w:'+w.toLowerCase();
const show=t=>{tip.innerHTML='<span class="hover-trans-word">'+esc(w)+'</span>'+esc(t);place(tip,el.getBoundingClientRect(),true)};
if(qCache[key])return show(qCache[key]);
show('⏳ 해석 중...');
const r=await translate(w);let ko=r.main;
const first=r.extra.split('\n')[0].replace(/^\[[^\]]+\]\s*/,'').trim();
if(first&&first.includes(ko))ko=first.split(',').slice(0,3).map(s=>s.trim()).join(', ');
if(ko)qCache[key]=ko;
if(my!==hSeq)return;
ko?show(ko):(tip.style.display='none');
},0);
}
function popHide(){dSeq++;pop.style.display='none'}
async function dragTranslate(){
if(!dragOn)return;
const sel=getSelection();if(!sel||sel.isCollapsed||!sel.anchorNode||!script.contains(sel.anchorNode))return;
const text=sel.toString().replace(/\s+/g,' ').trim();
if(text.length<2||text.length>400||!/[a-zA-Z]/.test(text))return;
let rect;try{rect=sel.getRangeAt(0).getBoundingClientRect()}catch{}
if(!rect||(!rect.width&&!rect.height))return;
lastDrag=Date.now();dragText=text;hoverCancel();
$('#popSrc').textContent=text;
const ko=$('#popKo'),key='s:'+text.toLowerCase(),my=++dSeq;
if(qCache[key]){ko.textContent=qCache[key];place(pop,rect,false);return}
ko.textContent='⏳ 자동 해석 중...';place(pop,rect,false);
const r=await translate(text);
if(r.main)qCache[key]=r.main;
if(my!==dSeq)return;
ko.textContent=r.main||'해석을 불러오지 못했습니다.';place(pop,rect,false);
}
document.addEventListener('mousedown',e=>{hoverCancel();if(pop.style.display==='flex'&&!pop.contains(e.target))popHide()});
document.addEventListener('mouseup',e=>{if(!pop.contains(e.target))setTimeout(dragTranslate,15)});
document.addEventListener('touchend',e=>{if(!pop.contains(e.target))setTimeout(dragTranslate,180)});
$('#popClose').onclick=popHide;
$('#popSpeak').onclick=()=>{
if(!dragText||!('speechSynthesis' in window))return;
speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(dragText);u.lang='en-US';u.rate=.95;speechSynthesis.speak(u);
};
/* ---------- LC 통합판: 스크립트 저장/클라우드 (상위 앱과 메시지로 연동) ---------- */
const post=m=>{try{parent.postMessage(m,'*')}catch{}};
const pack=()=>({v:1,name:curName,dur:+dur.toFixed(1),lines:segs.map(s=>({s:s.words.map(w=>[+w.s.toFixed(2),w.t]),f:s.f0?+s.f0.toFixed(1):0,x:s.fix||0}))});
function unpack(d){d.lines.forEach(L=>{addLine(L.s.map(a=>({s:a[0],e:a[0]+.3,t:a[1]})),L.f||null);if(L.x)segs[segs.length-1].fix=L.x})}
$('#cup').onclick=()=>{if(!segs.length){status('올릴 스크립트가 없어요. 음성 파일을 변환하거나 JSON을 불러와 주세요.',true);return}post({t:'sc-push',name:curName,data:pack()})};
$('#cdn').onclick=()=>post({t:'sc-list'});
/* ---------- v2.7: 번역 버튼/토글, 단어 오답노트 ---------- */
function setPills(){
const h=$('#ph'),d=$('#pd');
h.textContent='단어 클릭 해석 '+(hoverOn?'ON':'OFF');h.classList.toggle('off',!hoverOn);
d.textContent='드래그 문장 해석 '+(dragOn?'ON':'OFF');d.classList.toggle('off',!dragOn);
if(!hoverOn)hoverCancel();
if(!dragOn)popHide();
}
addEventListener('message',e=>{const m=e.data||{};if(m.t==='lc-prefs'){hoverOn=!!m.hover;dragOn=!!m.drag;setPills()}});
$('#ph').onclick=()=>post({t:'lc-toggle',which:'hover'});
$('#pd').onclick=()=>post({t:'lc-toggle',which:'drag'});
$('#pq').onclick=()=>post({t:'lc-quick',text:getSelection().toString().trim()});
$('#popVocab').onclick=()=>{const ko=$('#popKo').textContent;post({t:'vocab-add',word:dragText,meaning:/^(⏳|해석을)/.test(ko)?'':ko});popHide()};
post({t:'lc-ready'});
