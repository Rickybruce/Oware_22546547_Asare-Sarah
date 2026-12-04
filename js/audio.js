/* ============================================================================
   audio.js  -  sound effects made with the Web Audio API.
   No sound files needed: the wooden "tok" of a seed is built from a short
   burst of filtered noise plus a low thump.
   ========================================================================== */
(function (root) {
  'use strict';
  var ctx = null, noiseBuf = null;

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    // one shared buffer of white noise
    noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.08), ctx.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    return ctx;
  }

  function tone(freq, start, dur, type, vol) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, start);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(vol || 0.15, start + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(start); o.stop(start + dur + 0.02);
  }

  var Sfx = {
    enabled: true,
    unlock: function () { init(); },

    /** wooden click when a seed lands */
    click: function (volume) {
      if (!Sfx.enabled || !init()) return;
      var t = ctx.currentTime, v = volume || 1;
      var src = ctx.createBufferSource(); src.buffer = noiseBuf;
      src.playbackRate.value = 0.9 + Math.random() * 0.4;
      var bp = ctx.createBiquadFilter(); bp.type = 'bandpass';
      bp.frequency.value = 900 + Math.random() * 900; bp.Q.value = 3;
      var g = ctx.createGain(); g.gain.setValueAtTime(0.55 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      src.connect(bp); bp.connect(g); g.connect(ctx.destination); src.start(t);
      tone(150 + Math.random() * 60, t, 0.07, 'sine', 0.18 * v);
    },
    /** softer scoop when the hand lifts the seeds */
    pick: function () { if (!Sfx.enabled || !init()) return; var t = ctx.currentTime; tone(240, t, 0.12, 'triangle', 0.1); tone(180, t + 0.05, 0.12, 'triangle', 0.08); },
    /** a bright two-note chime for a capture */
    capture: function () { if (!Sfx.enabled || !init()) return; var t = ctx.currentTime; tone(659, t, 0.25, 'triangle', 0.16); tone(880, t + 0.11, 0.35, 'triangle', 0.16); },
    /** a low buzz for an illegal move */
    error: function () { if (!Sfx.enabled || !init()) return; var t = ctx.currentTime; tone(110, t, 0.18, 'square', 0.07); },
    /** little fanfare for the winner */
    win: function () {
      if (!Sfx.enabled || !init()) return; var t = ctx.currentTime;
      [523, 659, 784, 1047].forEach(function (f, i) { tone(f, t + i * 0.14, 0.4, 'triangle', 0.15); });
    },
    hint: function () { if (!Sfx.enabled || !init()) return; var t = ctx.currentTime; tone(740, t, 0.15, 'sine', 0.1); }
  };
  root.OwareSound = Sfx;
})(window);
