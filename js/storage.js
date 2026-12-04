/* ============================================================================
   storage.js  -  remembers settings, wins and match history in the browser
   (localStorage). Nothing is sent anywhere: it all stays on this device.
   ========================================================================== */
(function (root) {
  'use strict';
  var KEY_SETTINGS = 'oware.settings.v1';
  var KEY_STATS = 'oware.stats.v1';

  function read(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode etc. */ }
  }

  var Store = {
    loadSettings: function (defaults) { return Object.assign({}, defaults, read(KEY_SETTINGS, {})); },
    saveSettings: function (s) { write(KEY_SETTINGS, s); },

    /** { chars: { kwabena: {w,l,d} }, history: [ {date, p0, p1, s0, s1, winner} ] } */
    loadStats: function () {
      var s = read(KEY_STATS, null);
      return (s && s.chars && s.history) ? s : { chars: {}, history: [] };
    },
    recordMatch: function (m) {
      var st = Store.loadStats();
      [m.p0, m.p1].forEach(function (p) { if (!st.chars[p.ch]) st.chars[p.ch] = { w: 0, l: 0, d: 0 }; });
      if (m.winner === null) { st.chars[m.p0.ch].d++; st.chars[m.p1.ch].d++; }
      else {
        var win = m.winner === 0 ? m.p0 : m.p1, lose = m.winner === 0 ? m.p1 : m.p0;
        st.chars[win.ch].w++; st.chars[lose.ch].l++;
      }
      st.history.unshift({ date: new Date().toISOString(), p0: m.p0, p1: m.p1, s0: m.s0, s1: m.s1, winner: m.winner, mode: m.mode });
      st.history = st.history.slice(0, 10);   // keep the last 10 matches
      write(KEY_STATS, st);
    },
    resetStats: function () { write(KEY_STATS, { chars: {}, history: [] }); }
  };
  root.OwareStore = Store;
})(window);
