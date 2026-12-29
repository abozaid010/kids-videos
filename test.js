const fs=require('fs'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync('app.js','utf8'),html=fs.readFileSync('index.html','utf8');
const LISTS=JSON.parse(html.match(/window\.LISTS = (.*);<\/script>/)[1]);
const N=LISTS.map(l=>l.videos.length);
function boot({store={},readyLate=false,tv=false}={}){
  let now=1e12,seq=0,timers=new Map(),loaded=[],calls=[],hist=[],L={};
  let document;const el=()=>({tagName:'X',firstChild:null,rect:[0,0,10,10],offsetParent:{},focus(){document.activeElement=this},blur(){if(document.activeElement===this)document.activeElement=null},getBoundingClientRect(){const[l,t,w,h]=this.rect;return{left:l,top:t,width:w,height:h}},scrollIntoView(){},get children(){return this.kids},contains(b){return this.kids.some(k=>k.kids.includes(b))},hidden:false,textContent:'',disabled:false,style:{setProperty(){}},attrs:{},kids:[],appendChild(c){this.firstChild=this.firstChild||c;this.kids.push(c)},setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]}});
  const els={};for(const m of html.matchAll(/id="([\w-]+)"/g))els[m[1]]=el();
  els.stage.requestFullscreen=()=>Promise.resolve();
  const cards=LISTS.map((_,i)=>{const c=el();c.attrs['data-list']=String(i);return c});
  els.resume.hidden=true;['rest','done','msg'].forEach(i=>els[i].hidden=true);
  // drawQueue empties the list through textContent
  Object.defineProperty(els.queue,'textContent',{set(){if(this.kids.some(k=>k.kids.includes(document.activeElement)))document.activeElement=null;this.kids=[]}});
  cards.forEach((c,i)=>c.rect=[800-(i%3)*350,200+(i>2?200:0),300,150]);els.start.rect=[900,100,200,60];els.switch.rect=[900,700,200,40];
  ['back','prev','toggle','next','full'].forEach((k,i)=>els[k].rect=[900-i*200,800,180,60]);
  els.home.querySelectorAll=()=>[els.start,els.resume,...cards,els.switch].filter(b=>!b.hidden);
  els.watch.querySelectorAll=()=>[...['back','prev','toggle','next','full'].map(k=>els[k]),...(els.done.hidden?[]:[els.again]),...els.queue.kids.map((k,i)=>{k.kids[0].rect=[800-(i%3)*350,900+Math.floor(i/3)*100,300,80];return k.kids[0]})];
  let w;const cls=new Set(['home']);document={activeElement:null,documentElement:Object.assign(el(),{requestFullscreen(){calls.push('fullPage');document.fullscreenElement=this;return Promise.resolve()}}),getElementById(i){assert(els[i],'missing #'+i);return els[i]},createElement:el,querySelectorAll:()=>cards,body:{get className(){return[...cls].join(' ')},classList:{add:c=>cls.add(c),remove:c=>cls.delete(c)}},head:{appendChild(){}},fullscreenElement:null,visibilityState:'visible',exitFullscreen(){this.fullscreenElement=null;calls.push('exitFs');return Promise.resolve()},addEventListener(e,f){L['doc-'+e]=f}};
  const add=(f,d,r)=>{timers.set(++seq,{f,at:now+d,r:r?d:0});return seq};
  w={LISTS,IS_TV:tv,focus(){},document,navigator:{},location:{origin:'x'},Date:{now:()=>now},scrollTo(){},addEventListener(e,f){L[e]=f},
    history:{pushState(){hist.push(1)},back(){hist.pop();L.popstate()}},
    localStorage:{getItem:k=>k in store?store[k]:null,setItem(k,v){store[k]=v},removeItem(k){delete store[k]}},
    setTimeout:(f,d)=>add(f,d),setInterval:(f,d)=>add(f,d,1),clearTimeout:i=>timers.delete(i),clearInterval:i=>timers.delete(i)};
  let ev,st=5;w.YT={PlayerState:{ENDED:0,PLAYING:1,PAUSED:2},Player:function(_,o){ev=o.events;Object.assign(this,{loadVideoById(i){loaded.push(i)},stopVideo(){calls.push('stop')},getPlayerState:()=>st,pauseVideo(){st=2},playVideo(){st=1}})}};
  w.window=w;vm.runInNewContext(src,w);
  const key=(k,x={})=>{let p=false;L['doc-keydown']({keyCode:k,preventDefault(){p=true},...x});if(k===13&&!p&&document.activeElement&&!document.activeElement.disabled)document.activeElement.onclick()};
  const api={key,back(){hist.pop();L.popstate()},focus:()=>document.activeElement,els,cards,loaded,calls,store,hist,document,get now(){return now},state(d){st=d;ev.onStateChange({data:d})},err(){ev.onError({data:150})},ready(){ev.onReady()},
    pass(ms){const end=now+ms;for(;;){let b=null,k;for(const[i,t]of timers)if(t.at<=end&&(!b||t.at<b.at)){b=t;k=i}if(!b)break;now=b.at;b.r?b.at+=b.r:timers.delete(k);b.f()}now=end},
    jump(ms){now+=ms;for(const t of[...timers.values()])if(t.at<=now){t.at=now+250;t.f()}},
    last(){return loaded[loaded.length-1]}, one(){this.state(1);this.state(0)}};
  w.onYouTubeIframeAPIReady();if(!readyLate)api.ready();return api}
