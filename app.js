(function () {
  'use strict';
  var LISTS = window.LISTS, BREAK_SECONDS = 60, SAVE = 'watch-position';
  var TIPS = ['قفي وتمدّدي قليلًا 🙆‍♀️', 'اشربي كوب ماء 💧', 'انظري بعيدًا وأريحي عينيك 👀', 'ما أجمل شيء تعلّمتِه الآن؟ 💬', 'رتّبي شيئًا واحدًا حولك 🧸'];
  var $ = function (id) { return document.getElementById(id); };
  var ar = function (n) { return String(n).replace(/\d/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[d]; }); };

  var player = null, ready = false, mode = 'home', li = 0, vi = 0;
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
    var q = $('queue'); q.textContent = '';
    LISTS[li].videos.forEach(function (v, i) {
      var item = document.createElement('li'), b = document.createElement('button');
      var img = document.createElement('img'), s = document.createElement('span');
      img.src = 'https://i.ytimg.com/vi/' + v.id + '/mqdefault.jpg'; img.alt = ''; img.loading = 'lazy';
      s.textContent = ar(i + 1) + '. ' + v.t;
      b.appendChild(img); b.appendChild(s);
      if (i === vi && mode === 'play') b.setAttribute('aria-current', 'true');
      b.onclick = function () { play(li, i); };
      item.appendChild(b); q.appendChild(item);
    });
  }

  function openWatch() {
    if (mode === 'home') { history.pushState({ watch: 1 }, ''); window.scrollTo(0, 0); }
    document.body.className = 'watching';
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
    drawQueue(); save();
    if (!ready) { message('لحظة… الفيديو يُحمَّل'); return; }  // onReady calls play again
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
    if (f && f !== $('stage') && document.exitFullscreen) document.exitFullscreen().catch(function () {});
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
    show('done', true);
    try { localStorage.removeItem(SAVE); } catch (e) {}
  }

  function goHome() {
    stopTimers(); mode = 'home';
    if (ready) player.stopVideo();
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {});
    show('rest', false); show('done', false); message(''); keepAwake(false);
    document.body.className = 'home'; drawResume();
  }
  function drawResume() {
    var p = saved(); show('resume', !!p && (p[0] > 0 || p[1] > 0));
    if (p) $('resume').textContent = 'أكمل: ' + LISTS[p[0]].videos[p[1]].t;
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
    c.onclick = function () { play(Number(c.getAttribute('data-list')), 0); };
  });
  $('start').onclick = function () { play(0, 0); };
  $('resume').onclick = function () { var p = saved(); if (p) play(p[0], p[1]); };
  $('next').onclick = next; $('prev').onclick = previous;
  $('toggle').onclick = function () {
    if (!ready || mode !== 'play') return;
    if (player.getPlayerState() === window.YT.PlayerState.PLAYING) player.pauseVideo(); else player.playVideo();
  };
  $('back').onclick = $('again').onclick = function () { history.back(); };  // popstate calls goHome
  window.addEventListener('popstate', function () { if (mode !== 'home') goHome(); });
  if ($('stage').requestFullscreen) $('full').onclick = function () {
    if (document.fullscreenElement) document.exitFullscreen(); else $('stage').requestFullscreen().catch(function () {});
  }; else show('full', false);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && (mode === 'play' || mode === 'break')) keepAwake(true);
  });

  drawResume();
  var s = document.createElement('script');
  s.src = 'https://www.youtube.com/iframe_api';
  s.onerror = function () { message('تعذّر الاتصال بيوتيوب. تأكدي من الإنترنت ثم أعيدي فتح الصفحة.'); };
  document.head.appendChild(s);
})();
