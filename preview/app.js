(function () {
  'use strict';
  var LISTS = window.LISTS, Store = window.Store, Picker = window.Picker, Quiz = window.Quiz, Parent = window.Parent, S = Store.data;
  var BREAK_SECONDS = 60, QUIZ_SECONDS = 30 * 60, SEEN_SHARE = 0.8;
  var AGES = ['2-3', '4-5', '6-7', '8-9'], SCREENS = ['home', 'watching', 'quiz', 'limit', 'parent'];
  var TIPS = ['قفي وتمدّدي قليلًا 🙆‍♀️', 'اشربي كوب ماء 💧', 'انظري بعيدًا وأريحي عينيك 👀', 'ما أجمل شيء تعلّمتِه الآن؟ 💬', 'رتّبي شيئًا واحدًا حولك 🎒'];
  var $ = function (id) { return document.getElementById(id); };
  var ar = function (n) { return String(n).replace(/\d/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[d]; }); };
  if (Store.preview) {  // test page only: ?quiz=20 asks for a quiz after 20 seconds of playing
    var fast = /[?&]quiz=(\d+)/.exec(location.search); if (fast) QUIZ_SECONDS = Number(fast[1]);
  }

  // mode: home, play, break, quiz, limit, parent, done
  var player = null, mode = 'home', li = 0, vi = 0;
  var ctx = 'smart';       // 'smart' mixes the categories, 'list' plays one list after another
  var replay = false;      // a list that was fully seen is being watched again
  var round = 0;           // videos finished since the last break or quiz
  var trail = [];          // videos played on this visit, for the "previous" button
  var broken = {};         // videos that do not work today
  var watch = null;        // what was really played of the current video
  var recent = [];         // categories watched since the last quiz
  var tips = 0, errors = 0, paused = false, played = false, playing = false, pending = null;
  var TV = !!window.IS_TV, big = false, skipPop = false, root = document.documentElement;
  var timer = null, waitTimer = null, skipTimer = null, pauseTimer = null, breakEnd = 0, wake = null;

  function show(id, on) { $(id).hidden = !on; }
  function message(text) { $('msg').textContent = text || ''; show('msg', !!text); }
  function note(text) { $('note').textContent = text || ''; show('note', !!text); }
  function stopTimers() { clearInterval(timer); clearTimeout(waitTimer); clearTimeout(skipTimer); clearTimeout(pauseTimer); timer = null; }
  function setScreen(name) {
    SCREENS.forEach(function (s) { document.body.classList[s === name ? 'add' : 'remove'](s); });
  }
  // The player leaves the screen while it is not playing, so nothing is ever placed over it.
  function showPlayer(on) { $('frame').classList[on ? 'remove' : 'add']('off'); }
  function groups() { return Picker.groups(LISTS, S.age, S.parent); }

  // Keep the screen on, or a tablet sleeps during the break and the next video never starts.
  function keepAwake(on) {
    if (!on) { if (wake) { wake.release().catch(function () {}); wake = null; } return; }
    if (wake || !navigator.wakeLock) return;
    navigator.wakeLock.request('screen').then(function (w) {
      if (mode === 'home') { w.release(); return; }
      wake = w; w.addEventListener('release', function () { wake = null; });
    }).catch(function () {});
  }

  function find(id) {
    for (var l = 0; id && l < LISTS.length; l++)
      for (var v = 0; v < LISTS[l].videos.length; v++)
        if (LISTS[l].videos[v].id === id) return { l: l, v: v };
    return null;
  }
  function saved() {  // the video to continue, if this child may still watch it
    var p = S.last && find(S.last.id);
    return p && !Store.isSeen(S.last.id) && groups()[p.l].indexOf(p.v) >= 0 ? p : null;
  }

  // ---- what was really played ----
  function startWatch(video, at) {
    var p = S.progress[video.id], cover = [], n = 0, from = Math.floor(at || 0);
    if (at && p) for (var s = Math.max(0, from - p[1]); s < from; s++) { cover[s] = 1; n++; }
    watch = { video: video, cover: cover, count: n, seconds: 0, start: Date.now(), t: null, wall: 0, jumped: false, done: false };
  }
  function track() {
    if (!watch) return;
    var now = Date.now(), t = player.time();
    if (playing && watch.t !== null) {
      var wall = (now - watch.wall) / 1000, dt = t - watch.t;
      if (dt > wall * 2.1 + 1) watch.jumped = true;
      else if (dt > 0) {
        for (var s = Math.floor(watch.t); s < t; s++) if (!watch.cover[s]) { watch.cover[s] = 1; watch.count++; }
        watch.seconds += dt; Store.addTime(dt);
        S.progress[watch.video.id] = [Math.floor(t), watch.count];
        if (!watch.shown && Store.isShown(watch.video.id)) {  // from now on autoplay goes on to other videos
          watch.shown = true; if (ctx === 'smart') S.turn = li;
          Store.save();
        }
      }
      if (!watch.done && watch.count >= SEEN_SHARE * (player.duration() || watch.video.d)) { watch.done = true; Store.markSeen(watch.video.id); }
    }
    watch.t = t; watch.wall = now;
  }
  function closeWatch(ended) {
    if (!watch) return;
    if (!ended) track();
    var id = watch.video.id;
    if (ended && !watch.jumped && !watch.done) { watch.done = true; Store.markSeen(id); }
    if (ended && Store.isSeen(id)) delete S.progress[id];
    if (watch.seconds >= 5 || ended) Store.log(id, watch.start, watch.seconds, watch.done);
    watch = null; playing = false; Store.save();
  }

  function drawQueue() {
    var q = $('queue'), at = queueFocus(), group = groups()[li]; q.textContent = '';
    group.forEach(function (i, n) {
      var v = LISTS[li].videos[i], item = document.createElement('li'), b = document.createElement('button');
      var img = document.createElement('img'), s = document.createElement('span');
      img.src = v.pic || 'https://i.ytimg.com/vi/' + v.id + '/mqdefault.jpg'; img.alt = ''; img.loading = 'lazy';
      s.textContent = ar(n + 1) + '. ' + v.t;
      b.appendChild(img); b.appendChild(s);
      if (Store.isSeen(v.id)) {
        var c = document.createElement('b'); c.className = 'seen'; c.textContent = '✓'; c.title = 'شاهدتِه'; b.appendChild(c);
      }
      if (i === vi && mode === 'play') b.setAttribute('aria-current', 'true');
      b.onclick = function () { b.blur(); choose(li, i); };
      item.appendChild(b); q.appendChild(item);
      if (n === at) b.focus();
    });
  }

  function openScreen(name) {
    if (mode === 'home') { history.pushState({ screen: 1 }, ''); window.scrollTo(0, 0); }
    note(''); setScreen(name);
    if (name !== 'limit') keepAwake(true);
  }

  function play(l, v, at, back) {
    if (mode === 'play') closeWatch(false);
    if (Store.limitLeft() <= 0) { S.last = { id: LISTS[l].videos[v].id, ctx: ctx }; Store.save(); return showLimit(); }
    stopTimers(); openScreen('watching');
    if (!back && mode === 'play') trail.push([li, vi]);
    mode = 'play'; li = l; vi = v; played = playing = paused = false; pending = null;
    var video = LISTS[li].videos[vi], group = groups()[li];
    if (recent[recent.length - 1] !== li + 1) recent = recent.filter(function (c) { return c !== li + 1; }).concat(li + 1);
    S.last = { id: video.id, ctx: ctx };
    startWatch(video, at);
    show('rest', false); show('done', false); show('paused', false); message(''); showPlayer(true);
    $('watch').style.setProperty('--c', LISTS[li].color);
    $('title').textContent = video.t; $('skill').textContent = 'نتعلّم: ' + video.s;
    $('listname').textContent = LISTS[li].icon + ' ' + LISTS[li].name + ' (' + ar(group.indexOf(vi) + 1) + ' من ' + ar(group.length) + ')';
    $('prev').disabled = !before();
    $('next').disabled = $('toggle').disabled = false; $('toggle').textContent = '⏸ إيقاف';
    drawQueue(); Store.save(); keepFocus();
    if (!player.load(video, at)) {  // the player starts it when it is ready
      message('لحظة… الفيديو يُحمَّل');
      waitTimer = setTimeout(function () { leaveBig(); message('هذا المتصفح لا يشغّل الفيديو. حدّثي المتصفح أو جرّبي جهازًا آخر.'); }, 25000);
      return;
    }
    waitTimer = setTimeout(function () { if (!played) message('إذا لم يبدأ الفيديو، اضغطي عليه للتشغيل'); }, 8000);
  }

  function choose(l, v) { replay = false; hideBrowserBars(); play(l, v); openBig(); }  // chosen by hand: plays even when already seen
  function startSmart() {
    ctx = 'smart'; round = 0; trail = []; replay = false;
    var n = choice();
    if (n) { play(n.l, n.v); openBig(); } else note('لا توجد فيديوهات لهذا العمر الآن. اختاري عمرًا آخر.');
  }
  function startList(l) {
    var g = groups()[l], v = Picker.inList(LISTS[l], g, -1, S, broken);
    ctx = 'list'; round = 0; trail = []; replay = v < 0;
    if (replay) v = Picker.inList(LISTS[l], g, -1, S, broken, true);
    if (v >= 0) { play(l, v); openBig(); } else note('لا توجد فيديوهات في هذه القائمة الآن.');
  }

  // The next video: {l, v, rest} or {done} or null when nothing can be played.
  function choice() {
    var g = groups(), n, ids, l, v;
    if (ctx === 'smart') {
      n = Picker.smart(LISTS, g, S, broken);
      if (!n) {
        ids = Picker.ids(LISTS, g, broken);
        if (!ids.length) return null;
        Store.newCycle(ids); n = Picker.smart(LISTS, g, S, broken); n.rest = n.fresh = true;
      } else n.rest = round >= Math.max(3, g.filter(function (x) { return x.length; }).length);
      return n;
    }
    v = Picker.inList(LISTS[li], g[li], vi, S, broken, replay);
    if (v >= 0) return { l: li, v: v };
    replay = false;
    for (l = li + 1; l < LISTS.length; l++) {
      v = Picker.inList(LISTS[l], g[l], -1, S, broken);
      if (v >= 0) return { l: l, v: v, rest: true };
    }
    return { done: true };
  }

  function advance(ended) {
    if (mode !== 'play') return;
    stopTimers();
    var id = LISTS[li].videos[vi].id;
    closeWatch(ended);
    if (ctx === 'smart') S.turn = li;
    if (!Store.isShown(id) && !broken[id]) Store.markSkipped(id);
    round++;
    var n = choice();
    if (!n) { player.stop(); showPlayer(false); leaveBig(); message('الفيديوهات لا تعمل الآن. تأكدي من الإنترنت ثم حاولي مرة أخرى.'); return; }
    if (n.done) return finish();
    S.last = { id: LISTS[n.l].videos[n.v].id, ctx: ctx }; Store.save();
    if (Store.limitLeft() <= 0) return showLimit();
    if (S.quiz.sinceLast >= QUIZ_SECONDS) return askQuiz(n);  // a quiz takes the place of the break
    if (n.rest) return rest(n);
    trail.push([li, vi]); play(n.l, n.v, 0, true);
  }

  function before() {
    if (trail.length) return trail[trail.length - 1];
    var g = groups()[li], i = g.indexOf(vi);
    return i > 0 ? [li, g[i - 1]] : null;
  }
  function previous() {
    if (mode === 'break') return play(li, vi);
    if (mode !== 'play') return;
    var b = before(); if (!b) return;
    trail.pop(); play(b[0], b[1], 0, true);
  }

  function leaveVideoFullscreen() {  // a full-screen video area would hide the other screens
    var f = document.fullscreenElement;
    if (f && f !== $('stage') && f !== root && document.exitFullscreen) document.exitFullscreen().catch(function () {});
  }
  function leaveStage() {
    var f = document.fullscreenElement;
    if (f && f !== root && document.exitFullscreen) document.exitFullscreen().catch(function () {});
  }

  function rest(n) {
    stopTimers(); mode = 'break'; message(''); round = 0; pending = n;
    player.stop(); showPlayer(false); leaveVideoFullscreen(); show('paused', false);
    var next = LISTS[n.l];
    $('watch').style.setProperty('--c', next.color);
    $('tip').textContent = n.fresh ? 'أحسنتِ! شاهدتِ كل الفيديوهات 🌟 نبدأ من جديد' : TIPS[tips++ % TIPS.length];
    $('upnext').textContent = 'بعد الراحة: ' + next.icon + ' ' + next.name;
    $('title').textContent = 'راحة دقيقة'; $('skill').textContent = '';
    if (document.activeElement) document.activeElement.blur();  // OK on the remote must not leave the break
    $('next').disabled = $('toggle').disabled = true; $('prev').disabled = false;
    drawQueue(); show('rest', true);
    breakEnd = Date.now() + BREAK_SECONDS * 1000;
    tick(); timer = setInterval(tick, 250);
  }
  function tick() {  // uses the clock, so a slowed-down tab still ends on time
    var left = Math.max(0, Math.ceil((breakEnd - Date.now()) / 1000));
    $('count').textContent = ar(left);
    $('ring').style.strokeDashoffset = 100 - left / BREAK_SECONDS * 100;
    if (left === 0 && mode === 'break') { trail.push([li, vi]); play(pending.l, pending.v); }
  }

  function askQuiz(n) {
    stopTimers(); mode = 'quiz'; round = 0; message('');
    player.stop(); showPlayer(false); leaveStage(); openScreen('quiz');
    var cats = recent.slice(); recent = [];
    Quiz.start({
      age: S.age, cats: cats, used: S.quiz.results.slice(-30).map(function (r) { return r.q; }),
      onDraw: function () { keepFocus(); },
      onDone: function (result) {
        Store.quizDone(result); Store.save();
        if (mode === 'quiz') { trail.push([li, vi]); play(n.l, n.v); }
      }
    });
    keepFocus();
  }

  function showLimit() {
    stopTimers(); openScreen('limit'); mode = 'limit';
    player.stop(); showPlayer(false); leaveStage(); keepAwake(false); keepFocus();
  }

  function finish() {
    stopTimers(); mode = 'done'; message('');
    player.stop(); showPlayer(false); leaveVideoFullscreen(); keepAwake(false);
    $('title').textContent = ''; $('skill').textContent = '';
    $('next').disabled = $('toggle').disabled = true;
    show('done', true); leaveBig(); keepFocus();
    S.last = null; Store.save();
  }

  function openParent(options) {
    openScreen('parent'); mode = 'parent';
    Parent.open({
      extra: options && options.extra, onDraw: keepFocus,
      onChange: function () { Store.save(); },
      onClose: function () { history.back(); }
    });
    keepFocus();
  }

  function goHome() {
    if (mode === 'play') closeWatch(false);
    stopTimers(); Quiz.stop(); Parent.close(); mode = 'home';
    player.stop(); setBig(false); showPlayer(true);
    if (!TV && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {});
    show('rest', false); show('done', false); show('paused', false); message(''); keepAwake(false);
    setScreen('home'); drawHome(); keepFocus();
  }

  function count(n) { return n === 1 ? 'فيديو واحد' : n === 2 ? 'فيديوهان' : ar(n) + (n < 11 ? ' فيديوهات' : ' فيديو'); }
  function drawHome() {
    var g = groups(), any = false, p = saved();
    each('.card', function (c) {
      var l = Number(c.getAttribute('data-list')), secs = 0;
      g[l].forEach(function (v) { secs += LISTS[l].videos[v].d; });
      c.hidden = !g[l].length; any = any || g[l].length > 0;
      $('meta' + l).textContent = count(g[l].length) + '، ' + ar(Math.max(1, Math.round(secs / 60))) + ' دقيقة';
    });
    each('.age', function (b) {
      var age = b.getAttribute('data-age');
      var has = LISTS.some(function (list, l) { return Picker.groups(LISTS, age, { hiddenCategories: [], hiddenVideos: [] })[l].length; });
      b.disabled = !has; b.setAttribute('aria-pressed', String(age === S.age));
    });
    note(any ? '' : 'لا توجد فيديوهات لهذا الاختيار الآن.');
    show('resume', !!p && (p.l > 0 || p.v > 0 || !!S.progress[S.last.id]));
    if (p) $('resume').textContent = 'أكمل: ' + LISTS[p.l].videos[p.v].t;
  }

  function toggle() {
    if (!player.ready() || mode !== 'play') return;
    if (playing) { player.pause(); return; }
    paused = false; show('paused', false); showPlayer(true); player.play();
  }

  // ---- TV only ----
  function hideBrowserBars() {  // browsers allow this only right after a click or OK
    var f = root.requestFullscreen || root.webkitRequestFullscreen;
    if (!TV || !f || document.fullscreenElement || document.webkitFullscreenElement) return;
    try { var p = f.call(root); if (p && p.catch) p.catch(function () {}); } catch (e) {}
  }
  function setBig(on) {
    big = on; document.body.classList[on ? 'add' : 'remove']('big');
    if (on) { window.scrollTo(0, 0); if (document.activeElement) document.activeElement.blur(); }
  }
  function openBig() {  // on a TV every video that is chosen opens on the whole screen
    if (!TV || big || mode !== 'play') return;
    history.pushState({ big: 1 }, ''); setBig(true);
  }
  function leaveBig() { if (big) { setBig(false); skipPop = true; history.back(); } }
  function bigNow() { return big && (mode === 'play' || mode === 'break'); }

  function queueFocus() {
    var items = $('queue').children, a = document.activeElement;
    for (var i = 0; TV && i < items.length; i++) if (items[i].firstChild === a) return i;
    return -1;
  }
  function screenId() { return mode === 'home' || mode === 'quiz' || mode === 'limit' || mode === 'parent' ? mode : 'watch'; }
  function targets() {
    return Array.prototype.filter.call($(screenId()).querySelectorAll('button'), function (b) {
      return !b.disabled && b.offsetParent !== null;
    });
  }
  function keepFocus() {  // a remote needs one marked button at all times, except during the break
    if (!TV || bigNow() || mode === 'break') return;
    var list = targets();
    if (list.indexOf(document.activeElement) >= 0) return;
    var b = mode === 'home' ? ($('resume').hidden ? $('start') : $('resume')) : mode === 'done' ? $('again') : mode === 'play' ? $('toggle') : list[0];
    if (b) b.focus();
    window.scrollTo(0, 0);
  }
  function move(dx, dy) {
    var list = targets(), a = document.activeElement, best = null, bestScore = Infinity;
    if (list.indexOf(a) < 0) { if (mode === 'break') $('back').focus(); else keepFocus(); return; }
    var r = a.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    list.forEach(function (b) {
      var q = b.getBoundingClientRect(), ax = q.left + q.width / 2 - x, ay = q.top + q.height / 2 - y;
      var along = dx ? ax * dx : ay * dy, across = Math.abs(dx ? ay : ax);
      if (b === a || along <= 4 || (dx && across > r.height / 2)) return;  // left and right stay in the row
      var score = along * (dy ? 3 : 1) + across;
      if (score < bestScore) { best = b; bestScore = score; }
    });
    if (!best) return;
    best.focus();
    if (screenId() === 'watch' && $('queue').contains(best)) best.scrollIntoView(false);
    else if (mode === 'parent') {
      var t = best.getBoundingClientRect(), h = window.innerHeight;
      if (t.top < h * 0.15) window.scrollBy(0, t.top - h * 0.3);
      else if (t.top + t.height > h * 0.9) window.scrollBy(0, t.top + t.height - h * 0.7);
    } else window.scrollTo(0, 0);
  }
  function onKey(e) {
    var k = e.keyCode, arrow = { 37: [-1, 0], 38: [0, -1], 39: [1, 0], 40: [0, 1] }[k];
    if (arrow) {
      if (bigNow()) { leaveBig(); keepFocus(); } else move(arrow[0], arrow[1]);
    } else if (k === 13) {
      if (e.repeat) { e.preventDefault(); return; }
      if (!bigNow() && targets().indexOf(document.activeElement) >= 0) return;  // the button handles it
      toggle();
    } else if (k === 415 || k === 19 || k === 413) {  // play, pause, stop
      if (playing === (k !== 415)) toggle();
    } else if (k === 179 || k === 10252) toggle();
    else if (k === 417 || k === 425 || k === 176) advance(false);
    else if (k === 412 || k === 424 || k === 177) previous();
    else return;
    e.preventDefault();
  }

  function onState(state) {
    if (mode !== 'play' || !watch) return;
    if (state === 'playing') {
      track(); playing = played = true; errors = 0; paused = false;
      clearTimeout(waitTimer); clearTimeout(pauseTimer); message(''); show('paused', false); showPlayer(true);
      $('toggle').textContent = '⏸ إيقاف';
    } else if (state === 'paused') {
      track(); playing = false;
      clearTimeout(pauseTimer);
      pauseTimer = setTimeout(function () {  // a short pause also comes before a video ends or changes
        if (mode !== 'play' || playing || !played) return;
        paused = true; showPlayer(false); show('paused', true); $('toggle').textContent = '▶ تشغيل'; Store.save(); keepFocus();
      }, 500);
    } else if (state === 'ended') {
      if (!played) return;  // a late end event from the previous video
      track(); advance(true);
    }
  }
  function onError() {
    if (mode !== 'play') return;
    clearTimeout(waitTimer); clearTimeout(skipTimer);
    if (++errors >= 3) { errors = 0; broken = {}; leaveBig(); message('الفيديوهات لا تعمل الآن. تأكدي من الإنترنت ثم اختاري فيديو من القائمة.'); return; }
    broken[LISTS[li].videos[vi].id] = 1;
    message('هذا الفيديو غير متاح، ننتقل إلى التالي…');
    skipTimer = setTimeout(function () { advance(false); }, 3000);
  }

  function each(selector, f) { Array.prototype.forEach.call(document.querySelectorAll(selector), f); }
  each('.card', function (c) {
    c.onclick = function () { hideBrowserBars(); startList(Number(c.getAttribute('data-list'))); };
  });
  each('.age', function (b) {
    b.onclick = function () { S.age = b.getAttribute('data-age'); Store.save(); drawHome(); };
  });
  $('start').onclick = function () { hideBrowserBars(); startSmart(); };
  $('resume').onclick = function () {
    var p = saved(), at; if (!p) return;
    at = S.progress[S.last.id]; ctx = S.last.ctx === 'list' ? 'list' : 'smart'; round = 0; trail = []; replay = false;
    hideBrowserBars(); play(p.l, p.v, at ? at[0] : 0); openBig();
  };
  $('next').onclick = function () { advance(false); };
  $('prev').onclick = previous;
  $('toggle').onclick = $('goon').onclick = toggle;
  $('parents').onclick = function () { openParent(); };
  $('more').onclick = function () { openParent({ extra: true }); };
  $('back').onclick = $('again').onclick = $('limithome').onclick = function () { history.back(); };  // popstate calls goHome
  window.addEventListener('popstate', function () {
    if (skipPop) { skipPop = false; return; }
    if (bigNow()) { setBig(false); keepFocus(); return; }
    if (big) { setBig(false); skipPop = true; history.back(); }  // a quiz or the daily limit: Back goes home at once
    if (mode !== 'home') goHome();
  });
  if (TV) $('full').onclick = openBig;
  else if ($('stage').requestFullscreen) $('full').onclick = function () {
    if (document.fullscreenElement) document.exitFullscreen(); else $('stage').requestFullscreen().catch(function () {});
  }; else show('full', false);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') { if (mode === 'play' || mode === 'break' || mode === 'quiz') keepAwake(true); }
    else { track(); Store.save(); }
  });

  $('switch').textContent = TV ? 'هذا ليس تلفزيونًا؟ الوضع العادي' : 'على التلفزيون؟ شغّلي وضع التلفزيون';
  $('switch').onclick = function () { location.search = TV ? '?tv=0' : '?tv=1'; };
  if (TV) {
    document.addEventListener('keydown', onKey);
    // The video frame takes the focus after a click, and then the remote's keys never reach this page.
    setInterval(function () {
      var a = document.activeElement;
      if (a && a.tagName === 'IFRAME') { a.blur(); window.focus(); keepFocus(); }
    }, 1000);
  }

  var beat = 0;
  setInterval(function () {
    if (mode !== 'play' || !playing) return;
    track(); if (++beat % 5 === 0) Store.save();
  }, 1000);

  player = window.makePlayer(LISTS[0].videos[0].id, {
    state: onState, error: onError,
    ready: function () { clearTimeout(waitTimer); message(''); },
    blocked: function () { if (mode === 'play') { leaveBig(); message(TV ? 'اضغطي زر التشغيل للبدء' : 'اضغطي على الفيديو للبدء'); } },
    offline: function () { message('تعذّر الاتصال. تأكدي من الإنترنت ثم أعيدي فتح الصفحة.'); note('تعذّر الاتصال. تأكدي من الإنترنت ثم أعيدي فتح الصفحة.'); }
  });
  show('testpage', Store.preview);
  drawHome(); keepFocus();
})();
