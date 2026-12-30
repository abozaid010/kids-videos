// One player layer with two sources: YouTube, or our own video file.
// States given to on.state: 'playing', 'paused', 'ended', 'other'.
(function () {
  'use strict';
  window.makePlayer = function (firstId, on) {
    var yt = null, ytReady = false, file = null, current = null, waiting = null;
    var frame = document.getElementById('frame');

    function useFile() {
      if (!file) {
        file = document.createElement('video');
        file.setAttribute('playsinline', '');
        file.setAttribute('controlslist', 'nodownload noremoteplayback');
        file.onplaying = function () { if (isFile()) on.state('playing'); };
        file.onpause = function () { if (isFile() && !file.ended) on.state('paused'); };
        file.onended = function () { if (isFile()) on.state('ended'); };
        file.onerror = function () { if (isFile()) on.error(); };
        frame.appendChild(file);
      }
      return file;
    }
    function isFile() { return !!(current && current.src === 'file'); }
    function startFile(at) {
      var f = useFile(); f.src = current.file;
      if (at) f.onloadedmetadata = function () { f.currentTime = at; f.onloadedmetadata = null; };
      var p = f.play(); if (p && p.catch) p.catch(function () { on.blocked(); });
    }

    var api = {
      ready: function () { return isFile() || ytReady; },
      load: function (video, at) {  // false: YouTube is still loading, and the video starts when it is ready
        current = video;
        if (file) file.hidden = !isFile();
        if (isFile()) { if (ytReady) yt.stopVideo(); startFile(at); return true; }
        if (file) file.pause();
        if (!ytReady) { waiting = [video, at]; return false; }
        yt.loadVideoById({ videoId: video.id, startSeconds: at || 0 });
        return true;
      },
      play: function () { if (isFile()) file.play(); else if (ytReady) yt.playVideo(); },
      pause: function () { if (isFile()) file.pause(); else if (ytReady) yt.pauseVideo(); },
      stop: function () { waiting = null; if (file) file.pause(); if (ytReady) yt.stopVideo(); },
      time: function () { return (isFile() ? file.currentTime : ytReady && yt.getCurrentTime ? yt.getCurrentTime() : 0) || 0; },
      duration: function () { return (isFile() ? file.duration : ytReady && yt.getDuration ? yt.getDuration() : 0) || 0; }
    };

    // YouTube shows captions when the viewer's account or device had them on. There is no official setting to force them off.
    function captionsOff() {
      try { yt.unloadModule('captions'); } catch (e) {}
      try { yt.setOption('captions', 'track', {}); } catch (e) {}
    }

    window.onYouTubeIframeAPIReady = function () {
      yt = new window.YT.Player('player', {
        width: '100%', height: '100%', videoId: firstId,
        // YouTube's own buttons, keys and full-screen button are off. Our buttons do the same job.
        playerVars: { controls: 0, disablekb: 1, fs: 0, rel: 0, playsinline: 1, iv_load_policy: 3, hl: 'ar', origin: location.origin },
        events: {
          onReady: function () {
            ytReady = true;
            if (waiting) { var w = waiting; waiting = null; api.load(w[0], w[1]); on.ready(); }
          },
          onStateChange: function (e) {
            if (isFile()) return;
            var S = window.YT.PlayerState;
            if (e.data === S.PLAYING) captionsOff();
            on.state(e.data === S.PLAYING ? 'playing' : e.data === S.PAUSED ? 'paused' : e.data === S.ENDED ? 'ended' : 'other');
          },
          onApiChange: captionsOff,  // the captions part of the player has just loaded
          onError: function () { if (!isFile()) on.error(); },
          onAutoplayBlocked: function () { if (!isFile()) on.blocked(); }
        }
      });
    };
    var s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = function () { on.offline(); };
    document.head.appendChild(s);
    return api;
  };
})();
