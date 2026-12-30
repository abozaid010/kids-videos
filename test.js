// Run: node test.js   (a small fake browser with a fake clock; no packages needed)
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const FILES=['store','picker','player','quiz-bank','quiz','parent','app'].map(f=>[f,fs.readFileSync(f+'.js','utf8')]);
const html=fs.readFileSync('index.html','utf8');
const ALL=JSON.parse(html.match(/window\.LISTS = (.*);<\/script>/)[1]);
const AGE='6-7',ok=(v,age)=>{const[a,b]=age.split('-');return v.a[0]<=b&&v.a[1]>=a};
const elig=(age=AGE,L=ALL)=>L.map(l=>l.videos.filter(v=>ok(v,age)));
const [L_,U,R_,D,OK]=[37,38,39,40,13];

function boot({store={},readyLate=false,tv=false,age=null,path='/kids-videos/',search='',lists=ALL,noStorage=false,date=Date.UTC(2026,11,30,8)}={}){
  if(age){const k=path.includes('preview')?'kids-tv-preview':'kids-tv',o=JSON.parse(store[k]||'{"v":1}');o.age=age;store[k]=JSON.stringify(o)}
  let now=date,seq=0,timers=new Map(),loaded=[],calls=[],hist=[],L={},doc;
  class El{
    constructor(tag){this.tagName=(tag||'x').toUpperCase();this.kids=[];this.parentNode=null;this.attrs={};this.style={setProperty(){}};this.hidden=false;this.disabled=false;this.text='';this.cls=new Set();const c=this.cls;this.classList={add:x=>c.add(x),remove:x=>c.delete(x),contains:x=>c.has(x)}}
    get className(){return[...this.cls].join(' ')} set className(v){this.cls.clear();v.split(' ').filter(Boolean).forEach(x=>this.cls.add(x))}
    get children(){return this.kids} get firstChild(){return this.kids[0]||null}
    get textContent(){return this.text+this.kids.map(k=>k.textContent).join('')}
    set textContent(v){if(this.contains(doc.activeElement)&&this!==doc.activeElement)doc.activeElement=null;this.kids=[];this.text=String(v)}
    set innerHTML(v){this.html=v}
    appendChild(c){this.kids.push(c);c.parentNode=this;return c} removeChild(c){this.kids=this.kids.filter(k=>k!==c)}
    contains(x){return this===x||this.kids.some(k=>k.contains(x))}
    setAttribute(k,v){this.attrs[k]=v} getAttribute(k){return k in this.attrs?this.attrs[k]:null}
    focus(){doc.activeElement=this} blur(){if(doc.activeElement===this)doc.activeElement=null}
    get offsetParent(){for(let e=this;e;e=e.parentNode)if(e.hidden)return null;return{}}
    querySelectorAll(){const out=[],go=e=>e.kids.forEach(k=>{if(k.tagName==='BUTTON')out.push(k);go(k)});go(this);return out}
    getBoundingClientRect(){const[l,t,w,h]=rect(this);return{left:l,top:t,width:w,height:h}}
    scrollIntoView(){} addEventListener(){} play(){return Promise.resolve()} pause(){}
  }
  // Rows of buttons, close to the real page: static buttons have fixed places, made ones flow in their box.
  const fixed=new Map();
  function rect(e){if(fixed.has(e))return fixed.get(e);let top=0;const all=doc.getElementById('parent').contains(e)?doc.getElementById('parent').querySelectorAll():null;
    const box=e.parentNode.tagName==='LI'?e.parentNode.parentNode:e.parentNode,mates=box.querySelectorAll().filter(b=>(b.parentNode.tagName==='LI'?b.parentNode.parentNode:b.parentNode)===box),i=mates.indexOf(e);
    const cols=box.className==='pin-keys'||box===els.queue?3:box.className==='vids'?1:9;
    if(all){const boxes=[];all.forEach(b=>{const x=b.parentNode.tagName==='LI'?b.parentNode.parentNode:b.parentNode;if(!boxes.includes(x))boxes.push(x)});top=boxes.indexOf(box)*2000}else if(box===els.queue)top=900;
    const x=(i%cols)*100;return[box.className==='pin-keys'?x:800-x,top+Math.floor(i/cols)*70,90,60]}
  const els={};for(const m of html.matchAll(/<(\w+)[^>]*? id="([\w-]+)"([^>]*)>/g)){els[m[2]]=new El(m[1]);els[m[2]].hidden=/\bhidden\b/.test(m[3])}
  const place=(p,ids,y,x0=900,dx=200)=>ids.forEach((k,i)=>{const e=typeof k==='string'?els[k]:k;els[p].appendChild(e);fixed.set(e,[x0-i*dx,y,180,60])});
  const cards=ALL.map((_,i)=>{const c=new El('button');c.setAttribute('data-list',String(i));return c}),ages=['2-3','4-5','6-7','8-9'].map(a=>{const b=new El('button');b.setAttribute('data-age',a);return b});
  place('home',ages,20,700,150);place('home',['start','resume'],110);place('home',cards.slice(0,3),200,800,350);place('home',cards.slice(3),400,800,350);place('home',['parents','switch'],700);
  place('stage',['goon'],300);place('stage',['again'],350);els.watch.appendChild(els.stage);els.stage.appendChild(els.paused);els.stage.appendChild(els.done);els.paused.appendChild(els.goon);els.stage.kids=els.stage.kids.filter(k=>k.tagName!=='BUTTON');els.done.appendChild(els.again);
  place('watch',['back','prev','toggle','next','full'],800);els.watch.appendChild(els.queue);place('limit',['limithome','more'],500);
  els.stage.requestFullscreen=()=>{doc.fullscreenElement=els.stage;return Promise.resolve()};
  const body=new El('body');body.className='home';const root=new El('html');root.requestFullscreen=()=>{calls.push('fullPage');doc.fullscreenElement=root;return Promise.resolve()};
  doc={activeElement:null,documentElement:root,body,head:new El('head'),fullscreenElement:null,visibilityState:'visible',
    getElementById(i){assert(els[i],'missing #'+i);return els[i]},createElement:t=>new El(t),querySelectorAll:s=>s==='.card'?cards:s==='.age'?ages:assert.fail(s),
    exitFullscreen(){this.fullscreenElement=null;calls.push('exitFs');return Promise.resolve()},addEventListener(e,f){(L['doc-'+e]=L['doc-'+e]||[]).push(f)}};
  const add=(f,d,r)=>{timers.set(++seq,{f,at:now+d,r:r?d:0});return seq};
  class FakeDate extends Date{constructor(...a){super(...(a.length?a:[now]))} static now(){return now}}
  const w={LISTS:JSON.parse(JSON.stringify(lists)),IS_TV:tv,innerHeight:1000,focus(){},document:doc,navigator:{},location:{origin:'x',pathname:path,search},Date:FakeDate,scrollTo(){},scrollBy(){},addEventListener(e,f){L[e]=f},
    history:{pushState(){hist.push(1)},back(){hist.pop();L.popstate()}},
    localStorage:noStorage?{getItem(){throw Error('no')},setItem(){throw Error('no')},removeItem(){throw Error('no')}}:{getItem:k=>k in store?store[k]:null,setItem(k,v){store[k]=String(v)},removeItem(k){delete store[k]}},
    setTimeout:(f,d)=>add(f,d||0),setInterval:(f,d)=>add(f,d,1),clearTimeout:i=>timers.delete(i),clearInterval:i=>timers.delete(i)};
  let ev,st=5,pos=0,since=now;const time=()=>pos+(st===1?(now-since)/1000:0),setSt=d=>{pos=time();since=now;st=d};
  const dur=id=>{for(const l of lists)for(const v of l.videos)if(v.id===id)return v.d};
  w.YT={PlayerState:{ENDED:0,PLAYING:1,PAUSED:2},Player:function(_,o){ev=o.events;w.vars=o.playerVars;Object.assign(this,{loadVideoById(v){loaded.push(v.videoId);starts.push(v.startSeconds);st=-1;pos=v.startSeconds;since=now},stopVideo(){setSt(5);calls.push('stop')},getCurrentTime:time,getDuration:()=>dur(loaded[loaded.length-1]),unloadModule(m){calls.push('unload '+m)},setOption(m,o,v){calls.push('option '+m+' '+o+' '+JSON.stringify(v))},
    pauseVideo(){setSt(2);ev.onStateChange({data:2})},playVideo(){setSt(1);ev.onStateChange({data:1})}})}};
  const starts=[];w.window=w;vm.createContext(w);FILES.forEach(([f,src])=>vm.runInContext(src,w,{filename:f+'.js'}));
  const key=(k,x={})=>{let p=false;(L['doc-keydown']||[]).forEach(f=>f({keyCode:k,preventDefault(){p=true},...x}));const a=doc.activeElement;if(k===13&&!p&&a&&!a.disabled)a.onclick()};
  const api={w,key,els,cards,ages,loaded,starts,calls,store,hist,document:doc,S:w.Store.data,Store:w.Store,get now(){return now},get date(){return now},
    back(){hist.pop();L.popstate()},focus:()=>doc.activeElement,screen:()=>['home','watching','quiz','limit','parent'].filter(c=>body.cls.has(c)).join(),
    state(d){setSt(d);ev.onStateChange({data:d})},apiChange(){ev.onApiChange()},err(){ev.onError({data:150})},ready(){ev.onReady()},seek(t){pos=t;since=now},
    pass(ms){const end=now+ms;for(;;){let b=null,k;for(const[i,t]of timers)if(t.at<=end&&(!b||t.at<b.at)){b=t;k=i}if(!b)break;now=Math.max(now,b.at);b.r?b.at+=b.r:timers.delete(k);b.f()}now=end},
    jump(ms){now+=ms;for(const[k,t]of[...timers])if(t.at<=now){if(t.r)t.at=now+250;else timers.delete(k);t.f()}},
    last(){return loaded[loaded.length-1]},one(){this.state(1);this.state(0)},
    see(sec){const d=dur(this.last());this.state(1);this.pass((sec===undefined?d:sec)*1000);if(sec===undefined)this.state(0)},
    options(){return els.quiz.querySelectorAll()},answer(right){const q=w.Quiz.current(),bs=this.options();const want=q.options[0];const txt=b=>b.kids[0].html||b.textContent;
      const isRight=b=>typeof want==='string'?txt(b)===want:txt(b).includes(want.svg)&&txt(b).includes(want.color);const b=bs.find(b=>isRight(b)===right);assert(b,'no option');b.onclick();return b},
    pin(p){for(const d of p)els.parent.querySelectorAll().find(b=>b.textContent==='٠١٢٣٤٥٦٧٨٩'[d]).onclick()},
    btn(id,t){const b=els[id].querySelectorAll().find(b=>b.textContent.includes(t));assert(b,'no button '+t);return b},
    reach(){const ts=()=>els[{home:'home',watching:'watch'}[api.screen()]||api.screen()].querySelectorAll().filter(b=>!b.disabled&&b.offsetParent);const seen=new Set([doc.activeElement]),q=[doc.activeElement];while(q.length){const b=q.pop();for(const k of[L_,U,R_,D]){b.focus();key(k);const f=doc.activeElement;if(!seen.has(f)){seen.add(f);q.push(f)}}}const miss=ts().filter(b=>!seen.has(b)).map(b=>b.textContent||Object.keys(els).find(k=>els[k]===b));assert.deepEqual(miss,[]);return seen.size}};
  w.onYouTubeIframeAPIReady();if(!readyLate)api.ready();return api}
