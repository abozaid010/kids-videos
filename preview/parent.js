// The parent page: a PIN, then watching time, quiz results and settings.
(function () {
  'use strict';
  var LISTS = window.LISTS, Store = window.Store, S = Store.data, P = S.parent;
  var AGES = ['2-3', '4-5', '6-7', '8-9'], LIMITS = [0, 30, 60, 90, 120], EXTRA_MINUTES = 15, TRIES = 5, WAIT_MS = 30000;
  var TYPES = { animals: 'حيوانات', arabic: 'لغة عربية', habits: 'تنظيم', skills: 'مهارات', kindness: 'أخلاق', islam: 'إسلاميات', general: 'معلومات',
    colors: 'ألوان', shapes: 'أشكال', odd: 'المختلف', count: 'عدّ', add: 'جمع', subtract: 'طرح', pattern: 'أنماط', series: 'أرقام' };
  var ar = function (n) { return String(n).replace(/\d/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[d]; }); };
  var o = null, typed = '', first = '', wrong = 0, lockedUntil = 0, step = '';

  function box() { return document.getElementById('parent'); }
  function add(parent, tag, text, cls) {
    var e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; parent.appendChild(e); return e;
  }
  function button(parent, text, click, cls) { var b = add(parent, 'button', text, cls); b.onclick = function () { click(b); }; return b; }
  function press(b, on) { b.setAttribute('aria-pressed', String(!!on)); }
  function minutes(s) { return ar(Math.round(s / 60)) + ' دقيقة'; }
  function changed() { o.onChange(); }
  function shortDay(key) { return ar(Number(key.slice(8))) + '/' + ar(Number(key.slice(5, 7))); }  // day/month
  function hasVideos(age) {
    return window.Picker.groups(LISTS, age, { hiddenCategories: [], hiddenVideos: [] }).some(function (g) { return g.length; });
  }

  // ---- PIN ----  step: 'new', 'again' or 'ask'
  function drawPin(say) {
    var b = box(), w, keys, n; b.textContent = ''; typed = '';
    w = add(b, 'div', '', 'pin');
    add(w, 'h2', step === 'new' ? 'اختاروا رقمًا سريًا من ٤ أرقام' : step === 'again' ? 'اكتبوا الرقم مرة أخرى' : 'الرقم السري للوالدين');
    var dots = add(w, 'p', '○○○○', 'pin-dots'), line = add(w, 'p', say || '', 'p-say');
    line.setAttribute('role', 'status');
    keys = add(w, 'div', '', 'pin-keys');
    function digit(d) {
      if (typed.length > 3) return;
      typed += d; dots.textContent = '●●●●'.slice(0, typed.length) + '○○○○'.slice(typed.length);
      if (typed.length === 4) enter();
    }
    [1, 2, 3, 4, 5, 6, 7, 8, 9].forEach(function (d) { button(keys, ar(d), function () { digit(d); }); });
    button(keys, 'رجوع', function () { o.onClose(); }).style.fontSize = '1.05rem';
    button(keys, ar(0), function () { digit(0); });
    button(keys, 'مسح', function () { typed = ''; dots.textContent = '○○○○'; }).style.fontSize = '1.05rem';
    api.digit = digit;
    if (o.onDraw) o.onDraw();
  }
  function enter() {
    if (step === 'new') { first = typed; step = 'again'; return drawPin(); }
    if (step === 'again') {
      if (typed !== first) { step = 'new'; return drawPin('الرقمان مختلفان. حاولوا مرة أخرى.'); }
      P.pin = typed; changed(); return open2();
    }
    if (Date.now() < lockedUntil) return drawPin('انتظروا نصف دقيقة ثم حاولوا.');
    if (typed === P.pin) { wrong = 0; return open2(); }
    if (++wrong >= TRIES) { wrong = 0; lockedUntil = Date.now() + WAIT_MS; return drawPin('انتظروا نصف دقيقة ثم حاولوا.'); }
    drawPin('الرقم غير صحيح.');
  }
  function open2() {
    api.digit = null;
    if (o.extra) { Store.addExtra(EXTRA_MINUTES * 60); changed(); o.onClose(); return; }
    drawPage();
  }

  // ---- page ----
  function choices(parent, values, label, current, set) {
    var row = add(parent, 'div'), all = [];
    values.forEach(function (v) {
      var b = button(row, label(v), function () { set(v); all.forEach(function (x) { press(x[0], x[1] === v); }); changed(); });
      press(b, v === current); all.push([b, v]);
    });
  }
  function toggleIn(list, value) { var i = list.indexOf(value); if (i < 0) list.push(value); else list.splice(i, 1); }

  function drawPage() {
    var b = box(), row, i, results = S.quiz.results; b.textContent = '';
    row = add(b, 'div'); add(b, 'h2', 'صفحة الوالدين');
    button(row, '🏠 القوائم', function () { o.onClose(); });

    add(b, 'h3', 'وقت المشاهدة');
    var days = add(b, 'ul', '', 'days'), max = 1800, list = [];  // the bar is full at half an hour or more
    for (i = 0; i < 7; i++) {
      var d = new Date(Date.now()); d.setDate(d.getDate() - i);
      var key = Store.day(d.getTime()); list.push([i === 0 ? 'اليوم' : i === 1 ? 'أمس' : shortDay(key), S.days[key] || 0]); max = Math.max(max, S.days[key] || 0);
    }
    list.forEach(function (x) {
      var li = add(days, 'li'); add(li, 'span', x[0]); add(li, 'i').style.width = Math.round(x[1] / max * 45) + '%'; add(li, 'b', minutes(x[1]));
    });

    add(b, 'h3', 'الحد اليومي');
    choices(b, LIMITS, function (m) { return m ? ar(m) + ' دقيقة' : 'بدون حد'; }, P.dailyLimit, function (m) { P.dailyLimit = m; P.extra = null; });

    add(b, 'h3', 'العمر');
    choices(b, AGES.filter(hasVideos), function (a) { return ar(a).replace('-', '–'); }, S.age, function (a) { S.age = a; });

    add(b, 'h3', 'القوائم المسموحة');
    row = add(b, 'div');
    LISTS.forEach(function (l) {
      press(button(row, l.icon + ' ' + l.name, function (x) {
        toggleIn(P.hiddenCategories, l.key); press(x, P.hiddenCategories.indexOf(l.key) < 0); changed();
      }), P.hiddenCategories.indexOf(l.key) < 0);
    });

    add(b, 'h3', 'الأسئلة');
    var right = results.filter(function (r) { return r.result === 'right'; }), once = right.filter(function (r) { return r.tries === 1; });
    add(b, 'p', results.length ? 'ظهر ' + ar(results.length) + ' سؤال، وحُلّ منها ' + ar(right.length) + '، ومن أول محاولة ' + ar(once.length) + '.' : 'لم يظهر أي سؤال بعد.');
    var ql = add(b, 'ul', '', 'vids');
    results.slice(-10).reverse().forEach(function (r) {
      var li = add(ql, 'li'), t = add(li, 'div', TYPES[r.type] || r.type); add(t, 'small', shortDay(Store.day(r.at)));
      add(li, 'b', r.result === 'right' ? '✓ ' + (r.tries === 1 ? 'من أول محاولة' : r.tries === 2 ? 'بعد محاولتين' : 'بعد ' + ar(r.tries) + ' محاولات') : 'انتهى الوقت');
    });

    add(b, 'h3', 'الفيديوهات');
    var total = 0, seen = 0;
    LISTS.forEach(function (l) { l.videos.forEach(function (v) { total++; if (Store.isSeen(v.id)) seen++; }); });
    add(b, 'p', 'شوهد ' + ar(seen) + ' من ' + ar(total) + '. الجولة رقم ' + ar(S.cycle) + '.');
    LISTS.forEach(function (l) {
      var holder = null;
      button(add(b, 'div'), l.icon + ' ' + l.name + ' (' + ar(l.videos.length) + ')', function (x) {
        if (holder) { x.parentNode.removeChild(holder); holder = null; press(x, false); return; }
        holder = add(x.parentNode, 'ul', '', 'vids'); press(x, true);
        l.videos.forEach(function (v) {
          var li = add(holder, 'li'), t = add(li, 'div', (Store.isSeen(v.id) ? '✓ ' : '') + v.t);
          add(t, 'small', v.s + ' · العمر ' + ar(v.a[0]) + '–' + ar(v.a[1]) + ' · ' + ar(Math.floor(v.d / 60)) + ':' + ar(('0' + v.d % 60).slice(-2)));
          var h = button(li, '', function (y) { toggleIn(P.hiddenVideos, v.id); label(y); changed(); });
          function label(y) { var off = P.hiddenVideos.indexOf(v.id) >= 0; y.textContent = off ? 'مخفي' : 'ظاهر'; press(y, !off); }
          label(h);
        });
      });
    });

    add(b, 'h3', 'إدارة');
    row = add(b, 'div');
    button(row, 'تغيير الرقم السري', function () { step = 'new'; drawPin(); });
    var sure = false;
    button(row, 'مسح سجل المشاهدة', function (x) {
      if (!sure) { sure = true; x.textContent = 'تأكيد: مسح السجل والعلامات ✓؟'; return; }
      Store.resetHistory(); changed(); drawPage();
    }, 'danger');
    if (Store.preview) add(b, 'p', 'نسخة تجريبية: بياناتها منفصلة عن الموقع.');
    if (o.onDraw) o.onDraw();
  }

  document.addEventListener('keydown', function (e) {  // digits on a remote or a keyboard
    var d = e.keyCode >= 48 && e.keyCode <= 57 ? e.keyCode - 48 : e.keyCode >= 96 && e.keyCode <= 105 ? e.keyCode - 96 : -1;
    if (o && api.digit && d >= 0) api.digit(d);
  });

  var api = window.Parent = {
    digit: null,
    open: function (options) { o = options; step = P.pin ? 'ask' : 'new'; drawPin(); },
    close: function () { o = null; api.digit = null; box().textContent = ''; }
  };
})();
