/* SwamiSaranam API layer.
 * Inactive unless window.__SS_API__ is set (the mobile app sets it from EXPO_PUBLIC_API_URL).
 * With no API URL the prototype runs on its built-in sample data exactly as before.
 *
 * How it works: the screens keep reading the same state object S. This layer (1) signs the user in,
 * (2) fills S from the server (pull), and (3) catches each user action before the old local handler runs,
 * sends it to the server, then pulls again so the screen shows what the server holds.
 * The server is the only place that decides roles, access and what a Guruswami may see.
 */
const API={
 base:String(window.__SS_API__||'').replace(/\/$/,''),
 tok:null,ref:null,ready:false,booting:false,me:null,picks:{},loading:{},ids:{mem:{},req:{},irum:{}},keep:{},notifs:[],si:{step:'phone',phone:'',err:'',dev:'',busy:false},
 get on(){return !!this.base},
 // Inside the native app the app owns the session. This page only gets a short-lived access token and asks the app for a new one.
 get native(){return !!window.__SS_NATIVE__},
 post(o){try{window.ReactNativeWebView.postMessage(JSON.stringify(o))}catch(e){}},
 // Tokens live in this WebView's storage. Moving them to the device keychain is on the follow-up list.
 store(k,v){try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}},
 load(k){try{return localStorage.getItem(k)}catch(e){return null}},
 async call(m,p,b,again){
  const h={'content-type':'application/json'};if(this.tok)h.authorization='Bearer '+this.tok;
  const r=await fetch(this.base+'/v1'+p,{method:m,headers:h,body:b==null?undefined:JSON.stringify(b)});
  if(r.status===401&&this.ref&&!again&&!p.startsWith('/auth/')){if(await this.refresh())return this.call(m,p,b,true)}
  let j=null;try{j=await r.json()}catch(e){}
  if(!r.ok){const msg=j&&j.message;const e=new Error(Array.isArray(msg)?msg.join('. '):msg||('Something went wrong ('+r.status+').'));e.status=r.status;throw e}
  return j},
 async refresh(){
  if(this.native)return new Promise(res=>{window.__ssTokRes=res;this.post({t:'refresh'});setTimeout(()=>res(false),12000)});
  try{const r=await fetch(this.base+'/v1/auth/refresh',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({refreshToken:this.ref})});
   if(!r.ok)throw 0;const j=await r.json();this.setTok(j.accessToken,j.refreshToken);return true}catch(e){this.signOut(true);return false}},
 setTok(a,r){this.tok=a;this.ref=r;this.store('ss_at',a);this.store('ss_rt',r)},
 signOut(quiet){if(this.native){this.post({t:'signout',quiet:!!quiet});return}const rt=this.ref;if(rt&&!quiet)fetch(this.base+'/v1/auth/logout',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({refreshToken:rt})}).catch(()=>{});
  this.tok=this.ref=null;this.ready=false;this.me=null;this.store('ss_at',null);this.store('ss_rt',null);this.store('ss',null);this.store('ss_nia',null);
  location.reload()},
 fail(e){if(e&&e.status===401){this.signOut(true);return}alertBox(e&&e.message||'Something went wrong.')},
 async run(fn,keys){try{await fn();await this.pull(keys)}catch(e){this.fail(e);try{await this.pull(keys)}catch(_){}}render()},

 acct(){const m=this.me;return `<div class="card"><h2 style="margin-top:0">Your account</h2><div class="sub" style="margin:0"><b>${esc(m.displayName||'No name yet')}</b>${m.city?' · '+esc(m.city):''}<br>${esc(m.phone)}</div><div class="row" style="justify-content:flex-start;gap:8px;margin-top:10px;flex-wrap:wrap"><button class="btn ghost" id="myedit" style="min-height:44px">Edit details</button><button class="btn ghost" id="signout" style="min-height:44px">Sign out</button></div></div>`},
 // ---------- sign-in ----------
 gate(){const s=this.si;
  if(this.booting)return '<div class="card" style="margin-top:40px"><p class="sub" style="margin:0">Loading…</p></div>';
  const err=s.err?`<p class="err" role="alert" style="color:#ff9a8f">${esc(s.err)}</p>`:'';
  if(s.step==='name')return `<h1>Your details</h1><p class="sub">Your Guruswami sees only your name and city until you accept sharing.</p><div class="card"><div class="field"><label for="sname">Name</label><input id="sname" type="text" autocomplete="name" maxlength="80"></div><div class="field"><label for="scity">City or town</label><input id="scity" type="text" maxlength="80"></div></div>${err}<button class="btn" id="ssave" style="width:100%">Continue</button>`;
  if(s.step==='code')return `<h1>Enter the code</h1><p class="sub">We sent a 6 digit code to ${esc(s.phone)}.</p>${s.dev?`<div class="card"><b>Development only</b><p class="sub" style="margin:4px 0 0">No SMS is sent in development. Your code is <b>${esc(s.dev)}</b>.</p></div>`:''}<div class="card"><div class="field"><label for="scode">Code</label><input id="scode" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6"></div></div>${err}<button class="btn" id="sverify" style="width:100%">Verify</button><button class="btn ghost" id="sback" style="width:100%;margin-top:8px">Change number</button>`;
  return `<h1>Swami Saranam</h1><p class="sub">Sign in with your mobile number.</p><div class="card"><div class="field"><label for="sphone">Mobile number</label><input id="sphone" type="tel" inputmode="tel" autocomplete="tel" placeholder="98480 00000" value="${esc(s.phone)}"></div></div>${err}<button class="btn" id="sgo" style="width:100%">Send code</button>`},
 async boot(){
  this.tok=this.load('ss_at');this.ref=this.load('ss_rt');
  try{this.keep=JSON.parse(this.load('ss_nia')||'{}')}catch(e){this.keep={}}
  if(!this.tok){render();return}
  this.booting=true;render();
  try{await this.pull();this.ready=true;if(window.__SS_TAB&&tabs().includes(window.__SS_TAB)){S.tab=window.__SS_TAB;if(S.tab==='bhakti')S.bt='pooja'}}catch(e){if(e.status!==401)this.si.err='Could not reach the server. Check your connection.'}
  this.booting=false;render()},

 // ---------- server to screens ----------
 async pull(keys){
  const all=!keys||!keys.length,want=k=>all||keys.includes(k);
  const me=this.me=await this.call('GET','/me');
  S.role=me.role==='GURUSWAMI'?'guru':'swami';S.admin=me.role==='ADMIN';S.lang=me.language||S.lang;
  if(!S.adm)S.adm={apps:[],gurus:[],log:[]};
  if(me.guru){S.guru={code:me.guru.code,active:me.guru.active};
   S.gp={showPil:me.guru.showPilgrimages,showCnt:me.guru.showMemberCount,intro:me.guru.intro,nearby:me.guru.appearInNearby};
   S.gn={pooja:me.guru.notify.pooja,nia:me.guru.notify.niyamam,deek:me.guru.notify.deeksha,req:me.guru.notify.request}}
  if(me.role==='ADMIN'){await this.pullAdmin();return}
  const jobs=[];
  if(want('content'))jobs.push(this.pullContent());
  if(me.role==='SWAMI'){
   if(want('deeksha'))jobs.push(this.pullDeeksha());
   if(want('assoc'))jobs.push(this.pullAssoc());
   if(want('app'))jobs.push(this.pullApp());
  }
  if(me.role==='GURUSWAMI'&&want('guru'))jobs.push(this.pullGuru());
  await Promise.all(jobs)},

 async pullDeeksha(){
  const [dv,po]=await Promise.all([this.call('GET','/deeksha'),this.call('GET','/pooja/today')]);
  const gt=r=>r.guruTags.map(t=>({n:t.name,code:t.code||'',from:t.from,to:t.to||''}));
  const A=dv.active,k=A&&this.keep[A.id],old=S.dj&&S.dj.active&&A&&S.dj.active.id===A.id?S.dj.active:null;
  S.dj={imported:dv.priorDeekshas,tradition:0,
   records:dv.records.map(r=>({id:r.id,n:r.number,start:r.startDate,end:r.endDate,status:'completed',title:r.title||titleFor(r.number)||'Swami',nia:(this.keep[r.id]||{names:[]}).names,notes:r.notes,gt:gt(r)})),
   active:A?{id:A.id,n:A.number,start:A.startDate,yatra:A.yatraDate||'',title:A.title||titleFor(A.number)||'Swami',
    nia:(k&&k.names||NIA_T.slice(0,5)).map((t,i)=>({t,d:!!(k&&k.day===today()&&k.done&&k.done[i])})),
    ddate:today(),rem:old?old.rem:true,time:old?old.time:'05:30',hide:old?old.hide:false,gt:gt(A)}:null};
  if(A){S.start=A.startDate;if(A.yatraDate)S.yatra=A.yatraDate}
  S.pd={done:po.done};S.pdate=today()},
 keepNia(){const a=S.dj&&S.dj.active;if(!a)return;this.keep[a.id]={names:a.nia.map(x=>x.t),done:a.nia.map(x=>x.d),day:today()};this.store('ss_nia',JSON.stringify(this.keep))},

 cardG(c){return {id:'x'+c.code,name:c.name,loc:c.location,area:(c.location||'').split(',')[0],since:c.sinceYear||'',pil:c.pilgrimages||0,intro:c.intro||'',cnt:c.members||0,code:c.code,active:true}},
 cache(c){const g=this.cardG(c),i=S.adm.gurus.findIndex(x=>x.code===g.code);if(i>=0)S.adm.gurus[i]=g;else S.adm.gurus.push(g);return g},
 async pullAssoc(){
  const as=await this.call('GET','/associations'),a=as[0];
  if(a){this.cache({code:a.guru.code,name:a.guru.name,location:a.guru.location});
   S.myGuru={id:a.id,status:a.status==='ACTIVE'?'ACTIVE':'REQUESTED',name:a.guru.name,code:a.guru.code,share:{p:a.share.deeksha,n:a.share.niyamam,o:a.share.pooja,i:a.share.irumudi,h:a.share.history}}}
  else S.myGuru=null;
  const ir=a&&a.status==='ACTIVE'?await this.call('GET','/community/irumudi'):[];
  const l=ir[0];
  if(l){S.irum={code:l.guru.code,name:l.guru.name,date:String(l.updatedAt).slice(0,10),items:l.items.map(i=>i.text),note:l.note};
   this.ids.irum={};S.ticks={};l.items.forEach(i=>{this.ids.irum[i.text]=i.id;S.ticks[i.text]=i.done})}
  else S.irum=null;
  S.events=a&&a.status==='ACTIVE'?(await this.call('GET','/community/events')).map(e=>this.evt(e)):[]},
 evt(e){return {id:e.id,t:e.title,w:e.when||'Date to be confirmed',v:e.venue||'Venue to be confirmed'}},
 async pullApp(){
  const r=await this.call('GET','/guru/applications/mine'),a=r.application;
  S.app=a?{name:a.fullName,mobile:this.me.phone,loc:a.location,dk:a.deekshaCount,pil:a.pilgrimageCount,first:a.firstPilgrimYear||'',exp:a.experience,refs:a.referees,docs:'',
   status:{SUBMITTED:'PENDING',MORE_INFO:'NEEDS_MORE_INFORMATION',REJECTED:'REJECTED',APPROVED:'APPROVED'}[a.status],submitted:String(a.submittedAt).slice(0,10),msg:a.decisionNote||''}:null},
 async pullGuru(){
  const [list,nf,ir,ev]=await Promise.all([this.call('GET','/guru/associations'),this.call('GET','/guru/notifications?limit=30'),this.call('GET','/guru/irumudi'),this.call('GET','/guru/events')]);
  S.events=ev.map(e=>this.evt(e));
  const act=list.filter(a=>a.status==='ACTIVE'),req=list.filter(a=>a.status==='PENDING');
  const sums=await Promise.all(act.map(a=>this.call('GET','/guru/associations/'+a.id+'/summary').catch(()=>({}))));
  this.ids.mem={};this.ids.req={};
  const members=act.map((a,i)=>{const id=i+1,s=sums[i]||{},d=s.deeksha,n=s.niyamamToday,ir2=s.irumudi;this.ids.mem[id]=a.id;
   return {id,name:a.swami.name,loc:a.swami.city,state:d?'active':'none',dn:d?d.number:0,day:d?d.dayNumber:0,nia:n?[n.done,n.total]:[0,0],last:0,
    sh:{p:a.share.deeksha,n:a.share.niyamam,o:a.share.pooja,i:a.share.irumudi,h:a.share.history},irum:ir2&&ir2.total?Math.round(100*ir2.done/ir2.total):0}});
  const requests=req.map((a,i)=>{const id=101+i;this.ids.req[id]=a.id;return {id,name:a.swami.name+(a.swami.city?' · '+a.swami.city:'')}});
  S.gm={members,requests,invites:[]};
  this.notifs=nf;
  S.irum=ir.shared?{code:S.guru.code,name:this.me.displayName,date:String(ir.updatedAt).slice(0,10),items:ir.items.map(i=>i.text),note:ir.note}:null},

 // ---------- content ----------
 CAT:{Saranam:'SARANAM',Thought:'THOUGHT',Story:'STORY',Tattvam:'TATTVAM',Bhajan:'BHAJAN',Trivia:'TRIVIA'},
 catName(c){return Object.keys(this.CAT).find(k=>this.CAT[k]===c)},
 mapItem(it){return {cat:this.catName(it.category),id:it.id,tt:it.titleTe,ti:it.titleEn,te:it.textTe,en:it.textEn,tr:it.transliteration,mean:it.meaningTe,audio:it.audioRef,img:it.imageRef,src:it.source,rev:'',status:'APPROVED',pub:'',exp:'',fest:'',on:''}},
 addCT(c){const i=CT.findIndex(x=>x.id===c.id);if(i>=0)CT[i]=c;else CT.push(c)},
 async pullContent(day){
  const d=day||today(),r=await this.call('GET','/content/today'+(day&&day!==today()?'?date='+day:''));
  const p={};for(const k of Object.keys(this.CAT)){const it=r.items[this.CAT[k]];if(it){const c=this.mapItem(it);this.addCT(c);p[k]=c}}
  this.picks[d]=p;if(r.festival)FESTD[d]=r.festival;
  if(!day||day===today()){const f=await this.call('GET','/favourites');f.forEach(it=>this.addCT(this.mapItem(it)));S.fav=f.map(x=>x.id)}},
 pick(cat,d){const p=this.picks[d];if(p)return p[cat]||null;
  if(!this.loading[d]&&this.me&&(d===today()||this.me.role==='ADMIN')){this.loading[d]=1;this.pullContent(d).then(()=>{delete this.loading[d];render()},()=>{this.picks[d]={}})}
  return null},
 engage(k,id){const m={listen:'LISTEN',read:'READ',share:'SHARE'}[k];if(m&&/^[0-9a-f-]{36}$/.test(id))this.call('POST','/content/'+id+'/engage',{kind:m}).catch(()=>{})},

 // ---------- admin ----------
 async pullAdmin(){
  const [apps,gs,ct]=await Promise.all([this.call('GET','/admin/applications'),this.call('GET','/admin/gurus'),this.call('GET','/admin/content')]);
  const old=Object.fromEntries((S.adm.apps||[]).map(a=>[a.id,a]));
  S.adm.apps=apps.map(a=>({id:a.id,name:a.fullName,loc:a.location,mobile:a.phone,dk:a.deekshaCount,pil:a.pilgrimageCount,first:a.firstPilgrimYear||'',exp:a.experience,refs:a.referees,docs:'None stored',
   status:{SUBMITTED:'PENDING',MORE_INFO:'NEEDS_MORE_INFORMATION',REJECTED:'REJECTED',APPROVED:'APPROVED'}[a.status],evid:(old[a.id]||{}).evid||{},rnotes:(old[a.id]||{}).rnotes||'',msg:a.decisionNote||''}));
  S.adm.gurus=gs.map(g=>({id:g.userId,name:g.name,loc:g.location,since:'',pil:g.pilgrimageCount,intro:'',cnt:g.members,code:g.code,active:g.active}));
  S.adm.log=S.adm.log||[];
  CT.length=0;ct.forEach(it=>CT.push({cat:this.catName(it.category),id:it.id,tt:it.titleTe,ti:it.titleEn,te:it.textTe,en:it.textEn,tr:it.transliteration,mean:it.meaningTe,audio:it.audioRef,img:it.imageRef,src:it.source,
   rev:it.reviewerName,status:it.status==='WITHDRAWN'?'DRAFT':it.status,pub:String(it.publishFrom).slice(0,10),exp:it.expireOn?String(it.expireOn).slice(0,10):'',fest:it.festival,on:it.onDate?String(it.onDate).slice(0,10):''}))},
 contentBody(c){const d=s=>s&&/^\d{4}-\d{2}-\d{2}$/.test(s)?s:undefined;
  return {category:API.CAT[c.cat],titleTe:c.tt,titleEn:c.ti,textTe:c.te,textEn:c.en,transliteration:c.tr,meaningTe:c.mean,audioRef:c.audio,imageRef:c.img,source:c.src,publishFrom:d(c.pub),expireOn:d(c.exp),festival:c.fest,onDate:d(c.on)}},
};