const isBig=a=>a.document.body.cls.has('big');const E=elig(),N=E.map(l=>l.length),id=(l,v)=>E[l][v].id,catOf=x=>ALL.findIndex(l=>l.videos.some(v=>v.id===x));
const reboot=(a,o={})=>boot({store:a.store,date:a.date,...o});
let n=0;const only=process.argv[2];const t=(name,f)=>{if(only&&!name.includes(only))return;try{f()}catch(e){console.log('FAIL',name,'\n',e.stack.split('\n').slice(0,6).join('\n'));process.exitCode=1;return}n++;console.log('PASS',name)};
const list0=o=>{const a=boot(o);a.cards[0].onclick();return a},listEnd=a=>{for(let i=0;i<N[0];i++)a.one()};

// ---- one list after another, as before ----
t('lists: every list in order, 5 breaks of 60 s, then the end screen',()=>{const a=list0();
  E.forEach((l,li)=>{l.forEach(v=>{assert.equal(a.last(),v.id);assert(a.els.rest.hidden);a.one()});
    if(li<5){assert(!a.els.rest.hidden);assert(a.els.upnext.textContent.includes(ALL[li+1].name));const c=a.loaded.length;a.pass(59000);assert.equal(a.loaded.length,c,'started before 60 s');a.pass(1000);assert.equal(a.loaded.length,c+1,'not started at 60 s')}});
  const all=N.reduce((x,y)=>x+y);assert.equal(a.loaded.length,all);assert(!a.els.done.hidden);a.pass(1e7);assert.equal(a.loaded.length,all)});
