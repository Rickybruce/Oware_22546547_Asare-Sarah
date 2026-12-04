/* ============================================================================
   characters.js  -  the six playable characters, drawn in code as SVG.

   Every character is original: an African anime-inspired bust with big
   expressive eyes, drawn from a few simple shapes. Outfits borrow from
   Ghanaian dress: kente cloth, fugu smocks, geles (headwraps), wax prints.

   TO ADD YOUR OWN CHARACTER
   1. Copy one object in CHARACTERS and give it a new id, name and colours.
   2. Pick a `style` (chief, queen, griot, student, fisher, grandma) or write
      a new style in the `STYLES` section below.
   ========================================================================== */
(function (root) {
  'use strict';

  var CHARACTERS = [
    { id: 'kwabena', name: 'Kwabena', role: 'Village Chief', style: 'chief',
      skin: '#6b4430', shade: '#4d3022', hair: '#d8d8d8', brow: '#8a8a8a', sleeve: '#f3ead2', accent: '#e0b030',
      win: 'A chief counts the seeds, not the days. Well played!' },
    { id: 'esi', name: 'Esi Adowa', role: 'Market Queen', style: 'queen',
      skin: '#8a5636', shade: '#68402a', hair: '#1a1210', brow: '#2a1b14', sleeve: '#f28c28', accent: '#c2185b',
      win: 'Business is business, and today the market is mine!' },
    { id: 'tersiaki', name: 'Tersiaki', role: 'Young Griot', style: 'griot',
      skin: '#7a4a2e', shade: '#5a3622', hair: '#15100d', brow: '#15100d', sleeve: '#27408b', accent: '#d9481f',
      win: 'Let the drums tell it: that was my game!' },
    { id: 'ama', name: 'Ama', role: 'Student', style: 'student',
      skin: '#a0673f', shade: '#7c4d2e', hair: '#1a1210', brow: '#241812', sleeve: '#1f7a4d', accent: '#2a4d8f',
      win: 'Practice pays off. Let\'s go again!' },
    { id: 'kojo', name: 'Kojo', role: 'Fisherman', style: 'fisher',
      skin: '#46301f', shade: '#33221a', hair: '#0f0a07', brow: '#0f0a07', sleeve: '#f1f1ec', accent: '#1d3557',
      win: 'Patience wins the catch. Got you!' },
    { id: 'akosua', name: 'Akosua', role: 'Storyteller', style: 'grandma',
      skin: '#6d4630', shade: '#4f3322', hair: '#ebebeb', brow: '#8d8d8d', sleeve: '#5b2a86', accent: '#c9a227',
      win: 'Sit down, child. Let me tell you how I won.' }
  ];

  var uid = 0;
  function byId(id) { return CHARACTERS.filter(function (c) { return c.id === id; })[0] || CHARACTERS[0]; }

  /* ---------------- face parts (shared by every character) ---------------- */
  function eyes(ch, mood) {
    if (mood === 'happy') {
      return '<g fill="none" stroke="#1b110c" stroke-width="3.4" stroke-linecap="round">' +
        '<path d="M68 100 Q80 84 92 100"/><path d="M108 100 Q120 84 132 100"/></g>';
    }
    var lx = mood === 'think' ? 3 : 0, ly = mood === 'think' ? -3 : 0, y = 96;
    function eye(cx) {
      return '<ellipse cx="' + cx + '" cy="' + y + '" rx="12" ry="14" fill="#fff"/>' +
        '<ellipse cx="' + (cx + lx) + '" cy="' + (y + ly + 1) + '" rx="9" ry="11.5" fill="#3a2418"/>' +
        '<ellipse cx="' + (cx + lx) + '" cy="' + (y + ly + 2) + '" rx="5" ry="7" fill="#0d0705"/>' +
        '<circle cx="' + (cx + lx - 3.5) + '" cy="' + (y + ly - 4) + '" r="3.6" fill="#fff"/>' +
        '<circle cx="' + (cx + lx + 3.5) + '" cy="' + (y + ly + 5) + '" r="1.6" fill="#fff" opacity=".85"/>' +
        '<path d="M' + (cx - 13) + ' ' + (y - 6) + ' Q' + cx + ' ' + (y - 19) + ' ' + (cx + 13) + ' ' + (y - 6) +
        '" fill="none" stroke="#120a07" stroke-width="3.4" stroke-linecap="round"/>';
    }
    var tear = mood === 'sad'
      ? '<path d="M71 110 Q68 118 72 121 Q76 118 73 110Z" fill="#9fd4ff" opacity=".85"/>' : '';
    var delay = -(Math.random() * 4).toFixed(2);
    return '<g class="eyes" style="animation-delay:' + delay + 's">' + eye(80) + eye(120) + '</g>' + tear;
  }

  function brows(ch, mood) {
    var l, r;
    if (mood === 'sad') { l = 'M67 79 Q78 75 91 68'; r = 'M109 68 Q122 75 133 79'; }
    else if (mood === 'think') { l = 'M68 76 Q80 70 92 75'; r = 'M108 70 Q121 61 132 69'; }
    else if (mood === 'happy') { l = 'M68 76 Q80 67 92 73'; r = 'M108 73 Q120 67 132 76'; }
    else { l = 'M68 77 Q80 71 92 76'; r = 'M108 76 Q120 71 132 77'; }
    return '<g fill="none" stroke="' + ch.brow + '" stroke-width="3.8" stroke-linecap="round"><path d="' + l + '"/><path d="' + r + '"/></g>';
  }

  function mouth(mood) {
    if (mood === 'happy') {
      return '<path d="M86 117 Q100 140 114 117 Q100 124 86 117Z" fill="#7a1f27"/>' +
        '<path d="M90 119 Q100 124 110 119 Q100 127 90 119Z" fill="#fff"/>' +
        '<ellipse cx="100" cy="130" rx="6" ry="3" fill="#d9636e"/>';
    }
    if (mood === 'sad') return '<path d="M91 128 Q100 120 109 128" fill="none" stroke="#5f2424" stroke-width="3.2" stroke-linecap="round"/>';
    if (mood === 'think') return '<ellipse cx="104" cy="124" rx="3.4" ry="4.2" fill="#5f2424"/>';
    return '<path d="M90 122 Q100 130 110 122" fill="none" stroke="#5f2424" stroke-width="3.2" stroke-linecap="round"/>';
  }

  /* ---------------- per-character looks ---------------- */
  var SH = 'M14 220 C14 176 50 158 88 152 L112 152 C150 158 186 176 186 220 Z';   // shoulders

  /** each style returns { defs, back, outfit, front } (SVG strings) */
  var STYLES = {
    chief: function (ch, id) {
      var kente = ['#e0b030', '#1e7a3c', '#b3261e', '#17110d'], bands = '';
      for (var i = 0; i < 11; i++) bands += '<rect x="' + (14 + i * 17.2) + '" y="164" width="17.3" height="60" fill="' + kente[i % 4] + '"/>';
      return {
        defs: '<clipPath id="sh' + id + '"><path d="' + SH + '"/></clipPath>',
        back: '',
        outfit: '<g clip-path="url(#sh' + id + ')"><rect x="0" y="140" width="200" height="90" fill="#f3ead2"/>' + bands +
          '<path d="M14 182H186M14 200H186" stroke="#000" stroke-opacity=".28" stroke-width="2"/>' +
          '<path d="M84 152 L100 172 L116 152Z" fill="' + ch.shade + '"/></g>' + adinkra(100, 192, '#e6b422'),
        front:
          // beard
          '<path d="M58 106 C60 138 80 152 100 152 C120 152 140 138 142 106 C136 128 118 138 100 138 C82 138 64 128 58 106Z" fill="' + ch.hair + '"/>' +
          // chief's cap
          '<path d="M52 76 C50 38 78 24 100 24 C122 24 150 38 148 76 C132 62 68 62 52 76Z" fill="#e0b030"/>' +
          '<path d="M52 74 C70 62 130 62 148 74 L148 82 C130 69 70 69 52 82Z" fill="#b3261e"/>' +
          '<path d="M52 82 C70 69 130 69 148 82 L148 86 C130 74 70 74 52 86Z" fill="#1e7a3c"/>' +
          '<circle cx="100" cy="26" r="5" fill="#b3261e"/>'
      };
    },
    queen: function (ch, id) {
      return {
        defs: '<clipPath id="sh' + id + '"><path d="' + SH + '"/></clipPath>' +
          '<pattern id="wx' + id + '" width="24" height="24" patternUnits="userSpaceOnUse">' +
          '<circle cx="12" cy="12" r="7" fill="none" stroke="#7a1f5c" stroke-width="3"/><circle cx="12" cy="12" r="2.4" fill="#7a1f5c"/>' +
          '<circle cx="0" cy="0" r="3" fill="#fff3c4"/><circle cx="24" cy="24" r="3" fill="#fff3c4"/></pattern>',
        back:
          '<path d="M30 80 C8 34 50 2 92 10 C120 -4 172 12 168 58 C166 70 158 78 150 84 C140 62 124 52 100 52 C76 52 56 62 46 84Z" fill="#c2185b"/>' +
          '<path d="M44 70 C66 28 124 24 156 64" fill="none" stroke="#7d0e3a" stroke-opacity=".55" stroke-width="3"/>' +
          '<path d="M40 56 C60 20 128 14 164 46" fill="none" stroke="#ff7aa8" stroke-opacity=".5" stroke-width="2.5"/>' +
          '<path d="M150 14 C186 8 196 42 170 58 C176 36 166 22 150 14Z" fill="#a0134a"/>',
        outfit: '<g clip-path="url(#sh' + id + ')"><rect x="0" y="140" width="200" height="90" fill="#f28c28"/>' +
          '<rect x="0" y="140" width="200" height="90" fill="url(#wx' + id + ')"/></g>' +
          '<path d="M70 160 Q100 186 130 160" fill="none" stroke="#f2c14e" stroke-width="6" stroke-dasharray="1 9" stroke-linecap="round"/>',
        front:
          '<path d="M50 78 C62 58 138 58 150 78 C140 68 60 68 50 78Z" fill="#8f0f44"/>' +
          '<circle cx="54" cy="112" r="5" fill="#f2c14e"/><circle cx="146" cy="112" r="5" fill="#f2c14e"/>' +
          '<circle cx="54" cy="122" r="3" fill="#f2c14e"/><circle cx="146" cy="122" r="3" fill="#f2c14e"/>'
      };
    },
    griot: function (ch, id) {
      var stripes = '';
      for (var i = 0; i < 18; i++) stripes += '<rect x="' + (14 + i * 10) + '" y="150" width="10" height="80" fill="' + (i % 2 ? '#1d2f6b' : '#27408b') + '"/>';
      return {
        defs: '<clipPath id="sh' + id + '"><path d="' + SH + '"/></clipPath>',
        back: '',
        outfit: '<g clip-path="url(#sh' + id + ')">' + stripes + '</g>' +
          '<path d="M84 154 L100 178 L116 154" fill="none" stroke="#e0a13a" stroke-width="3" stroke-dasharray="4 3"/>' +
          '<rect x="126" y="180" width="26" height="22" fill="none" stroke="#e0a13a" stroke-width="2.4" stroke-dasharray="3 2"/>' +
          '<path d="M72 160 Q100 190 128 160" fill="none" stroke="#b3261e" stroke-width="5" stroke-dasharray="1 8" stroke-linecap="round"/>',
        front:
          '<path d="M53 82 C48 40 78 26 100 26 C124 26 152 40 147 82 C140 62 128 52 100 52 C72 52 60 62 53 82Z" fill="' + ch.hair + '"/>' +
          '<path d="M52 72 C70 56 130 56 148 72 L148 80 C130 64 70 64 52 80Z" fill="#d9481f"/>' +
          '<circle cx="70" cy="66" r="3.6" fill="#fff"/><circle cx="85" cy="61" r="3.6" fill="#fff"/><circle cx="100" cy="59" r="3.6" fill="#fff"/>' +
          '<circle cx="115" cy="61" r="3.6" fill="#fff"/><circle cx="130" cy="66" r="3.6" fill="#fff"/>'
      };
    },
    student: function (ch, id) {
      return {
        defs: '<clipPath id="sh' + id + '"><path d="' + SH + '"/></clipPath>',
        back: '<circle cx="56" cy="46" r="23" fill="' + ch.hair + '"/><circle cx="144" cy="46" r="23" fill="' + ch.hair + '"/>',
        outfit: '<g clip-path="url(#sh' + id + ')"><rect x="0" y="140" width="200" height="90" fill="#f7f4ea"/>' +
          '<path d="M0 220 L0 160 L88 152 L100 190 L82 220Z" fill="#1f7a4d"/><path d="M200 220 L200 160 L112 152 L100 190 L118 220Z" fill="#1f7a4d"/></g>' +
          '<path d="M95 160 L105 160 L109 196 L100 208 L91 196Z" fill="#b3261e"/>' +
          '<circle cx="44" cy="190" r="7" fill="#e6b422"/><circle cx="44" cy="190" r="3" fill="#1f7a4d"/>',
        front:
          '<path d="M52 84 C46 42 76 28 100 28 C126 28 154 42 148 84 C142 62 126 52 100 52 C74 52 58 62 52 84Z" fill="' + ch.hair + '"/>' +
          '<path d="M58 66 C80 74 110 60 128 52 C112 50 74 52 58 66Z" fill="' + ch.hair + '"/>' +
          '<circle cx="56" cy="62" r="4" fill="#e6b422"/><circle cx="144" cy="62" r="4" fill="#e6b422"/>' +
          '<g fill="rgba(255,255,255,.1)" stroke="#2a4d8f" stroke-width="3"><circle cx="80" cy="96" r="16"/><circle cx="120" cy="96" r="16"/></g>' +
          '<path d="M96 94 Q100 91 104 94" fill="none" stroke="#2a4d8f" stroke-width="3"/>'
      };
    },
    fisher: function (ch, id) {
      var bands = '';
      for (var i = 0; i < 8; i++) bands += '<rect x="0" y="' + (158 + i * 14) + '" width="200" height="7" fill="#1d3557"/>';
      return {
        defs: '<clipPath id="sh' + id + '"><path d="' + SH + '"/></clipPath>',
        back: '',
        outfit: '<g clip-path="url(#sh' + id + ')"><rect x="0" y="140" width="200" height="90" fill="#f1f1ec"/>' + bands + '</g>' +
          '<path d="M84 152 Q100 168 116 152" fill="' + ch.shade + '"/>',
        front:
          '<path d="M50 80 C48 38 76 24 100 24 C124 24 152 38 150 80 C132 70 68 70 50 80Z" fill="#1d3557"/>' +
          '<path d="M46 72 C68 64 132 64 154 72 L156 90 C132 80 68 80 44 90Z" fill="#2f5a8c"/>' +
          '<path d="M52 76 L50 88 M64 72 L62 85 M76 70 L75 83 M88 69 L87 82 M100 68 L100 81 M112 69 L113 82 M124 70 L125 83 M136 72 L138 85 M148 76 L150 88" stroke="#1d3557" stroke-opacity=".5" stroke-width="2"/>' +
          '<path d="M64 124 Q100 140 136 124" fill="none" stroke="' + ch.hair + '" stroke-opacity=".35" stroke-width="3" stroke-dasharray="1 4"/>'
      };
    },
    grandma: function (ch, id) {
      return {
        defs: '<clipPath id="sh' + id + '"><path d="' + SH + '"/></clipPath>',
        back: '<circle cx="100" cy="46" r="44" fill="' + ch.hair + '"/><circle cx="58" cy="64" r="28" fill="' + ch.hair + '"/><circle cx="142" cy="64" r="28" fill="' + ch.hair + '"/>' +
          '<circle cx="100" cy="46" r="44" fill="none" stroke="#b7b7b7" stroke-width="2"/>',
        outfit: '<g clip-path="url(#sh' + id + ')"><rect x="0" y="140" width="200" height="90" fill="#5b2a86"/>' +
          '<path d="M60 152 L100 200 L140 152 L150 160 L100 220 L50 160Z" fill="#c9a227"/>' +
          '<path d="M14 190 Q100 170 186 190" fill="none" stroke="#c9a227" stroke-width="3" stroke-dasharray="2 7" stroke-linecap="round"/></g>' + adinkra(100, 206, '#f3d56a'),
        front:
          '<path d="M54 80 C58 52 142 52 146 80 C132 64 68 64 54 80Z" fill="' + ch.hair + '"/>' +
          '<g fill="rgba(255,255,255,.1)" stroke="#c9a227" stroke-width="3"><circle cx="80" cy="96" r="16"/><circle cx="120" cy="96" r="16"/></g>' +
          '<path d="M96 94 Q100 91 104 94" fill="none" stroke="#c9a227" stroke-width="3"/>' +
          '<path d="M62 112 q-3 4 -1 8 M138 112 q3 4 1 8 M88 126 q-4 -2 -5 -7 M112 126 q4 -2 5 -7" fill="none" stroke="' + ch.shade + '" stroke-width="2" stroke-linecap="round"/>' +
          '<circle cx="55" cy="112" r="4" fill="#f4efe0"/><circle cx="145" cy="112" r="4" fill="#f4efe0"/>'
      };
    }
  };

  /** a tiny Adinkra-inspired emblem (circle + cross) */
  function adinkra(x, y, color) {
    return '<g transform="translate(' + x + ' ' + y + ')" stroke="' + color + '" fill="none" stroke-width="2.4" stroke-linecap="round">' +
      '<circle r="9"/><path d="M-9 0H9M0 -9V9"/><circle r="2.6" fill="' + color + '"/></g>';
  }

  /**
   * Draw a character. mood = 'idle' | 'think' | 'happy' | 'sad'
   * Returns an SVG string (viewBox 200 x 220).
   */
  function avatarSVG(ch, mood) {
    mood = mood || 'idle';
    var id = 'a' + (++uid);
    var st = STYLES[ch.style](ch, id);
    return '<svg viewBox="0 0 200 220" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + ch.name + ', ' + ch.role + '">' +
      '<defs>' + st.defs +
      '<linearGradient id="sk' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + ch.skin + '"/><stop offset="1" stop-color="' + ch.shade + '"/></linearGradient>' +
      '</defs>' +
      st.back +
      '<path d="' + SH + '" fill="' + ch.sleeve + '"/>' +
      st.outfit +
      '<rect x="87" y="124" width="26" height="40" rx="8" fill="' + ch.shade + '"/>' +
      '<path d="M56 86 C56 52 76 38 100 38 C124 38 144 52 144 86 C144 114 126 144 100 146 C74 144 56 114 56 86Z" fill="url(#sk' + id + ')"/>' +
      '<ellipse cx="53" cy="100" rx="6" ry="10" fill="' + ch.skin + '"/><ellipse cx="147" cy="100" rx="6" ry="10" fill="' + ch.skin + '"/>' +
      '<ellipse cx="68" cy="113" rx="9" ry="5" fill="#d94a4a" opacity=".22"/><ellipse cx="132" cy="113" rx="9" ry="5" fill="#d94a4a" opacity=".22"/>' +
      brows(ch, mood) + eyes(ch, mood) +
      '<path d="M99 106 Q95 113 101 114" fill="none" stroke="' + ch.shade + '" stroke-width="2.6" stroke-linecap="round"/>' +
      mouth(mood) + st.front + '</svg>';
  }

  root.OwareCharacters = { list: CHARACTERS, byId: byId, avatarSVG: avatarSVG };
})(window);