// ---------- catching user actions ----------
// cap: runs instead of the old handler. aft: runs after the old handler has updated the screen state.
function apiCap(type,sel,fn){document.addEventListener(type,ev=>{if(!API.on||!API.ready)return;const el=ev.target.closest&&ev.target.closest(sel);if(!el)return;ev.stopPropagation();Promise.resolve().then(()=>fn(el,ev)).catch(e=>API.fail(e))},true)}
function apiCapIf(type,sel,test,fn){document.addEventListener(type,ev=>{if(!API.on||!API.ready)return;const el=ev.target.closest&&ev.target.closest(sel);if(!el||!test(el))return;ev.stopPropagation();Promise.resolve().then(()=>fn(el,ev)).catch(e=>API.fail(e))},true)}
function apiAft(type,sel,fn){document.addEventListener(type,ev=>{if(!API.on||!API.ready)return;const el=ev.target.closest&&ev.target.closest(sel);if(!el)return;Promise.resolve().then(()=>fn(el,ev)).catch(e=>API.fail(e))})}
const apiView=()=>document.getElementById('view');
const apiVal=id=>{const e=document.getElementById(id);return e?e.value:''};
const SCOPE={p:'deeksha',o:'pooja',n:'niyamam',i:'irumudi',h:'history'};
const scopeBody=s=>{const o={};for(const k in SCOPE)o[SCOPE[k]]=!!(s&&s[k]);return o};