t('each list button starts its own list',()=>ALL.forEach((l,i)=>{const a=boot();a.cards[i].onclick();assert.equal(a.last(),id(i,0))}));
t('late end event does not skip a video',()=>{const a=list0();a.one();a.state(0);assert.equal(a.last(),id(0,1))});
t('tap before the player is ready still plays',()=>{const a=boot({readyLate:true});a.cards[2].onclick();assert.equal(a.loaded.length,0);assert(!a.els.msg.hidden);a.ready();assert.equal(a.last(),id(2,0));assert.equal(a.hist.length,1);assert(a.els.msg.hidden)});
t('unavailable video is skipped; 3 in a row stops with a message',()=>{const a=list0();a.err();a.pass(3000);assert.equal(a.last(),id(0,1));a.err();a.pass(3000);a.err();const c=a.loaded.length;a.pass(60000);assert.equal(a.loaded.length,c);assert(!a.els.msg.hidden)});
t('unavailable last video still leads to the break',()=>{const a=list0();a.els.queue.kids[N[0]-1].kids[0].onclick();a.err();a.pass(3000);assert(!a.els.rest.hidden)});
t('home during the break cancels the next list',()=>{const a=list0();listEnd(a);a.els.back.onclick();const c=a.loaded.length;a.pass(120000);assert.equal(a.loaded.length,c);assert.equal(a.screen(),'home')});
t('slowed tab ends the break on time',()=>{const a=list0();listEnd(a);a.jump(61000);assert.equal(a.last(),id(1,0))});
t('break leaves the video full screen but keeps ours',()=>{let a=list0();a.document.fullscreenElement={};listEnd(a);assert(a.calls.includes('exitFs'));a=list0();a.document.fullscreenElement=a.els.stage;listEnd(a);assert(!a.calls.includes('exitFs'))});
t('pause button toggles; the player leaves the screen while paused',()=>{const a=list0();a.state(1);a.els.toggle.onclick();assert(!a.els.frame.cls.has('off'));a.pass(600);assert(a.els.toggle.textContent.includes('تشغيل'));assert(a.els.frame.cls.has('off'));assert(!a.els.paused.hidden);a.els.goon.onclick();assert(!a.els.frame.cls.has('off'));assert(a.els.paused.hidden);assert(a.els.toggle.textContent.includes('إيقاف'))});
t('previous button goes back',()=>{const a=list0();assert(a.els.prev.disabled);a.one();a.one();a.els.prev.onclick();assert.equal(a.last(),id(0,1));a.els.prev.onclick();assert.equal(a.last(),id(0,0));assert(a.els.prev.disabled)});

// ---- Smart Autoplay ----
for(const age of['6-7','8-9'])t('smart '+age+': full cycle without repeats, categories rotate, then a new cycle',()=>{const a=boot({age}),G=elig(age),total=G.flat().length;a.els.start.onclick();const got=[];
  for(let i=0;i<total;i++){got.push(a.last());a.one();if(!a.els.rest.hidden)a.pass(60000)}
  assert.equal(new Set(got).size,total);assert.deepEqual([...got].sort(),G.flat().map(v=>v.id).sort());
  assert.deepEqual(got.slice(0,6).map(catOf),[0,1,2,3,4,5]);
  const left=G.map(g=>g.length);let same=0;got.forEach((x,i)=>{if(i&&catOf(x)===catOf(got[i-1])){same++;assert.equal(left.filter(Boolean).length,1,'same category twice although others had videos')}left[catOf(x)]--});
  G.forEach((g,l)=>assert.deepEqual(got.filter(x=>catOf(x)===l),g.map(v=>v.id),'easy to hard'));
  assert.equal(a.S.cycle,2);assert(got.includes(a.last()));assert.equal(Object.keys(a.S.seen).length,0)});