const id=(l,v)=>LISTS[l].videos[v].id;let n=0;const t=(name,f)=>{f();n++;console.log('PASS',name)};
t('full run: 55 videos in order, 5 breaks of 60 s, then the end screen',()=>{const a=boot();a.els.start.onclick();
  LISTS.forEach((l,li)=>{l.videos.forEach((v,vi)=>{assert.equal(a.last(),v.id);assert(a.els.rest.hidden);a.one()});
    if(li<5){assert(!a.els.rest.hidden);assert(a.els.upnext.textContent.includes(LISTS[li+1].name));const c=a.loaded.length;a.pass(59000);assert.equal(a.loaded.length,c,'started before 60 s');a.pass(1000);assert.equal(a.loaded.length,c+1,'not started at 60 s')}});
  assert.equal(a.loaded.length,55);assert(!a.els.done.hidden);a.pass(1e7);assert.equal(a.loaded.length,55)});
t('each list button starts its own list',()=>LISTS.forEach((l,i)=>{const a=boot();a.cards[i].onclick();assert.equal(a.last(),id(i,0))}));
t('late end event does not skip a video',()=>{const a=boot();a.els.start.onclick();a.one();a.state(0);assert.equal(a.last(),id(0,1))});
t('tap before the player is ready still plays',()=>{const a=boot({readyLate:true});a.cards[2].onclick();assert.equal(a.loaded.length,0);a.ready();assert.equal(a.last(),id(2,0));assert.equal(a.hist.length,1)});
t('unavailable video is skipped; 3 in a row stops with a message',()=>{const a=boot();a.els.start.onclick();a.err();a.pass(3000);assert.equal(a.last(),id(0,1));a.err();a.pass(3000);a.err();const c=a.loaded.length;a.pass(60000);assert.equal(a.loaded.length,c);assert(!a.els.msg.hidden)});
t('unavailable last video still leads to the break',()=>{const a=boot();a.els.start.onclick();a.els.queue.kids[N[0]-1].kids[0].onclick();a.err();a.pass(3000);assert(!a.els.rest.hidden)});
t('home during the break cancels the next list',()=>{const a=boot();a.els.start.onclick();for(let i=0;i<N[0];i++)a.one();a.els.back.onclick();const c=a.loaded.length;a.pass(120000);assert.equal(a.loaded.length,c);assert.equal(a.document.body.className,'home')});
t('slowed tab ends the break on time',()=>{const a=boot();a.els.start.onclick();for(let i=0;i<N[0];i++)a.one();a.jump(61000);assert.equal(a.last(),id(1,0))});
t('break leaves YouTube full screen but keeps ours',()=>{let a=boot();a.els.start.onclick();a.document.fullscreenElement={};for(let i=0;i<N[0];i++)a.one();assert(a.calls.includes('exitFs'));a=boot();a.els.start.onclick();a.document.fullscreenElement=a.els.stage;for(let i=0;i<N[0];i++)a.one();assert(!a.calls.includes('exitFs'))});
t('resume button continues at the saved video',()=>{const a=boot({store:{'watch-position':id(3,4)}});assert(!a.els.resume.hidden);a.els.resume.onclick();assert.equal(a.last(),id(3,4))});
t('pause button toggles',()=>{const a=boot();a.els.start.onclick();a.state(1);a.els.toggle.onclick();a.state(2);assert(a.els.toggle.textContent.includes('تشغيل'))});
// ---- TV ----
const [L_,U,R_,D,OK]=[37,38,39,40,13],listEnd=a=>{for(let i=0;i<N[0];i++)a.one()};
t('TV: remote only, from the home page to the third list',()=>{const a=boot({tv:true});assert.equal(a.focus(),a.els.start);a.key(D);assert.equal(a.focus(),a.cards[0]);a.key(L_);a.key(L_);assert.equal(a.focus(),a.cards[2]);a.key(L_);assert.equal(a.focus(),a.cards[2]);a.key(OK);assert.equal(a.last(),id(2,0));assert(a.calls.includes('fullPage'));assert.equal(a.focus(),a.els.toggle)});
t('TV: every home button can be reached with arrows',()=>{const a=boot({tv:true}),seen=new Set([a.focus()]),q=[a.focus()];while(q.length){const b=q.pop();for(const k of[L_,U,R_,D]){b.focus();a.key(k);if(!seen.has(a.focus())){seen.add(a.focus());q.push(a.focus())}}}assert.equal(seen.size,8)});
t('TV: every watch-page button can be reached with arrows',()=>{const a=boot({tv:true});a.cards[1].onclick();a.key(L_);const seen=new Set([a.focus()]),q=[a.focus()];while(q.length){const b=q.pop();for(const k of[L_,U,R_,D]){b.focus();a.key(k);if(!seen.has(a.focus())){seen.add(a.focus());q.push(a.focus())}}}assert.equal(seen.size,5+N[1])});
t('TV: big video: OK pauses, an arrow leaves it, Back leaves it, and neither goes home',()=>{const a=boot({tv:true});a.els.start.onclick();a.state(1);a.els.full.onclick();assert(a.document.body.className.includes('big'));a.key(OK);assert(a.els.toggle.textContent);a.key(D);assert(!a.document.body.className.includes('big'));assert(a.document.body.className.includes('watching'));assert.equal(a.hist.length,1);a.els.full.onclick();a.back();assert(!a.document.body.className.includes('big'));assert(a.document.body.className.includes('watching'));a.back();assert(a.document.body.className.includes('home'))});
t('TV: OK during the break does nothing; the next list still starts with focus back',()=>{const a=boot({tv:true});a.els.start.onclick();listEnd(a);const c=a.loaded.length;a.key(OK);assert(!a.els.rest.hidden);assert.equal(a.loaded.length,c);a.pass(60000);assert.equal(a.last(),id(1,0));assert.equal(a.focus(),a.els.toggle)});
t('TV: big video stays big through the break, and ends on the last screen',()=>{const a=boot({tv:true});a.els.start.onclick();a.els.full.onclick();listEnd(a);a.pass(60000);assert(a.document.body.className.includes('big'));LISTS.slice(1).forEach((l,i)=>{l.videos.forEach(()=>a.one());if(i<4)a.pass(60000)});assert(!a.els.done.hidden);assert(!a.document.body.className.includes('big'));assert.equal(a.focus(),a.els.again);a.key(OK);assert(a.document.body.className.includes('home'))});
t('TV: play, pause, next and previous keys',()=>{const a=boot({tv:true});a.els.start.onclick();a.state(1);a.key(417);assert.equal(a.last(),id(0,1));a.key(412);assert.equal(a.last(),id(0,0))});
t('TV: focus stays on the same list item when the next video starts',()=>{const a=boot({tv:true});a.els.start.onclick();a.els.queue.kids[4].kids[0].focus();a.one();assert.equal(a.focus(),a.els.queue.kids[4].kids[0])});
t('TV: focus is taken back from the YouTube frame',()=>{const a=boot({tv:true});a.els.start.onclick();const f={tagName:'IFRAME',blur(){a.document.activeElement=null}};a.document.activeElement=f;a.pass(1000);assert.equal(a.focus(),a.els.toggle)});
t('not a TV: no key handling and no forced full screen',()=>{const a=boot();a.els.start.onclick();assert(!a.calls.includes('fullPage'));assert.equal(a.focus(),null)});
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
console.log(n,'tests passed, list sizes',N.join());
