// The only file that reads or writes saved data. Everything stays on this device.
(function () {
  'use strict';
  var PREVIEW = /\/preview\//.test(location.pathname), KEY = PREVIEW ? 'kids-tv-preview' : 'kids-tv', OLD = 'watch-position';
  var MAX_HISTORY = 500, MAX_DAYS = 60, MAX_RESULTS = 200, SHOWN_SECONDS = 10;

  function empty() {
    return {
      v: 1, age: '6-7', cycle: 1, turn: -1, last: null,
      seen: {}, skipped: {}, progress: {}, history: [], days: {},
      quiz: { sinceLast: 0, results: [] },
      parent: { pin: '', dailyLimit: 0, extra: null, hiddenCategories: [], hiddenVideos: [] }
    };
  }
  // Keeps only values of the expected kind, so a damaged record cannot break the site.
  function merge(base, saved) {
    if (!saved || typeof saved !== 'object') return base;
    Object.keys(base).forEach(function (k) {
      var b = base[k], s = saved[k];
      if (s === undefined || s === null) return;
      if (b === null) { if (typeof s === 'object') base[k] = s; }
      else if (Array.isArray(b)) { if (Array.isArray(s)) base[k] = s; }
      else if (typeof b === 'object') {
        if (typeof s === 'object' && !Array.isArray(s)) base[k] = Object.keys(b).length ? merge(b, s) : s;
      } else if (typeof s === typeof b && s === s) base[k] = s;
    });
    return base;
  }

  var data = empty();
  try { data = merge(empty(), JSON.parse(localStorage.getItem(KEY))); } catch (e) {}
  if (!/^\d-\d$/.test(data.age)) data.age = '6-7';
  if (!PREVIEW) try {  // the first version of the site saved only this
    var old = localStorage.getItem(OLD);
    if (old && !data.last) data.last = { id: old, ctx: 'list' };
    if (old) { localStorage.setItem(KEY, JSON.stringify(data)); localStorage.removeItem(OLD); }
  } catch (e) {}

  function day(time) {
    var d = time ? new Date(time) : new Date(Date.now());
    function two(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
  }

  var Store = window.Store = {
    preview: PREVIEW,
    data: data,
    day: day,
    save: function () { try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch (e) { return false; } },

    addTime: function (seconds) {
      var d = day(); data.days[d] = (data.days[d] || 0) + seconds; data.quiz.sinceLast += seconds;
      var all = Object.keys(data.days).sort();
      while (all.length > MAX_DAYS) delete data.days[all.shift()];
    },
    today: function () { return data.days[day()] || 0; },

    isSeen: function (id) { return data.seen.hasOwnProperty(id); },
    // Watched to the end, or at least 10 seconds of it: autoplay does not bring it back in this cycle.
    isShown: function (id) { return data.seen.hasOwnProperty(id) || (data.progress[id] || [])[1] >= SHOWN_SECONDS; },
    markSeen: function (id) { data.seen[id] = data.cycle; delete data.skipped[id]; },
    markSkipped: function (id) {  // goes behind the other unseen videos of its category
      var n = 0; Object.keys(data.skipped).forEach(function (k) { n = Math.max(n, data.skipped[k]); });
      data.skipped[id] = n + 1;
    },
    newCycle: function (ids) {
      ids.forEach(function (id) { delete data.seen[id]; delete data.skipped[id]; delete data.progress[id]; });
      data.cycle++;
    },
    log: function (id, start, seconds, done) {
      data.history.push({ id: id, start: start, seconds: Math.round(seconds), done: done });
      data.history = data.history.slice(-MAX_HISTORY);
    },
    quizDone: function (r) {
      data.quiz.sinceLast = 0;
      data.quiz.results.push({ q: r.q, type: r.type, tries: r.tries, result: r.result, at: Date.now() });
      data.quiz.results = data.quiz.results.slice(-MAX_RESULTS);
    },

    limitLeft: function () {  // seconds left today, or Infinity
      var p = data.parent, x = p.extra && p.extra.day === day() ? p.extra.seconds : 0;
      return p.dailyLimit > 0 ? p.dailyLimit * 60 + x - Store.today() : Infinity;
    },
    addExtra: function (seconds) {  // counts from now, even when the last video ran past the limit
      var p = data.parent; p.extra = { day: day(), seconds: Math.max(0, Store.today() - p.dailyLimit * 60) + seconds };
    },
    resetHistory: function () {  // keeps the age and the parent settings
      var f = empty();
      ['cycle', 'turn', 'last', 'seen', 'skipped', 'progress', 'history', 'days', 'quiz'].forEach(function (k) { data[k] = f[k]; });
      data.parent.extra = null;
    }
  };
})();