t('smart: a 60 s break after each round of 6',()=>{const a=boot();a.els.start.onclick();for(let r=0;r<3;r++){for(let i=0;i<6;i++){assert(a.els.rest.hidden,'early break');a.one()}assert(!a.els.rest.hidden);a.pass(60000)}});
t('smart: goes on after a refresh, without repeats',()=>{let a=boot();a.els.start.onclick();const got=[];for(let i=0;i<4;i++){got.push(a.last());a.one()}a=reboot(a);a.els.start.onclick();assert(!got.includes(a.last()));assert.equal(catOf(a.last()),4)});
t('no repeat: home in the middle, then smart again, gives another video from another category',()=>{let a=boot();const got=[];for(let i=0;i<12;i++){a.els.start.onclick();got.push(a.last());a.see(12);a.els.back.onclick();if(i%4===3)a=reboot(a)}assert.equal(new Set(got).size,12);assert.deepEqual(got.slice(0,6).map(catOf),[0,1,2,3,4,5])});
t('no repeat: home in the middle, then the same list again, gives the next video',()=>{const a=boot();a.cards[0].onclick();a.see(12);a.els.back.onclick();a.cards[0].onclick();assert.equal(a.last(),id(0,1))});
t('no repeat: random use for a whole cycle never plays a started video again',()=>{for(let run=0;run<30;run++){let x=run*7919+1;const rnd=n=>(x=(x*1103515245+12345)%2147483648)%n;let a=boot();const started=new Set(),total=E.flat().length;a.els.start.onclick();let i=0;
  while(a.S.cycle===1&&i++<600){if(a.screen()==='home'){a.els.start.onclick();continue}if(a.screen()==='quiz'){a.pass(121000);continue}if(!a.els.rest.hidden){a.pass(60000);continue}const v=a.last();assert(!started.has(v),'played twice: '+v);const k=rnd(6);
    if(k===0){a.see(11);started.add(v);a.els.next.onclick()}else if(k===1){a.see(30);started.add(v);a.els.back.onclick()}else if(k===2){a.see(40);started.add(v);a=reboot(a)}else if(k===3){a.els.next.onclick()}else{started.add(v);a.see()}}
  assert.equal(a.S.cycle,2);assert.equal(started.size,total)}});
t('a started video is part of the next cycle again',()=>{const a=boot(),total=E.flat().length;a.els.start.onclick();a.see(30);const half=a.last();a.els.next.onclick();let i=0;const second=new Set();while(a.S.cycle<3&&i++<400){if(!a.els.rest.hidden){a.pass(60000);continue}if(a.S.cycle===2)second.add(a.last());a.one()}assert.equal(second.size,total);assert(second.has(half))});
t('a finished video is not offered again under "continue"',()=>{const a=boot();a.cards[0].onclick();a.see(E[0][0].d-1);a.els.back.onclick();assert(a.els.resume.hidden)});
t('a video skipped in the first seconds comes back later in the cycle',()=>{const a=boot();a.els.start.onclick();a.see(5);a.els.next.onclick();assert(!a.Store.isShown(id(0,0)))});
t('captions: switched off each time a video plays and when the captions part loads',()=>{const a=list0();const n=()=>a.calls.filter(c=>c==='option captions track {}').length;assert.equal(n(),0);a.state(1);assert.equal(n(),1);assert(a.calls.includes('unload captions'));a.apiChange();assert.equal(n(),2);a.state(0);a.state(1);assert.equal(n(),3)});
t('seen: 79% is not enough, 80% is',()=>{let a=list0();const d=E[0][0].d;a.see(Math.floor(d*.79)-1);assert(!a.Store.isSeen(id(0,0)));a.pass(3000);assert(a.Store.isSeen(id(0,0)))});
t('seen: jumping forward does not count',()=>{const a=list0();a.see(5);a.seek(E[0][0].d-3);a.pass(2500);a.state(0);assert(!a.Store.isSeen(id(0,0)))});
t('seen: watching the same part again does not count twice',()=>{const a=list0();const d=E[0][0].d;for(let i=0;i<4;i++){a.see(d*.3);a.seek(0)}assert(!a.Store.isSeen(id(0,0)))});
t('manual replay keeps the check mark, and other videos stay unseen',()=>{const a=boot();a.els.start.onclick();a.one();a.els.back.onclick();a.cards[0].onclick();assert.equal(a.last(),id(0,1),'list starts at the first unseen');assert(a.els.queue.kids[0].textContent.includes('✓'));a.els.queue.kids[0].kids[0].onclick();assert.equal(a.last(),id(0,0));a.see(5);a.els.back.onclick();assert(a.Store.isSeen(id(0,0)));assert(!a.Store.isSeen(id(0,1)))});
t('fully seen list plays again from the start when chosen',()=>{const a=boot();E[0].forEach(v=>a.Store.markSeen(v.id));a.cards[0].onclick();E[0].forEach(v=>{assert.equal(a.last(),v.id);a.one()});assert(!a.els.rest.hidden)});
t('smart: skipping always ends in a full cycle, and skipped videos come back',()=>{const a=boot(),total=E.flat().length;a.els.start.onclick();const first=a.last();a.els.next.onclick();const seen=new Set();let i=0;while(a.S.cycle===1&&i++<500){if(!a.els.rest.hidden){a.pass(60000);continue}if(i%3===0)a.els.next.onclick();else{seen.add(a.last());a.one()}}assert.equal(a.S.cycle,2);assert.equal(seen.size,total);assert(seen.has(first))});
t('smart: broken videos cannot block the cycle',()=>{const a=boot(),bad=new Set([id(1,2),id(3,1)]),total=E.flat().length;a.els.start.onclick();const seen=new Set();let i=0;while(a.S.cycle===1&&i++<500){if(!a.els.rest.hidden)a.pass(60000);else if(bad.has(a.last())){a.err();a.pass(3000)}else{seen.add(a.last());a.one()}}assert.equal(a.S.cycle,2);assert.equal(seen.size,total-2)});
t('resume continues at the same second',()=>{let a=boot();a.els.start.onclick();a.one();a.see(40);a=reboot(a);assert(!a.els.resume.hidden);a.els.resume.onclick();assert.equal(a.last(),id(1,0));assert(Math.abs(a.starts[0]-40)<=1,a.starts[0]);const d=E[1][0].d;a.see(d-41);a.state(0);assert(a.Store.isSeen(id(1,0)))});