// Sign-in screens
document.addEventListener('click',ev=>{if(!API.on)return;const id=ev.target.closest&&ev.target.closest('button');if(!id)return;const s=API.si;
 const go=async fn=>{s.err='';s.busy=true;try{await fn()}catch(e){s.err=e.message}s.busy=false;render()};
 if(id.id==='sgo')go(async()=>{const r=await API.call('POST','/auth/otp/request',{phone:apiVal('sphone')});s.phone=apiVal('sphone');s.dev=r.devCode||'';s.step='code'});
 if(id.id==='sback'){s.step='phone';s.dev='';render()}
 if(id.id==='sverify')go(async()=>{const r=await API.call('POST','/auth/otp/verify',{phone:s.phone,code:apiVal('scode')});API.setTok(r.accessToken,r.refreshToken);
  if(r.isNew){s.step='name';s.dev=''}else{await API.pull();API.ready=true}});
 if(id.id==='ssave')go(async()=>{const n=apiVal('sname').trim(),c=apiVal('scity').trim();if(!n)throw new Error('Enter your name.');
  await API.call('PATCH','/me',{displayName:n,city:c});await API.pull();API.ready=true;S.tab='home'})});

// Account card, edit details, sign out, delete account
document.addEventListener('click',ev=>{if(!API.on||!API.ready)return;const b=ev.target.closest&&ev.target.closest('#myedit,#signout');if(!b)return;
 if(b.id==='signout')API.signOut();
 if(b.id==='myedit'){const d=document.getElementById('dlg'),m=API.me;
  d.innerHTML=`<h1 style="font-size:22px">Your details</h1><div class="field"><label for="enm">Name</label><input id="enm" type="text" maxlength="80" value="${esc(m.displayName)}"></div><div class="field"><label for="ect">City or town</label><input id="ect" type="text" maxlength="80" value="${esc(m.city)}"></div><div class="row"><button class="btn ghost" id="cx">Cancel</button><button class="btn" id="ok">Save</button></div>`;
  d.showModal();d.querySelector('#cx').onclick=()=>d.close();
  d.querySelector('#ok').onclick=()=>{const n=d.querySelector('#enm').value.trim();if(!n)return;d.close();API.run(()=>API.call('PATCH','/me',{displayName:n,city:d.querySelector('#ect').value.trim()}))}}});
