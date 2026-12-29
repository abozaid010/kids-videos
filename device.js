// Decides if this is a TV. Runs in <head>, so the right layout shows at once.
// Add ?tv=1 or ?tv=0 to the address to choose by hand; the choice is remembered.
(function () {
  'use strict';
  var chosen = /[?&]tv=([01])/.exec(location.search), ua = navigator.userAgent, tv;
  try {
    if (chosen) localStorage.setItem('tv-mode', chosen[1]);
    tv = localStorage.getItem('tv-mode');
  } catch (e) {}
  if (chosen) tv = chosen[1];
  if (tv !== '1' && tv !== '0') {
    var noPointer = !navigator.maxTouchPoints && window.matchMedia && matchMedia('(any-pointer: none)').matches;
    tv = /Web0S|webOS\.TV|NetCast|SMART-?TV|HbbTV|VIDAA|BRAVIA|GoogleTV|MiTV|MIBOX|CrKey|Chromecast|Viera|AQUOS|TV ?Bro/i.test(ua) ||
      /\bTV\b|Tizen|; AFT[A-Z]/.test(ua) || noPointer ? '1' : '0';
  }
  window.IS_TV = tv === '1';
  if (window.IS_TV) document.documentElement.className = 'tv';
})();
