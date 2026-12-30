// One question on the screen: picks it, checks the answer, and ends by itself after 2 minutes.
(function () {
  'use strict';
  var LIMIT_SECONDS = 120, PARTY_MS = 2200;
  var ar = function (n) { return String(n).replace(/\d/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[d]; }); };
  function rnd(n) { return Math.floor(Math.random() * n); }
  function between(a, b) { return a + rnd(b - a + 1); }
  function mix(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  // ---- questions made by code. The first answer is the right one ----
  var COLORS = [['الأحمر', '#d62f2f'], ['الأزرق', '#2463d1'], ['الأخضر', '#2c9a3f'], ['الأصفر', '#f4c20d'], ['الأسود', '#222222']];
  var SHAPES = [
    ['الدائرة', '<circle cx="50" cy="50" r="42"/>'], ['المربع', '<rect x="12" y="12" width="76" height="76"/>'],
    ['المثلث', '<path d="M50 10L92 86H8z"/>'], ['المستطيل', '<rect x="4" y="28" width="92" height="44"/>'],
    ['النجمة', '<path d="M50 5l13 30 32 3-24 22 7 32-28-17-28 17 7-32L5 38l32-3z"/>']
  ];
  var THINGS = ['🍎', '🍌', '⭐', '🎈', '🐟', '🌷'];
  var KINDS = [['🍎', '🍌', '🍇', '🍓', '🍊'], ['🐱', '🐶', '🐰', '🐘', '🐮'], ['🚗', '🚌', '🚲', '🚂'], ['👕', '👖', '👗', '👟']];
  function draw(shape, color) { return { svg: SHAPES[shape][1], color: color || '#1d7a8c' }; }
  function near(right, low, how) {  // other numbers close to the right one
    var out = [];
    mix([-3, -2, -1, 1, 2, 3]).forEach(function (d) { if (right + d >= low && out.length < how) out.push(right + d); });
    return [right].concat(out).map(ar);
  }
  function times(thing, n) { var a = []; while (a.length < n) a.push(thing); return a; }

  var MAKERS = [
    { type: 'colors', from: 2, to: 5, cats: [2], make: function () {
      var c = mix(COLORS).slice(0, 3);
      return { q: 'أين اللون ' + c[0][0] + '؟', id: c[0][0], options: c.map(function (x) { return draw(0, x[1]); }) };
    } },
    { type: 'shapes', from: 2, to: 7, cats: [2], make: function (age) {
      var s = mix([0, 1, 2, 3, 4]).slice(0, age < 4 ? 2 : 4);
      return { q: 'أين ' + SHAPES[s[0]][0] + '؟', id: SHAPES[s[0]][0], options: s.map(function (x) { return draw(x); }) };
    } },
    { type: 'odd', from: 2, to: 5, cats: [2], make: function (age) {
      var s = mix([0, 1, 2, 4]);
      return { q: 'أيّ شكل مختلف؟', id: 's' + s[0] + s[1], options: [draw(s[0])].concat(times(draw(s[1]), age < 4 ? 2 : 3)) };
    } },
    { type: 'odd', from: 4, to: 9, cats: [2], make: function () {
      var k = mix(KINDS), one = mix(k[0])[0], three = mix(k[1]).slice(0, 3);
      return { q: 'أيّ شيء مختلف عن الباقي؟', id: one + three.join(''), options: [one].concat(three) };
    } },
    { type: 'count', from: 2, to: 7, cats: [2], make: function (age) {
      var n = age < 4 ? between(1, 3) : age < 6 ? between(2, 5) : between(5, 9), t = THINGS[rnd(THINGS.length)];
      return { q: 'كم واحدة ترين؟', id: n + t, pic: times(t, n), options: near(n, 1, age < 4 ? 1 : 2) };
    } },
    { type: 'add', from: 4, to: 5, cats: [2, 1], make: function () {
      var a = between(1, 3), b = between(1, 2), t = THINGS[rnd(THINGS.length)];
      return { q: 'كم المجموع؟', id: a + '+' + b, pic: times(t, a).concat('+', times(t, b)), options: near(a + b, 1, 2) };
    } },
    { type: 'add', from: 6, to: 9, cats: [2, 1], make: function (age) {
      var a = age < 8 ? between(2, 6) : between(6, 12), b = age < 8 ? between(1, 4) : between(3, 9);
      return { q: 'كم الناتج؟', id: a + '+' + b, pic: [ar(a), '+', ar(b), '=', '؟'], options: near(a + b, 0, 3) };
    } },
    { type: 'subtract', from: 8, to: 9, cats: [2, 1], make: function () {
      var a = between(8, 18), b = between(2, 7);
      return { q: 'كم الناتج؟', id: a + '-' + b, pic: [ar(a), '−', ar(b), '=', '؟'], options: near(a - b, 0, 3) };
    } },
    { type: 'pattern', from: 4, to: 9, cats: [2], make: function (age) {
      var s = mix([0, 1, 2, 4]), a = s[0], b = s[1], c = s[2];
      var row = age < 6 ? [a, b, a, b] : age < 8 ? [a, a, b, a, a] : [a, b, c, a, b], right = age < 6 ? a : age < 8 ? b : c;
      return { q: 'ما الشكل التالي؟', id: s.join(''), pic: row.map(function (x) { return draw(x); }).concat('؟'),
        options: [right].concat([a, b, c].filter(function (x) { return x !== right; })).map(function (x) { return draw(x); }) };
    } },
    { type: 'series', from: 8, to: 9, cats: [2], make: function () {
      var step = [2, 5, 10][rnd(3)], s = step * between(1, 4);
      return { q: 'ما الرقم التالي؟', id: s + '/' + step, pic: [ar(s), '،', ar(s + step), '،', ar(s + 2 * step), '،', '؟'], options: near(s + 3 * step, 0, 3) };
    } }
  ];

  // One question for this age. Lists watched since the last quiz come first; used questions are left out.
  function pick(age, cats, used) {
    var a = age.split('-').map(Number), old = a[0];
    function fits(from, to) { return from <= a[0] && to >= a[1]; }
    function related(list) { return !cats.length || list.some(function (c) { return cats.indexOf(c) >= 0; }); }
    function collect(onlyRelated) {
      var types = {};
      function add(type, make) { (types[type] = types[type] || []).push(make); }
      window.QUIZ_BANK.forEach(function (b) {
        if (fits(b[0], b[1]) && used.indexOf(b[4]) < 0 && (!onlyRelated || related(b[3])))
          add(b[2], function () { return { id: b[4], type: b[2], q: b[4], options: b[5], pic: b[6] ? [b[6]] : null }; });
      });
      MAKERS.forEach(function (m) {
        if (!fits(m.from, m.to) || (onlyRelated && !related(m.cats))) return;
        for (var i = 0; i < 12; i++) {
          var x = m.make(old), id = m.type + ':' + x.id;
          if (used.indexOf(id) < 0) { x.id = id; x.type = m.type; add(m.type, function (q) { return function () { return q; }; }(x)); break; }
        }
      });
      return types;
    }
    var types = collect(true), names = Object.keys(types);
    if (!names.length) { types = collect(false); names = Object.keys(types); }
    if (!names.length) { used = []; types = collect(false); names = Object.keys(types); }
    var last = used.length ? used[used.length - 1].split(':')[0] : '';  // not the same kind twice in a row
    var others = names.filter(function (n) { return n !== last; });
    var name = (others.length ? others : names)[rnd((others.length ? others : names).length)];
    return types[name][rnd(types[name].length)]();
  }

  // ---- screen ----
  function el(tag, cls, text) {
    var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e;
  }
  function piece(p) {
    if (typeof p === 'string') return el('span', '', p);
    var s = el('span'); s.innerHTML = '<svg class="shape" viewBox="0 0 100 100" fill="' + p.color + '" aria-hidden="true">' + p.svg + '</svg>'; return s;
  }

  var timer = null, party = null, live = null;
  function stop() { clearInterval(timer); clearTimeout(party); timer = party = live = null; }

  function start(o) {
    stop();
    var box = document.getElementById('quiz'), q = pick(o.age, o.cats, o.used), end = Date.now() + LIMIT_SECONDS * 1000, tries = 0, over = false;
    var bar = el('div', 'q-time'), fill = el('i'), opts = el('div', 'q-options'), say = el('p', 'q-say');
    live = q; box.textContent = ''; say.setAttribute('role', 'status');
    bar.appendChild(fill); box.appendChild(bar); box.appendChild(el('h2', 'q-text', q.q));
    if (q.pic) { var pic = el('div', 'q-pic'); q.pic.forEach(function (p) { pic.appendChild(piece(p)); }); box.appendChild(pic); }
    box.appendChild(opts); box.appendChild(say);

    function done(result) {
      if (over !== true) return;
      stop(); o.onDone({ q: q.id, type: q.type, tries: tries, result: result });
    }
    mix(q.options.map(function (x, i) { return [x, i === 0]; })).forEach(function (x) {
      var words = typeof x[0] === 'string' && /[\u0621-\u064a]{2}/.test(x[0]);
      var b = el('button', words ? 'words' : ''); b.appendChild(piece(x[0]));
      b.onclick = function () {
        if (over) return;
        tries++;
        if (!x[1]) { b.className = (words ? 'words ' : '') + 'wrong'; say.textContent = 'حاولي مرة أخرى'; return; }
        over = true; clearInterval(timer); b.className = (words ? 'words ' : '') + 'right';
        say.textContent = 'أحسنتِ!'; say.appendChild(el('span', 'q-stars', '🌟🎉🌟'));
        party = setTimeout(function () { done('right'); }, PARTY_MS);
      };
      opts.appendChild(b);
    });
    function tick() {
      var left = Math.max(0, end - Date.now());
      fill.style.width = left / LIMIT_SECONDS / 10 + '%';
      if (!left && !over) { over = true; done('timeout'); }
    }
    tick(); timer = setInterval(tick, 500);
    if (o.onDraw) o.onDraw();
  }

  window.Quiz = { start: start, stop: stop, pick: pick, current: function () { return live; } };
})();