apiCap('click','[data-stub="Delete"]',()=>{const d=document.getElementById('dlg');
 d.innerHTML=`<h1 style="font-size:22px">Delete your account?</h1><p class="sub">This removes your Deeksha records, links to Guruswamis and saved items. It cannot be undone.</p><div class="row"><button class="btn ghost" id="cx">Keep my account</button><button class="btn" id="ok">Delete</button></div>`;
 d.showModal();d.querySelector('#cx').onclick=()=>d.close();
 d.querySelector('#ok').onclick=async()=>{try{await API.call('DELETE','/me');API.signOut(true)}catch(e){d.close();API.fail(e)}}});
apiAft('click','[data-lang]',()=>API.call('PATCH','/me',{language:S.lang}));

// Deeksha: start, end, tag a Guruswami
apiCap('click','[data-fl="go"]',async()=>{const f=S.fl;
 const prior=Math.max(0,f.count-1-S.dj.records.length);
 const sel=NIA_T.concat(f.custom).filter(x=>f.nia[x]);
 await API.call('PATCH','/me',{priorDeekshas:prior});
 const r=await API.call('POST','/deeksha',{startDate:f.date,yatraDate:f.yatra||undefined,title:titleFor(f.count)||undefined});
 API.keep[r.active.id]={names:sel,done:sel.map(()=>false),day:today()};API.store('ss_nia',JSON.stringify(API.keep));
 S.fl=null;S.sub='active';await API.pull(['deeksha']);render()});
