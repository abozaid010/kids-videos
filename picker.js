// Chooses the next video. No screen code here.
(function () {
  'use strict';
  function fits(video, age) {
    var a = age.split('-');
    return video.a[0] <= Number(a[1]) && video.a[1] >= Number(a[0]);
  }
  var Picker = window.Picker = {
    // For each list, the positions of the videos this child may watch.
    groups: function (lists, age, parent) {
      return lists.map(function (list) {
        if (parent.hiddenCategories.indexOf(list.key) >= 0) return [];
        return list.videos.map(function (v, i) { return i; }).filter(function (i) {
          var v = list.videos[i];
          return fits(v, age) && parent.hiddenVideos.indexOf(v.id) < 0;
        });
      });
    },
    // Smart Autoplay: the next category in turn that still has a video not shown in this cycle.
    smart: function (lists, groups, data, broken) {
      for (var k = 1; k <= lists.length; k++) {
        var l = (data.turn + k + lists.length) % lists.length, best = -1, bestRank = Infinity;
        groups[l].forEach(function (v) {
          var id = lists[l].videos[v].id, rank = data.skipped[id] || 0;
          if (!window.Store.isShown(id) && !broken[id] && rank < bestRank) { best = v; bestRank = rank; }
        });
        if (best >= 0) return { l: l, v: best };
      }
      return null;
    },
    // One list: the next video after position "after", or -1. With "all", videos already shown count too.
    inList: function (list, group, after, data, broken, all) {
      for (var i = 0; i < group.length; i++) {
        var id = list.videos[group[i]].id;
        if (group[i] > after && !broken[id] && (all || !window.Store.isShown(id))) return group[i];
      }
      return -1;
    },
    ids: function (lists, groups, broken) {
      var out = [];
      groups.forEach(function (g, l) {
        g.forEach(function (v) { var id = lists[l].videos[v].id; if (!broken[id]) out.push(id); });
      });
      return out;
    }
  };
})();