// ---- ages and saved data ----
t('age buttons filter the lists; empty ages are off',()=>{const a=boot();assert.deepEqual(a.ages.map(b=>b.disabled),[true,true,false,false]);a.ages[3].onclick();assert.equal(a.S.age,'8-9');a.cards[0].onclick();assert.equal(a.els.queue.kids.length,elig('8-9')[0].length);const b=reboot(a);assert.equal(b.S.age,'8-9')});
t('the old saved position is moved into the new record',()=>{const a=boot({store:{'watch-position':id(3,4)}});assert(!a.els.resume.hidden);a.els.resume.onclick();assert.equal(a.last(),id(3,4));assert(!('watch-position'in a.store));a.one();assert.equal(a.last(),id(3,5))});
t('test page has its own data and leaves the live data alone',()=>{const store={'watch-position':id(3,4),'kids-tv':'{"v":1,"age":"8-9"}'},a=boot({store,path:'/kids-videos/preview/'});assert.equal(a.S.age,'6-7');a.els.start.onclick();a.one();assert.equal(store['watch-position'],id(3,4));assert.equal(store['kids-tv'],'{"v":1,"age":"8-9"}');assert(store['kids-tv-preview'])});
t('damaged or blocked storage does not break the site',()=>{for(const bad of['{','null','5','[]','{"seen":5,"history":{},"quiz":null,"parent":{"hiddenVideos":"x","dailyLimit":"a"},"age":7,"last":3,"progress":[]}']){const a=boot({store:{'kids-tv':bad}});a.els.start.onclick();a.see(10);a.state(0);assert.equal(a.loaded.length,2,bad)}const a=boot({noStorage:true});a.els.start.onclick();a.one();assert.equal(a.loaded.length,2)});
t('saved data stays small',()=>{const a=boot();for(let i=0;i<900;i++){a.Store.log('x',1,1,true);a.Store.quizDone({q:'q',type:'t',tries:1,result:'right'});a.S.days['2020-01-'+i]=1}a.Store.addTime(1);assert.equal(a.S.history.length,500);assert.equal(a.S.quiz.results.length,200);assert.equal(Object.keys(a.S.days).length,60)});

// ---- quiz ----
const toQuiz=(o={})=>{const a=boot(o);a.els.start.onclick();let i=0;while(a.screen()!=='quiz'&&i++<60){if(!a.els.rest.hidden)a.pass(60000);else a.see()}assert.equal(a.screen(),'quiz');return a};
t('quiz: after 30 minutes of playing, at the end of a video',()=>{const a=boot();a.els.start.onclick();let played=0,i=0;while(a.screen()!=='quiz'&&i++<60){if(!a.els.rest.hidden){a.pass(60000);continue}const d=E.flat().find(v=>v.id===a.last()).d;assert(played<1800,'quiz is late');played+=d;a.see()}assert(played>=1799&&played<1800+803,played);assert(a.els.rest.hidden,'break and quiz together')});
t('quiz: paused time and breaks do not count',()=>{const a=boot();a.els.start.onclick();a.see(20);a.els.toggle.onclick();a.pass(3600e3);assert(a.S.quiz.sinceLast<22);a.els.toggle.onclick();a.see(5);assert(a.S.quiz.sinceLast<28)});
t('quiz: wrong answer can be tried again, right answer plays the next video',()=>{const a=toQuiz(),c=a.loaded.length;a.answer(false);assert.equal(a.screen(),'quiz');assert(a.els.quiz.textContent.includes('حاولي'));a.pass(5000);assert.equal(a.screen(),'quiz');a.answer(true);assert(a.els.quiz.textContent.includes('أحسنتِ'));a.pass(2300);assert.equal(a.screen(),'watching');assert.equal(a.loaded.length,c+1);const r=a.S.quiz.results[0];assert.equal(r.result,'right');assert.equal(r.tries,2);assert(a.S.quiz.sinceLast<1);a.pass(200000);assert.equal(a.loaded.length,c+1,'started twice')});
t('quiz: goes on by itself after exactly 2 minutes',()=>{const a=toQuiz(),c=a.loaded.length;a.pass(119000);assert.equal(a.loaded.length,c);a.pass(1500);assert.equal(a.loaded.length,c+1);assert.equal(a.S.quiz.results[0].result,'timeout')});
t('quiz: Back goes home, and the quiz is still due later',()=>{const a=toQuiz();a.back();assert.equal(a.screen(),'home');const c=a.loaded.length;a.pass(200000);assert.equal(a.loaded.length,c);a.els.start.onclick();a.one();assert.equal(a.screen(),'quiz')});
t('quiz: counts across a refresh',()=>{let a=boot();a.S.quiz.sinceLast=1795;a.Store.save();a=reboot(a);a.els.start.onclick();a.see();assert.equal(a.screen(),'quiz')});
t('quiz: leaves the video full screen, so it can be seen',()=>{const a=boot();a.S.quiz.sinceLast=1800;a.els.start.onclick();a.document.fullscreenElement=a.els.stage;a.one();assert(a.calls.includes('exitFs'))});
t('quiz: short timer works on the test page only',()=>{let a=boot({search:'?quiz=20',path:'/kids-videos/preview/'});a.els.start.onclick();a.see();assert.equal(a.screen(),'quiz');a=boot({search:'?quiz=20'});a.els.start.onclick();a.see();assert.equal(a.screen(),'watching')});
t('quiz questions: 2 to 4 answers, one right answer, all ages, 4000 tries',()=>{const Q=boot().w.Quiz,k=o=>typeof o==='string'?o:o.svg+o.color,num=s=>Number(s.replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)));const types={};
  for(const age of['2-3','4-5','6-7','8-9'])for(let i=0;i<1000;i++){const q=Q.pick(age,[],[]);const o=q.options.map(k);(types[age]=types[age]||new Set()).add(q.type);assert(o.length>=2&&o.length<=4,q.q);assert.equal(o.filter(x=>x===o[0]).length,1,q.q);if(q.id!=='odd'&&!q.id.startsWith('odd'))assert.equal(new Set(o).size,o.length,q.q);
    if(q.type==='add'&&q.pic.includes('=')){assert.equal(num(q.pic[0])+num(q.pic[2]),num(o[0]))}if(q.type==='add'&&!q.pic.includes('='))assert.equal(q.pic.length-1,num(o[0]));if(q.type==='subtract')assert.equal(num(q.pic[0])-num(q.pic[2]),num(o[0]));if(q.type==='count')assert.equal(q.pic.length,num(o[0]));if(q.type==='series')assert.equal(num(q.pic[4])*2-num(q.pic[2]),num(o[0]));o.forEach(x=>/^[٠-٩]+$/.test(x)&&assert(num(x)>=0))}
  assert(Object.values(types).every(s=>s.size>=5),JSON.stringify(Object.entries(types).map(([a,s])=>[a,s.size])))});