const dlgKind=()=>{const d=document.getElementById('dlg');if(d.querySelector('input[name=es]'))return 'end';if(d.querySelector('#gtd'))return 'tag';const h=d.querySelector('h1');if(h&&/Remove the Guruswami tag/.test(h.textContent))return 'untag';return ''};
apiCapIf('click','#dlg #ok',()=>!!dlgKind(),async(el)=>{const d=document.getElementById('dlg');
 if(d.querySelector('input[name=es]')){const a=S.dj.active,st=d.querySelector('input[name=es]:checked').value,note=d.querySelector('#enote').value.trim();
  d.close();
  await API.run(async()=>{const n=(st==='ended'?'Ended early. ':'')+note;if(n)await API.call('PATCH','/deeksha/'+a.id,{notes:n});await API.call('POST','/deeksha/'+a.id+'/complete',{})},['deeksha']);S.sub='journey';render();return}
 if(d.querySelector('#gtd')){const a=S.dj.active,r=d.querySelector('input[name=gt]:checked'),dt=d.querySelector('#gtd').value,er=d.querySelector('#gte'),cur=gcur(a);
  const gs=S.adm.gurus.filter(g=>g.active);
  if(!r){er.textContent='Choose a Guruswami.';return}
  let body={fromDate:dt};
  if(r.value==='x'){const n=d.querySelector('#gtn').value.trim();if(!n){er.textContent='Enter the name.';return}body.guruName=n}else body.guruCode=gs[+r.value].code;
  if(!dt||dt<a.start||dt>today()){er.textContent='Pick a date between the start of this Deeksha and today.';return}
  if(cur&&cur.n===(body.guruName||gs[+r.value].name)){er.textContent='This Guruswami is already tagged.';return}
  try{await API.call('POST','/deeksha/'+a.id+'/guru-tag',body)}catch(e){er.textContent=e.message;return}
  d.close();await API.pull(['deeksha']);render();return}
 if(dlgKind()==='untag'){d.close();await API.run(()=>API.call('DELETE','/deeksha/'+S.dj.active.id+'/guru-tag'),['deeksha'])}
 });
