const fs=require('fs'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync('app.js','utf8'),html=fs.readFileSync('index.html','utf8');
const LISTS=JSON.parse(html.match(/window\.LISTS = (.*);<\/script>/)[1]);
const N=LISTS.map(l=>l.videos.length);
function boot({store={},readyLate=false}={}){
  let now=1e12,seq=0,timers=new Map(),loaded=[],calls=[],hist=[],L={};
  const el=()=>({hidden:false,textContent:'',disabled:false,style:{setProperty(){}},attrs:{},kids:[],appendChild(c){this.kids.push(c)},setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]}});
  const els={};for(const m of html.matchAll(/id="([\w-]+)"/g))els[m[1]]=el();
  els.stage.requestFullscreen=()=>Promise.resolve();
  const cards=LISTS.map((_,i)=>{const c=el();c.attrs['data-list']=String(i);return c});
  let w;const document={getElementById(i){assert(els[i],'missing #'+i);return els[i]},createElement:el,querySelectorAll:()=>cards,body:{className:'home'},head:{appendChild(){}},fullscreenElement:null,visibilityState:'visible',exitFullscreen(){this.fullscreenElement=null;calls.push('exitFs');return Promise.resolve()},addEventListener(){}};
  const add=(f,d,r)=>{timers.set(++seq,{f,at:now+d,r:r?d:0});return seq};
  w={LISTS,document,navigator:{},location:{origin:'x'},Date:{now:()=>now},scrollTo(){},addEventListener(e,f){L[e]=f},
    history:{pushState(){hist.push(1)},back(){hist.pop();L.popstate()}},
    localStorage:{getItem:k=>k in store?store[k]:null,setItem(k,v){store[k]=v},removeItem(k){delete store[k]}},
    setTimeout:(f,d)=>add(f,d),setInterval:(f,d)=>add(f,d,1),clearTimeout:i=>timers.delete(i),clearInterval:i=>timers.delete(i)};
  let ev,st=5;w.YT={PlayerState:{ENDED:0,PLAYING:1,PAUSED:2},Player:function(_,o){ev=o.events;Object.assign(this,{loadVideoById(i){loaded.push(i)},stopVideo(){calls.push('stop')},getPlayerState:()=>st,pauseVideo(){st=2},playVideo(){st=1}})}};
  w.window=w;vm.runInNewContext(src,w);
  const api={els,cards,loaded,calls,store,hist,document,get now(){return now},state(d){st=d;ev.onStateChange({data:d})},err(){ev.onError({data:150})},ready(){ev.onReady()},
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
console.log(n,'tests passed, list sizes',N.join());