t('quiz questions: watched lists first, no recent question again',()=>{const Q=boot().w.Quiz;for(let i=0;i<300;i++){assert.equal(Q.pick('6-7',[6],[]).type,'islam');assert.equal(Q.pick('8-9',[5],[]).type,'arabic')}const used=[];for(let i=0;i<30;i++){const q=Q.pick('6-7',[1,2,3,4,5,6],used);assert(!used.includes(q.id));used.push(q.id)}});
t('question bank: no question twice',()=>{const q=boot().w.QUIZ_BANK.map(b=>b[4]);assert.equal(new Set(q).size,q.length)});

// ---- parent page and daily limit ----
const parent=o=>{const a=boot(o);a.els.parents.onclick();a.pin([1,2,3,4]);a.pin([1,2,3,4]);return a};
t('parent PIN: chosen twice, then asked; wrong PIN stays out and waits after 5 tries',()=>{let a=boot();a.els.parents.onclick();a.pin([1,2,3,4]);a.pin([1,2,3,5]);assert(a.els.parent.textContent.includes('مختلفان'));a.pin([1,2,3,4]);a.pin([1,2,3,4]);assert(a.els.parent.textContent.includes('صفحة الوالدين'));a=reboot(a);a.els.parents.onclick();for(let i=0;i<5;i++){a.pin([9,9,9,9]);assert(!a.els.parent.textContent.includes('صفحة الوالدين'))}a.pin([1,2,3,4]);assert(!a.els.parent.textContent.includes('صفحة الوالدين'));a.pass(31000);a.pin([1,2,3,4]);assert(a.els.parent.textContent.includes('صفحة الوالدين'));a.back();assert.equal(a.screen(),'home');assert.equal(a.els.parent.textContent,'')});
t('parent: a hidden list and a hidden video never play',()=>{const a=parent();a.btn('parent','اللغة العربية').onclick();a.btn('parent',ALL[0].name+' (').onclick();a.btn('parent','ظاهر').onclick();a.back();assert(a.cards[4].hidden);const b=reboot(a);b.els.start.onclick();const got=new Set();let i=0;while(b.S.cycle===1&&i++<300){if(!b.els.rest.hidden)b.pass(60000);else{got.add(b.last());b.one()}}assert.equal(got.size,E.flat().length-N[4]-1);assert(!got.has(id(0,0)));assert(![...got].some(x=>catOf(x)===4))});
t('parent: everything hidden shows a note, not an error',()=>{const a=boot();a.S.parent.hiddenCategories.push('c1','c2','c3','c4','c5','c6');a.Store.save();const b=reboot(a);assert(!b.els.note.hidden);b.els.start.onclick();assert.equal(b.screen(),'home');assert.equal(b.loaded.length,0)});
t('daily limit: the video ends first, then stops until the next day',()=>{let a=boot();a.S.parent.pin='1234';a.S.parent.dailyLimit=30;a.S.days[a.Store.day()]=1795;a.els.start.onclick();const c=a.loaded.length;a.see(30);assert.equal(a.screen(),'watching');a.state(0);assert.equal(a.screen(),'limit');a.pass(3600e3);assert.equal(a.loaded.length,c);a.back();a.els.start.onclick();assert.equal(a.screen(),'limit');assert.equal(a.loaded.length,c);a=reboot(a,{date:a.date+24*3600e3});a.els.start.onclick();assert.equal(a.screen(),'watching')});
t('daily limit: comes before a quiz or a break that is due',()=>{for(const due of['quiz','break']){const a=boot();a.S.parent.dailyLimit=30;a.S.days[a.Store.day()]=1000;a.els.start.onclick();if(due==='quiz')a.S.quiz.sinceLast=1800;else for(let i=0;i<5;i++)a.one();a.S.days[a.Store.day()]=1900;a.one();assert.equal(a.screen(),'limit',due);a.pass(200000);assert.equal(a.screen(),'limit')}});
t('daily limit: the PIN adds 15 minutes',()=>{const a=boot();a.S.parent.pin='1234';a.S.parent.dailyLimit=30;a.S.days[a.Store.day()]=2000;a.els.start.onclick();a.els.more.onclick();a.pin([1,1,1,1]);assert.equal(a.Store.limitLeft()<=0,true);a.pin([1,2,3,4]);assert.equal(a.screen(),'home');assert.equal(Math.round(a.Store.limitLeft()),900);a.els.start.onclick();assert.equal(a.screen(),'watching')});
t('parent: only ages with videos can be chosen',()=>{const a=parent(),x=a.els.parent.querySelectorAll().map(b=>b.textContent);assert(x.includes('٦–٧')&&x.includes('٨–٩'));assert(!x.includes('٢–٣')&&!x.includes('٤–٥'))});
t('parent: reset needs two taps, and keeps the settings',()=>{const a=parent();a.Store.markSeen(id(0,0));a.S.days[a.Store.day()]=500;a.S.parent.dailyLimit=60;const b=a.btn('parent','مسح سجل');b.onclick();assert(a.Store.isSeen(id(0,0)));b.onclick();assert(!a.Store.isSeen(id(0,0)));assert.equal(a.Store.today(),0);assert.equal(a.S.parent.dailyLimit,60);assert.equal(a.S.parent.pin,'1234')});
t('parent: watching time and quiz results are shown',()=>{const a=toQuiz();a.answer(true);a.pass(2300);a.back();a.els.parents.onclick();a.pin([1,2,3,4]);a.pin([1,2,3,4]);const x=a.els.parent.textContent;assert(/اليوم[٣-٥][٠-٩] دقيقة/.test(x),x.slice(0,200));assert(x.includes('ظهر ١ سؤال'))});