apiAft('change','[data-an]',()=>{const a=S.dj.active;if(!a)return;API.keepNia();API.call('PUT','/niyamam/today',{done:a.nia.filter(x=>x.d).length,total:Math.max(1,a.nia.length)})});
apiAft('change','[data-a]',()=>API.keepNia());
apiCap('click','#pdone',()=>API.run(()=>API.call('PUT','/pooja/today',{}),['deeksha']));
apiCap('click','#pundo',()=>{});

// Join a Guruswami
apiCap('click','#findg',async()=>{S.jn.code=apiVal('jcode');const c=S.jn.code.trim().toUpperCase();
 try{const r=await API.call('GET','/gurus/lookup?code='+encodeURIComponent(c));API.cache(r);S.jn.found=r.code}catch(e){if(e.status!==404)throw e;S.jn.found=false}render()});
apiCap('click','#nsearch',async()=>{const j=S.jn;j.q=apiVal('npl');j.rad=+apiVal('nrad');
 try{const r=await API.call('GET','/gurus/nearby?place='+encodeURIComponent(j.q.trim())+'&radiusKm='+j.rad);
  r.results.forEach(x=>API.cache(x));j.res={place:r.origin.name,rad:j.rad,list:r.results.map(x=>({code:x.code,km:x.withinKm}))}}
 catch(e){if(e.status===400||e.status===404)j.res={err:e.status===404?'We could not find that place. Try a nearby city.':e.message};else throw e}render()});
apiCap('click','#joing',async()=>{const j=S.jn;await API.call('POST','/associations',{code:j.found,via:j.mode==='near'?'NEARBY':'CODE',share:scopeBody(j.share)});
 S.jn=null;S.sub=null;await API.pull(['assoc']);render()});
apiCap('click','#cancelreq,#leaveg',()=>API.run(async()=>{await API.call('DELETE','/associations/'+S.myGuru.id);S.sub=null},['assoc']));
apiAft('change','[data-mg]',()=>API.call('PATCH','/associations/'+S.myGuru.id+'/share',scopeBody(S.myGuru.share)));
apiAft('click','#stopall',()=>API.call('PATCH','/associations/'+S.myGuru.id+'/share',scopeBody(S.myGuru.share)));
apiAft('change','[data-tick]',e=>{const t=S.irum.items[e.dataset.tick],id=API.ids.irum[t];if(id)API.call('PUT','/community/irumudi/items/'+id+'/tick',{done:!!S.ticks[t]})});

