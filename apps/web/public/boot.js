/* Vichitra Ink: sets the theme before first paint (external file: CSP script-src 'self').
   Order: route-forced theme > visitor's session choice > cached theme mode > daily skin.
   The daily formula mirrors istDayIndex()/dailyTheme() in @vichitra/shared (tested). */
(function (d) {
  var T = ['agni', 'chandra', 'kaal'];
  var C = { agni: '#0F0805', chandra: '#0A0E1C', kaal: '#060505' };
  var r = d.documentElement;
  var t = r.getAttribute('data-force-theme') || location.pathname.split('/')[1];
  var m;
  if (T.indexOf(t) < 0) {
    try {
      t = sessionStorage.getItem('vi:theme');
    } catch (e) {}
  }
  if (T.indexOf(t) < 0) {
    try {
      m = JSON.parse(localStorage.getItem('vi:theme-mode'));
    } catch (e) {}
    t =
      m && m.mode === 'fixed' && T.indexOf(m.fixed) > -1
        ? m.fixed
        : T[Math.floor((Date.now() + 19800000) / 86400000) % 3];
  }
  r.setAttribute('data-theme', t);
  m = d.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', C[t]);
})(document);