// ---- player layer ----
t('player: buttons, keys and full screen of YouTube are off',()=>{const v=boot().w.vars;assert.equal(v.controls,0);assert.equal(v.disablekb,1);assert.equal(v.fs,0);assert.equal(v.rel,0)});
t('player: off the screen in the break, the quiz, the limit and the end',()=>{const a=list0();listEnd(a);assert(a.els.frame.cls.has('off'));a.pass(60000);assert(!a.els.frame.cls.has('off'));assert(toQuiz().els.frame.cls.has('off'))});
t('player: our own file plays in the same way',()=>{const lists=JSON.parse(JSON.stringify(ALL));const v=lists[0].videos.find(v=>ok(v,AGE));v.src='file';v.file='https://example.com/a.mp4';const a=boot({lists});a.cards[0].onclick();assert.equal(a.loaded.length,0);const f=a.els.frame.kids.find(k=>k.tagName==='VIDEO');assert.equal(f.src,v.file);f.currentTime=0;f.duration=v.d;f.onplaying();for(let i=1;i<=v.d;i++){f.currentTime=i;a.pass(1000)}f.ended=true;f.onended();assert(a.Store.isSeen(v.id));assert.equal(a.last(),id(0,1));assert(f.hidden)});
t('no link to another site on the page',()=>{assert(!/<a\s/i.test(html));for(const[f,s]of FILES)assert(!/window\.open|\.href\s*=|createElement\('a'\)/.test(s),f);assert(!/YouTube|يوتيوب/.test(html.replace(/https?:[^"']+/g,'')))});

// ---- TV ----
t('TV: remote only, from the home page to the third list',()=>{const a=boot({tv:true});assert.equal(a.focus(),a.els.start);a.key(D);assert.equal(a.focus(),a.cards[0]);a.key(L_);a.key(L_);assert.equal(a.focus(),a.cards[2]);a.key(L_);assert.equal(a.focus(),a.cards[2]);a.key(OK);assert.equal(a.last(),id(2,0));assert(a.calls.includes('fullPage'));assert(isBig(a));a.back();assert(!isBig(a));assert.equal(a.screen(),'watching');assert.equal(a.focus(),a.els.toggle)});
t('TV: every button on every screen can be reached with arrows',()=>{let a=boot({tv:true});assert.equal(a.reach(),2+1+6+2);a.cards[1].onclick();a.key(L_);a.reach();a=toQuiz({tv:true});assert(a.options().includes(a.focus()));a.reach();a=parent({tv:true});a.btn('parent',ALL[0].name+' (').onclick();a.reach();a=boot({tv:true});a.els.parents.onclick();assert.equal(a.reach(),12);a=boot({tv:true});a.S.parent.dailyLimit=30;a.S.days[a.Store.day()]=1e4;a.els.start.onclick();assert.equal(a.screen(),'limit');assert.equal(a.reach(),2)});
t('TV: quiz with the remote only',()=>{const a=toQuiz({tv:true}),c=a.loaded.length;let i=0;while(a.els.quiz.textContent.indexOf('أحسنتِ')<0&&i++<6){a.key(OK);a.key(i<4?L_:R_)}assert(i<=5);a.pass(2300);assert.equal(a.loaded.length,c+1);assert(isBig(a))});
t('TV: digits on the remote type the PIN',()=>{const a=boot({tv:true});a.els.parents.onclick();for(let r=0;r<2;r++)[49,50,51,52].forEach(k=>a.key(k));assert(a.els.parent.textContent.includes('صفحة الوالدين'));a.back();a.key(49)});
t('TV: big video: OK pauses, an arrow leaves it, Back leaves it, and neither goes home',()=>{const a=boot({tv:true});a.els.start.onclick();a.state(1);a.els.full.onclick();const big=()=>a.document.body.cls.has('big');assert(big());a.key(OK);a.pass(600);assert(!a.els.paused.hidden);a.key(OK);assert(a.els.paused.hidden);a.key(D);assert(!big());assert.equal(a.screen(),'watching');assert.equal(a.hist.length,1);a.els.full.onclick();a.back();assert(!big());assert.equal(a.screen(),'watching');a.back();assert.equal(a.screen(),'home')});
t('TV: OK during the break does nothing; the next list still starts with focus back',()=>{const a=list0({tv:true});listEnd(a);const c=a.loaded.length;a.key(OK);assert(!a.els.rest.hidden);assert.equal(a.loaded.length,c);a.pass(60000);assert.equal(a.last(),id(1,0));assert(isBig(a));a.key(D);assert.equal(a.focus(),a.els.toggle)});
t('TV: big video stays big through the break and a quiz, and ends on the last screen',()=>{const a=list0({tv:true});const big=()=>a.document.body.cls.has('big');a.els.full.onclick();listEnd(a);a.pass(60000);assert(big());a.S.quiz.sinceLast=1800;a.one();assert.equal(a.screen(),'quiz');a.key(L_);assert(big());assert(a.options().includes(a.focus()));a.answer(true);a.pass(2300);assert(big());for(let i=0;i<99&&a.els.done.hidden;i++){if(!a.els.rest.hidden)a.pass(60000);else a.one()}assert(!a.els.done.hidden);assert(!big());assert.equal(a.focus(),a.els.again);a.key(OK);assert.equal(a.screen(),'home')});
t('TV: smart, a list, continue and a chosen video all open on the whole screen',()=>{let a=boot({tv:true});a.els.start.onclick();assert(isBig(a));a.see(20);a.back();assert.equal(a.screen(),'watching');a.els.queue.kids[3].kids[0].onclick();assert(isBig(a));a.see(20);a.back();a.back();assert.equal(a.screen(),'home');assert(!isBig(a));assert.equal(a.hist.length,0);a.els.resume.onclick();assert(isBig(a));a.back();a.back();a.cards[2].onclick();assert(isBig(a));assert.equal(a.hist.length,2)});
t('TV: the small view stays small when the next video starts by itself',()=>{const a=list0({tv:true});a.back();a.one();assert(!isBig(a))});
t('TV: Back in a quiz and at the daily limit goes home with one press',()=>{let a=toQuiz({tv:true});a.back();assert.equal(a.screen(),'home');assert.equal(a.hist.length,0);a=boot({tv:true});a.els.start.onclick();a.S.parent.dailyLimit=30;a.S.days[a.Store.day()]=1e4;a.one();assert.equal(a.screen(),'limit');a.els.limithome.onclick();assert.equal(a.screen(),'home');assert.equal(a.hist.length,0)});
t('TV: a video problem leaves the whole screen, so the message can be read',()=>{const a=list0({tv:true});for(let i=0;i<3;i++){a.err();a.pass(3000)}assert(!isBig(a));assert(!a.els.msg.hidden)});
t('phone and computer: videos do not open on the whole screen',()=>{const a=boot();a.els.start.onclick();assert(!isBig(a));assert.equal(a.hist.length,1)});
t('TV: play, pause, next and previous keys',()=>{const a=list0({tv:true});a.state(1);a.key(19);a.pass(600);assert(!a.els.paused.hidden);a.key(19);assert(!a.els.paused.hidden);a.key(415);assert(a.els.paused.hidden);a.key(417);assert.equal(a.last(),id(0,1));a.key(412);assert.equal(a.last(),id(0,0))});
t('TV: focus stays on the same list item when the next video starts',()=>{const a=list0({tv:true});a.els.queue.kids[4].kids[0].focus();a.one();assert.equal(a.focus(),a.els.queue.kids[4].kids[0])});
t('TV: focus is taken back from the video frame',()=>{const a=list0({tv:true});a.key(D);const f={tagName:'IFRAME',blur(){a.document.activeElement=null}};a.document.activeElement=f;a.pass(1000);assert.equal(a.focus(),a.els.toggle)});
t('not a TV: no key handling and no forced full screen',()=>{const a=list0();assert(!a.calls.includes('fullPage'));assert.equal(a.focus(),null);a.key(39)});
const dev=fs.readFileSync('device.js','utf8');
function detect(ua,{search='',touch=0,none=false,store={}}={}){const w={navigator:{userAgent:ua,maxTouchPoints:touch},location:{search},document:{documentElement:{}},matchMedia:()=>({matches:none}),localStorage:{getItem:k=>k in store?store[k]:null,setItem(k,v){store[k]=v}}};w.window=w;vm.runInNewContext(dev,w);return w.IS_TV}
const M='Mozilla/5.0 (',W=') AppleWebKit/537.36 (KHTML, like Gecko) ';
t('TV browsers are detected',()=>[
  M+'Web0S; Linux/SmartTV'+W+'Chrome/108.0.5359.211 Safari/537.36 WebAppManager',
  M+'SMART-TV; LINUX; Tizen 6.0'+W+'SamsungBrowser/2.2 Chrome/76.0.3809.146 TV Safari/537.36',
  M+'Linux; Android 11; BRAVIA 4K UR2'+W+'Chrome/108.0.0.0 Safari/537.36',M+'Linux; Android 12; Chromecast'+W+'Chrome/108.0.0.0 Safari/537.36',
  M+'Linux; Android 12; Smart TV Pro'+W+'Chrome/120.0.0.0 Safari/537.36',M+'Linux; Android 9; AFTMM'+W+'Chrome/108.0.0.0 Safari/537.36',
  M+'Linux; Android 9; MiTV-MSSP1'+W+'Chrome/108.0.0.0 Safari/537.36',M+'Linux; U; VIDAA 6.0'+W+'Chrome/88.0 Safari/537.36'].forEach(u=>assert(detect(u),u)));
t('phones, tablets and computers are not',()=>[
  [M+'Linux; Android 14; SM-S921B'+W+'SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36',5],[M+'Linux; Android 13; SM-X710'+W+'Chrome/121.0.0.0 Safari/537.36',5],
  [M+'iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',5],[M+'Macintosh; Intel Mac OS X 10_15_7'+W+'Chrome/131.0.0.0 Safari/537.36',0],
  [M+'Windows NT 10.0; Win64; x64'+W+'Chrome/131.0.0.0 Safari/537.36',0]].forEach(([u,touch])=>assert(!detect(u,{touch}),u)));
t('hidden TV: no touch and no pointer counts as a TV; ?tv= wins and is remembered',()=>{const mac=M+'X11; Linux x86_64'+W+'Chrome/120.0 Safari/537.36';assert(detect(mac,{none:true}));const store={};assert(detect(mac,{search:'?tv=1',store}));assert(detect(mac,{store}));assert(!detect(M+'Web0S; Linux/SmartTV)',{search:'?tv=0'}))});
console.log(n,'tests passed, videos per list',N.join());