// Apply to become a Guruswami
apiCap('click','#apsubmit',async()=>{const a=S.ap;
 if(!a.name.trim()||!a.loc.trim()||!a.exp.trim()||(+a.pil||0)<18){a.err=true;render();return}
 a.err=false;
 await API.call('POST','/guru/applications',{fullName:a.name.trim(),location:a.loc.trim(),deekshaCount:+a.dk||0,pilgrimageCount:+a.pil||0,firstPilgrimYear:+a.first||undefined,experience:a.exp.trim(),referees:(a.refs||'').trim()||undefined});
 S.ap=null;S.sub=null;await API.pull(['app']);render()});

// Guruswami: requests, members, settings, Irumudi
const apiMem=e=>API.ids.mem[+e.dataset.rm],apiReq=a=>API.ids.req[+a];
apiCap('click','[data-acc]',e=>API.run(()=>API.call('POST','/guru/associations/'+apiReq(e.dataset.acc)+'/accept'),['guru']));
apiCap('click','[data-dec]',e=>API.run(()=>API.call('POST','/guru/associations/'+apiReq(e.dataset.dec)+'/decline'),['guru']));
apiCap('click','[data-rm]',e=>API.run(async()=>{await API.call('POST','/guru/associations/'+apiMem(e)+'/end');S.tk='members'},['guru']));
const GPK={showPil:'showPilgrimages',showCnt:'showMemberCount',nearby:'appearInNearby'};
apiCap('change','[data-gp]',async e=>{const k=e.dataset.gp,on=e.checked;
 if(k==='nearby'&&on&&!API.me.guru.placeSet){await apiPlaceDialog();return}
 await API.run(()=>API.call('PATCH','/guru/profile',{[GPK[k]]:on}),[])});
apiCap('change','#gpintro',e=>API.run(()=>API.call('PATCH','/guru/profile',{intro:e.value}),[]));
const GNK={pooja:'notifyPooja',nia:'notifyNiyamam',deek:'notifyDeeksha',req:'notifyRequest'};
apiCap('change','[data-gn]',e=>API.run(()=>API.call('PATCH','/guru/profile',{[GNK[e.dataset.gn]]:e.checked}),[]));
apiCap('click','#irshare',()=>API.run(async()=>{const it=S.ird.items.map(x=>x.trim()).filter(Boolean);
 await API.call('PUT','/guru/irumudi',{note:S.ird.note.trim(),items:it});S.ird=null},['guru']));
apiCap('click','#irwd',()=>API.run(async()=>{await API.call('DELETE','/guru/irumudi');S.ird=null},['guru']));
apiCapIf('click','#dlg #sv',()=>!!document.querySelector('#dlg #et'),async()=>{const d=document.getElementById('dlg'),t=d.querySelector('#et').value.trim();if(!t)return;
 const when=d.querySelector('#ew').value.trim(),venue=d.querySelector('#ev').value.trim();d.close();
 await API.run(()=>API.call('POST','/guru/events',{title:t,when:when||undefined,venue:venue||undefined}),['guru'])});
function apiPlaceDialog(){return new Promise(res=>{const d=document.getElementById('dlg');
 d.innerHTML=`<h1 style="font-size:22px">Where are you based?</h1><p class="sub">Swamis find you by city or area. Only the city or area is shown, never an address.</p><div class="field"><label for="plq">City or area</label><input id="plq" type="text" autocomplete="off" placeholder="For example Guntur"></div><div id="plr"></div><div class="row"><button class="btn ghost" id="cx">Cancel</button></div>`;
 d.showModal();d.querySelector('#cx').onclick=()=>{d.close();render();res()};
 const inp=d.querySelector('#plq');inp.oninput=async()=>{if(inp.value.trim().length<2){d.querySelector('#plr').innerHTML='';return}
  try{const ps=await API.call('GET','/places?q='+encodeURIComponent(inp.value.trim()));
   d.querySelector('#plr').innerHTML=ps.map(p=>`<button class="btn ghost" data-pl="${p.id}" style="width:100%;margin-top:6px;text-align:left">${esc(p.name)}${p.state?', '+esc(p.state):''}</button>`).join('')||'<p class="sub">No match in the list.</p>';
   d.querySelectorAll('[data-pl]').forEach(b=>b.onclick=()=>{d.close();API.run(()=>API.call('PATCH','/guru/profile',{placeId:b.dataset.pl,appearInNearby:true}),[]).then(res)})}catch(e){}}})}

