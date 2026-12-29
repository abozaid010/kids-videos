(function () {
  'use strict';
  var LISTS = window.LISTS, BREAK_SECONDS = 60, SAVE = 'watch-position';
  var TIPS = ['قفي وتمدّدي قليلًا 🙆‍♀️', 'اشربي كوب ماء 💧', 'انظري بعيدًا وأريحي عينيك 👀', 'ما أجمل شيء تعلّمتِه الآن؟ 💬', 'رتّبي شيئًا واحدًا حولك 🧸'];
  var $ = function (id) { return document.getElementById(id); };
  var ar = function (n) { return String(n).replace(/\d/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[d]; }); };

  var player = null, ready = false, mode = 'home', li = 0, vi = 0;
  var TV = !!window.IS_TV, big = false, skipPop = false, root = document.documentElement;
  var played = false;      // the current video has really started
  var errors = 0;          // failed videos in a row
  var timer = null, waitTimer = null, skipTimer = null, breakEnd = 0, wake = null;

  function show(id, on) { $(id).hidden = !on; }
  function message(text) { $('msg').textContent = text || ''; show('msg', !!text); }
  function stopTimers() { clearInterval(timer); clearTimeout(waitTimer); clearTimeout(skipTimer); timer = null; }

  // Keep the screen on, or a tablet sleeps during the break and the next list never starts.
  function keepAwake(on) {
    if (!on) { if (wake) { wake.release().catch(function () {}); wake = null; } return; }
    if (wake || !navigator.wakeLock) return;
    navigator.wakeLock.request('screen').then(function (w) {
      if (mode === 'home') { w.release(); return; }
      wake = w; w.addEventListener('release', function () { wake = null; });
    }).catch(function () {});
  }

  function save() { try { localStorage.setItem(SAVE, LISTS[li].videos[vi].id); } catch (e) {} }
  function saved() {
    var id = null;
    try { id = localStorage.getItem(SAVE); } catch (e) {}
    for (var l = 0; id && l < LISTS.length; l++)
      for (var v = 0; v < LISTS[l].videos.length; v++)
        if (LISTS[l].videos[v].id === id) return [l, v];
    return null;
  }

  function drawQueue() {
    var q = $('queue'), at = queueFocus(); q.textContent = '';
    LISTS[li].videos.forEach(function (v, i) {
      var item = document.createElement('li'), b = document.createElement('button');
      var img = document.createElement('img'), s = document.createElement('span');
      img.src = 'https://i.ytimg.com/vi/' + v.id + '/mqdefault.jpg'; img.alt = ''; img.loading = 'lazy';
      s.textContent = ar(i + 1) + '. ' + v.t;
      b.appendChild(img); b.appendChild(s);
      if (i === vi && mode === 'play') b.setAttribute('aria-current', 'true');
      b.onclick = function () { b.blur(); play(li, i); };
      item.appendChild(b); q.appendChild(item);
      if (i === at) b.focus();
    });
  }

  function openWatch() {
    if (mode === 'home') { history.pushState({ watch: 1 }, ''); window.scrollTo(0, 0); }
    document.body.classList.remove('home'); document.body.classList.add('watching');
    keepAwake(true);
  }

  function play(l, v) {
    stopTimers(); openWatch();
    mode = 'play'; li = l; vi = v; played = false;
    var video = LISTS[li].videos[vi];
    show('rest', false); show('done', false); message('');
    $('watch').style.setProperty('--c', LISTS[li].color);
    $('title').textContent = video.t; $('skill').textContent = 'نتعلّم: ' + video.s;
    $('listname').textContent = LISTS[li].icon + ' ' + LISTS[li].name + ' (' + ar(vi + 1) + ' من ' + ar(LISTS[li].videos.length) + ')';
    $('prev').disabled = li === 0 && vi === 0;
    $('next').disabled = $('toggle').disabled = false;
    drawQueue(); save(); keepFocus();
    if (!ready) {  // onReady calls play again
      message('لحظة… الفيديو يُحمَّل');
      waitTimer = setTimeout(function () { message('هذا المتصفح لا يفتح يوتيوب. حدّثي المتصفح أو جرّبي جهازًا آخر.'); }, 25000);
      return;
    }
    player.loadVideoById(video.id);
    waitTimer = setTimeout(function () { if (!played) message('إذا لم يبدأ الفيديو، اضغطي على زر التشغيل داخله'); }, 8000);
  }

  function next() {
    if (mode !== 'play') return;
    if (vi + 1 < LISTS[li].videos.length) play(li, vi + 1);
    else if (li + 1 < LISTS.length) rest();
    else finish();
  }
  function previous() {
    if (mode === 'break') return play(li, vi);
    if (vi > 0) play(li, vi - 1);
    else if (li > 0) play(li - 1, LISTS[li - 1].videos.length - 1);
  }

  function leaveYoutubeFullscreen() {  // YouTube's own full screen would hide the break
    var f = document.fullscreenElement;
    if (f && f !== $('stage') && f !== root && document.exitFullscreen) document.exitFullscreen().catch(function () {});
  }

  function rest() {
    stopTimers(); mode = 'break'; message('');
    if (ready) player.stopVideo();
    leaveYoutubeFullscreen();
    var n = LISTS[li + 1];
    $('watch').style.setProperty('--c', n.color);
    $('tip').textContent = TIPS[li % TIPS.length];
    $('upnext').textContent = 'بعد الراحة: ' + n.icon + ' ' + n.name;
    $('title').textContent = 'راحة دقيقة'; $('skill').textContent = '';
    if (document.activeElement) document.activeElement.blur();  // OK on the remote must not leave the break
    $('next').disabled = $('toggle').disabled = true; $('prev').disabled = false;
    drawQueue(); show('rest', true);
    try { localStorage.setItem(SAVE, n.videos[0].id); } catch (e) {}
    breakEnd = Date.now() + BREAK_SECONDS * 1000;
    tick(); timer = setInterval(tick, 250);
  }
  function tick() {  // uses the clock, so a slowed-down tab still ends on time
    var left = Math.max(0, Math.ceil((breakEnd - Date.now()) / 1000));
    $('count').textContent = ar(left);
    $('ring').style.strokeDashoffset = 100 - left / BREAK_SECONDS * 100;
    if (left === 0 && mode === 'break') play(li + 1, 0);
  }

  function finish() {
    stopTimers(); mode = 'done'; message('');
    if (ready) player.stopVideo();
    leaveYoutubeFullscreen(); keepAwake(false);
    $('title').textContent = ''; $('skill').textContent = '';
    $('next').disabled = $('toggle').disabled = true;
    show('done', true); leaveBig(); keepFocus();
    try { localStorage.removeItem(SAVE); } catch (e) {}
  }

  function goHome() {
    stopTimers(); mode = 'home';
    if (ready) player.stopVideo();
    setBig(false);
    if (!TV && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {});
    show('rest', false); show('done', false); message(''); keepAwake(false);
    document.body.classList.remove('watching'); document.body.classList.add('home'); drawResume(); keepFocus();
  }
  function drawResume() {
    var p = saved(); show('resume', !!p && (p[0] > 0 || p[1] > 0));
    if (p) $('resume').textContent = 'أكمل: ' + LISTS[p[0]].videos[p[1]].t;
  }

  function toggle() {
    if (!ready || mode !== 'play') return;
    if (player.getPlayerState() === window.YT.PlayerState.PLAYING) player.pauseVideo(); else player.playVideo();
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
  function leaveBig() { if (big) { setBig(false); skipPop = true; history.back(); } }

  function queueFocus() {
    var items = $('queue').children, a = document.activeElement;
    for (var i = 0; TV && i < items.length; i++) if (items[i].firstChild === a) return i;
    return -1;
  }
  function targets() {
    return Array.prototype.filter.call($(mode === 'home' ? 'home' : 'watch').querySelectorAll('button'), function (b) {
      return !b.disabled && b.offsetParent !== null;
    });
  }
  function keepFocus() {  // a remote needs one marked button at all times, except during the break
    if (!TV || big || mode === 'break' || targets().indexOf(document.activeElement) >= 0) return;
    (mode === 'home' ? ($('resume').hidden ? $('start') : $('resume')) : mode === 'done' ? $('again') : $('toggle')).focus();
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
    if (mode !== 'home' && $('queue').contains(best)) best.scrollIntoView(false); else window.scrollTo(0, 0);
  }
  function onKey(e) {
    var k = e.keyCode, S = window.YT && window.YT.PlayerState, arrow = { 37: [-1, 0], 38: [0, -1], 39: [1, 0], 40: [0, 1] }[k];
    if (arrow) {
      if (big) { leaveBig(); keepFocus(); } else move(arrow[0], arrow[1]);
    } else if (k === 13) {
      if (e.repeat) { e.preventDefault(); return; }
      if (!big && targets().indexOf(document.activeElement) >= 0) return;  // the button handles it
      toggle();
    } else if (k === 415 || k === 19 || k === 413) {  // play, pause, stop
      if (ready && mode === 'play' && (player.getPlayerState() === S.PLAYING) === (k !== 415)) toggle();
    } else if (k === 179 || k === 10252) toggle();
    else if (k === 417 || k === 425 || k === 176) next();
    else if (k === 412 || k === 424 || k === 177) { if (mode !== 'home') previous(); }
    else return;
    e.preventDefault();
  }

  function onState(e) {
    var S = window.YT.PlayerState;
    $('toggle').textContent = e.data === S.PAUSED ? '▶ تشغيل' : '⏸ إيقاف';
    if (mode !== 'play') return;
    if (e.data === S.PLAYING) { played = true; errors = 0; clearTimeout(waitTimer); message(''); }
    if (e.data === S.ENDED && played) next();   // "played" ignores a late end event from the previous video
  }
  function onError() {
    if (mode !== 'play') return;
    clearTimeout(waitTimer); clearTimeout(skipTimer);
    if (++errors >= 3) { message('الفيديوهات لا تعمل الآن. تأكدي من الإنترنت ثم اختاري فيديو من القائمة.'); errors = 0; return; }
    message('هذا الفيديو غير متاح، ننتقل إلى التالي…');
    skipTimer = setTimeout(next, 3000);
  }

  window.onYouTubeIframeAPIReady = function () {
    player = new window.YT.Player('player', {
      width: '100%', height: '100%', videoId: LISTS[0].videos[0].id,
      playerVars: { rel: 0, playsinline: 1, iv_load_policy: 3, hl: 'ar', fs: $('stage').requestFullscreen ? 0 : 1, origin: location.origin },
      events: {
        onReady: function () { ready = true; if (mode === 'play') play(li, vi); },
        onStateChange: onState, onError: onError,
        onAutoplayBlocked: function () { if (mode === 'play') message('اضغطي على زر التشغيل داخل الفيديو للبدء'); }
      }
    });
  };

  Array.prototype.forEach.call(document.querySelectorAll('.card'), function (c) {
    c.onclick = function () { hideBrowserBars(); play(Number(c.getAttribute('data-list')), 0); };
  });
  $('start').onclick = function () { hideBrowserBars(); play(0, 0); };
  $('resume').onclick = function () { var p = saved(); if (p) { hideBrowserBars(); play(p[0], p[1]); } };
  $('next').onclick = next; $('prev').onclick = previous;
  $('toggle').onclick = toggle;
  $('back').onclick = $('again').onclick = function () { history.back(); };  // popstate calls goHome
  window.addEventListener('popstate', function () {
    if (skipPop) { skipPop = false; return; }
    if (big) { setBig(false); keepFocus(); return; }
    if (mode !== 'home') goHome();
  });
  if (TV) $('full').onclick = function () { history.pushState({ big: 1 }, ''); setBig(true); };
  else if ($('stage').requestFullscreen) $('full').onclick = function () {
    if (document.fullscreenElement) document.exitFullscreen(); else $('stage').requestFullscreen().catch(function () {});
  }; else show('full', false);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && (mode === 'play' || mode === 'break')) keepAwake(true);
  });

  $('switch').textContent = TV ? 'هذا ليس تلفزيونًا؟ الوضع العادي' : 'على التلفزيون؟ شغّلي وضع التلفزيون';
  $('switch').onclick = function () { location.search = TV ? '?tv=0' : '?tv=1'; };
  if (TV) {
    document.addEventListener('keydown', onKey);
    // The YouTube frame takes the focus after a click, and then the remote's keys never reach this page.
    setInterval(function () {
      var a = document.activeElement;
      if (a && a.tagName === 'IFRAME') { a.blur(); window.focus(); keepFocus(); }
    }, 1000);
  }
  drawResume(); keepFocus();
  var s = document.createElement('script');
  s.src = 'https://www.youtube.com/iframe_api';
  s.onerror = function () { message('تعذّر الاتصال بيوتيوب. تأكدي من الإنترنت ثم أعيدي فتح الصفحة.'); };
  document.head.appendChild(s);
})();