// Guruswami notifications come from the server
genFeed=function(){const now=Date.now(),K={POOJA_DONE:'pooja',NIYAMAM_DONE:'nia',DEEKSHA_STARTED:'deek',JOIN_REQUEST:'req'};
 return API.on?API.notifs.map(n=>({k:K[n.type],txt:n.text,ago:Math.max(1,Math.round((now-Date.parse(n.createdAt))/6e4))})):[]};
// Opening the notification list marks them read.
apiAft('click','[data-tk="notif"]',()=>{API.call('POST','/guru/notifications/read').catch(()=>{})});

// Saved items and listens
apiAft('click','[data-fav]',e=>{const id=e.dataset.fav;if(/^[0-9a-f-]{36}$/.test(id))API.call(S.fav.includes(id)?'PUT':'DELETE','/favourites/'+id)});

// Admin
apiCap('click','[data-aact]',async e=>{const a=getApp(S.ad),k=e.dataset.aact,msg=(apiVal('rmsg')||'').trim();a.msg=msg;a.rnotes=apiVal('rn');S.adErr='';
 if(k==='review'){render();return}
 if(k==='info'||k==='reject'){if(!msg){S.adErr=k==='info'?'Write a message so the applicant knows what to add.':'A reason is required to reject.';render();return}}
 if(k==='approve'){const ev=a.evid||{};if(!(ev.ref||ev.hist||ev.doc)){S.adErr='Tick at least one independent confirmation before approving.';render();return}
  if(+a.pil<18&&!a.rnotes.trim()){S.adErr='Declared pilgrimages are below 18. Add a note on why you are approving.';render();return}}
 await API.call('POST','/admin/applications/'+a.id+'/decision',{decision:{approve:'APPROVE',reject:'REJECT',info:'MORE_INFO'}[k],note:k==='approve'?(a.rnotes||undefined):msg});
 S.ad=null;await API.pull();render()});
apiCap('click','[data-gact]',e=>{const [id,act]=e.dataset.gact.split(':');if(act!=='toggle')return;const g=S.adm.gurus.find(x=>x.id===id);
 return API.run(()=>API.call('POST','/admin/gurus/'+id+(g.active?'/deactivate':'/reactivate'),g.active?{note:'Deactivated by an administrator'}:undefined))});
apiCap('click','#cnew',()=>API.run(async()=>{const c=await API.call('POST','/admin/content',{category:'SARANAM',publishFrom:today()});S.ci=c.id;S.cerr=''}));
apiCap('click','[data-cact]',async e=>{const c=CT.find(x=>x.id===S.ci),a=e.dataset.cact;S.cerr='';
 const save=async()=>{await API.call('PATCH','/admin/content/'+c.id,API.contentBody(c))};
 try{
  if(a==='submit'){if(!c.te.trim()||!c.src.trim()||!c.pub){S.cerr='Add the Telugu content, a source and a publication date before submitting.';render();return}
   await save();await API.call('POST','/admin/content/'+c.id+'/submit')}
  else if(a==='approve'){const r=apiVal('rvn').trim();if(!r){S.cerr='Enter the religious reviewer’s name before approving.';render();return}
   await API.call('POST','/admin/content/'+c.id+'/approve',{reviewerName:r,source:c.src||undefined})}
  else if(a==='draft')await API.call('POST','/admin/content/'+c.id+'/withdraw');
 }catch(err){S.cerr=err.message}
 await API.pull();render()});
// Edits stay in the open editor. They are saved as a draft when the editor closes, and sent again on submit.
apiCap('click','#cback',()=>API.run(async()=>{const c=CT.find(x=>x.id===S.ci);if(c&&c.status==='DRAFT')await API.call('PATCH','/admin/content/'+c.id,API.contentBody(c));S.ci=null;S.cerr=''}));

// Account card on the Profile screen
{const _vp=V.profile;V.profile=function(){const h=_vp.apply(this,arguments);return API.on&&API.ready&&!S.sub?h.replace('</h1>','</h1>'+API.acct()):h}}

// Hooks the native app calls through the WebView.
window.__ssTok=function(a){if(a){API.tok=a;API.store('ss_at',a)}if(window.__ssTokRes){window.__ssTokRes(!!a);window.__ssTokRes=null}};
window.__ssSync=function(){if(API.on&&API.ready&&!API.booting)API.pull().then(()=>render()).catch(()=>{})};
