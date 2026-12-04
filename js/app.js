/* ============================================================================
   app.js  -  the game you see and touch: screens, board, animation, hands,
   characters, hints, tutorial and scoreboard.

   It talks to the rules through window.OwareEngine (engine.js) and never
   changes the rules itself. Read it top to bottom:

     1. Settings & small helpers
     2. SeedBox      - draws a pile of pebbles inside a pit or tray
     3. Stage        - builds the board, avatars, trays and the arms
     4. Arms         - the hands that scoop and sow the seeds
     5. Playing a move (animation) and captures
     6. HUD, turns, computer player, hints, undo
     7. Modals: how to play, scoreboard, winner
     8. Setup screen and tutorial
   ========================================================================== */
(function () {
  'use strict';

  var E = window.OwareEngine, AI = window.OwareAI, CH = window.OwareCharacters,
      Store = window.OwareStore, Sfx = window.OwareSound, ON = window.OwareOnline;

  /* ===================== 1. SETTINGS & HELPERS ===================== */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function el(tag, cls, parent) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (parent) parent.appendChild(n);
    return n;
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  var ABORT = { aborted: true };   // thrown to stop an animation when the game is restarted

  var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var Settings = Store.loadSettings({ sound: true, speed: 'normal', numbers: true, theme: 'kente', skip: reduced, rules: E.DEFAULT_RULES });
  if (E.RULES.indexOf(Settings.rules) === -1) Settings.rules = E.DEFAULT_RULES;
  var RULE_NAMES = { relay: 'Traditional relay', abapa: 'Abapa' };
  var SPEED = { slow: 1.7, normal: 1, fast: 0.5 };
  var THEMES = ['kente', 'classic', 'ebony'];

  /* ---- positions on the 1100 x 760 stage ---- */
  var STAGE_W = 1100, STAGE_H = 760, BOARD = { x: 100, y: 222 }, CENTER_X = 550;
  var TRAY_POS = [{ x: 40, y: 588 }, { x: 790, y: 22 }];   // top-left corner of each capture tray
  var SHOULDER_Y = [714, 170];                              // where each character's arm starts
  /** centre of pit i (0-5 bottom row left->right, 6-11 top row right->left) */
  function pitCenter(i) {
    var col = i < 6 ? i : 11 - i;
    return { x: BOARD.x + 75 + 150 * col, y: BOARD.y + (i < 6 ? 229 : 71) };
  }
  function trayCenter(p) { return { x: TRAY_POS[p].x + 135, y: TRAY_POS[p].y + 82 }; }

  /* ===================== 2. SEEDBOX ===================== */
  // A SeedBox keeps a pile of pebble elements inside a container and arranges
  // them in a natural-looking spiral ("sunflower" pattern) so they never sit in a grid.
  function jitter(k) {
    function r(a) { var v = Math.sin((k + 1) * a) * 43758.5453; return v - Math.floor(v); }
    return { x: (r(12.9898) - 0.5) * 6, y: (r(78.233) - 0.5) * 6, rot: r(39.346) * 360, sx: 0.86 + r(11.135) * 0.28, t: Math.floor(r(53.21) * 4) };
  }
  function SeedBox(root, opt, salt) {
    this.root = root; this.salt = (salt || 0) * 37;
    this.o = Object.assign({ c: 14, max: 44, xs: 1, ys: 1 }, opt || {});
    this.seeds = [];
  }
  /** offset (from the box centre) of seed number k when there are n seeds in total */
  SeedBox.prototype.pos = function (k, n) {
    var c = Math.min(this.o.c, this.o.max / Math.sqrt(Math.max(n, 1)));
    var rad = c * Math.sqrt(k + 0.7), a = k * 2.399963, j = jitter(k + this.salt);
    return { x: Math.cos(a) * rad * this.o.xs + j.x, y: Math.sin(a) * rad * this.o.ys + j.y, j: j };
  };
  /** where the NEXT seed will rest (so a flying seed can land exactly there) */
  SeedBox.prototype.nextSlot = function () { var n = this.seeds.length; var p = this.pos(n, n + 1); return { x: p.x, y: p.y }; };
  SeedBox.prototype.set = function (n) {
    while (this.seeds.length < n) {
      var s = document.createElement('i'); s.className = 'seed';
      s.dataset.t = jitter(this.seeds.length + this.salt).t;
      this.root.appendChild(s); this.seeds.push(s);
    }
    while (this.seeds.length > n) this.seeds.pop().remove();
    this.layout();
  };
  SeedBox.prototype.layout = function () {
    var n = this.seeds.length, self = this;
    this.seeds.forEach(function (s, k) {
      var p = self.pos(k, n);
      s.style.transform = 'translate(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px) rotate(' + p.j.rot.toFixed(0) + 'deg) scaleX(' + p.j.sx.toFixed(2) + ')';
      s.style.zIndex = Math.round(p.y + 100);
    });
  };

  /* ===================== 3. STAGE ===================== */
  var els = { stage: null, pit: [], box: [], num: [], tray: [], trayBox: [], trayNum: [], avatar: [], plate: [], fly: null, arms: null };
  var G = {
    mode: 'pvp', level: 'normal', rules: E.DEFAULT_RULES, config: null, note: '', mismatches: 0,
    players: [{ ch: 'kwabena', name: 'Kwabena' }, { ch: 'esi', name: 'Esi Adowa' }],
    me: 0, conn: null, state: null, undo: [], busy: false, thinking: false, over: false, token: 0,
    display: [], tray: [0, 0], mood: ['idle', 'idle'], moodTimer: [0, 0], hintPit: null, hintTimer: 0
  };

  function buildStage() {
    var st = $('#stage'); els.stage = st; st.innerHTML = '';
    el('div', 'floor', st);
    els.plate[1] = el('div', 'plate north', st);
    els.plate[0] = el('div', 'plate south', st);
    els.avatar[1] = el('div', 'avatar north', st);
    els.avatar[0] = el('div', 'avatar south', st);

    [0, 1].forEach(function (p) {
      var t = el('div', 'tray', st);
      t.style.left = TRAY_POS[p].x + 'px'; t.style.top = TRAY_POS[p].y + 'px';
      el('div', 'tlabel', t).textContent = 'Captured';
      el('div', 'well', t);
      els.trayBox[p] = new SeedBox(el('div', 'seedbox', t), { c: 11, max: 56, xs: 1.9, ys: 0.85 }, 20 + p);
      els.trayNum[p] = el('div', 'count', t);
      els.tray[p] = t;
    });

    var board = el('div', 'board', st);
    el('div', 'half top', board); el('div', 'half bottom', board);
    el('div', 'hinge h1', board); el('div', 'hinge h2', board);
    for (var i = 0; i < 12; i++) (function (i) {
      var b = el('button', 'pit', board); b.type = 'button'; b.dataset.pit = i;
      var c = pitCenter(i);
      b.style.left = (c.x - BOARD.x - 58) + 'px'; b.style.top = (c.y - BOARD.y - 58) + 'px';
      els.box[i] = new SeedBox(el('div', 'seedbox', b), { c: 14, max: 44 }, i);
      els.num[i] = el('span', 'num', b);
      b.addEventListener('click', function () { onPitClick(i); });
      els.pit[i] = b;
    })(i);

    els.fly = el('div', null, st); els.fly.id = 'flyLayer';
    buildArms(st);

    // arrow keys move between your pits
    st.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (!G.state) return;
      var order = G.state.turn === 0 ? [0, 1, 2, 3, 4, 5] : [11, 10, 9, 8, 7, 6];
      var cur = order.indexOf(Number(document.activeElement && document.activeElement.dataset.pit));
      var next = cur < 0 ? 0 : clamp(cur + (e.key === 'ArrowRight' ? 1 : -1), 0, 5);
      els.pit[order[next]].focus(); e.preventDefault();
    });
  }

  /* ===================== 4. ARMS (hands that sow) ===================== */
  var Arms = [null, null];
  var HAND =
    '<ellipse rx="17" ry="14" class="h-skin"/>' +
    '<rect x="-16" y="-28" width="7" height="17" rx="3.5" class="h-skin"/><rect x="-8" y="-31" width="7" height="20" rx="3.5" class="h-skin"/>' +
    '<rect x="0" y="-31" width="7" height="20" rx="3.5" class="h-skin"/><rect x="8" y="-28" width="7" height="17" rx="3.5" class="h-skin"/>' +
    '<ellipse cx="-18" cy="-4" rx="5" ry="9" transform="rotate(-28 -18 -4)" class="h-skin"/><g class="held"></g>';
  var HELD_AT = [[-6, -3], [5, -4], [-1, 4], [8, 3], [-9, 5]];

  function buildArms(stage) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'arms'); svg.setAttribute('viewBox', '0 0 ' + STAGE_W + ' ' + STAGE_H);
    var html = '';
    [0, 1].forEach(function (p) {
      html += '<g class="arm" id="arm' + p + '" style="opacity:0">' +
        '<path class="a-skin" fill="none" stroke-width="25" stroke-linecap="round"/>' +
        '<path class="a-sleeve" fill="none" stroke-width="36" stroke-linecap="round"/>' +
        '<g class="hand">' + HAND + '</g>' +
        '<g class="bubble" style="display:none"><circle r="13" fill="#fff6dc" stroke="#6b4423" stroke-width="2"/>' +
        '<text text-anchor="middle" dy="5" font-size="15" font-weight="800" fill="#3b200c"></text></g></g>';
    });
    svg.innerHTML = html;
    stage.appendChild(svg); els.arms = svg;
    [0, 1].forEach(function (p) {
      var g = svg.querySelector('#arm' + p);
      Arms[p] = { g: g, skin: g.querySelector('.a-skin'), sleeve: g.querySelector('.a-sleeve'), hand: g.querySelector('.hand'),
        held: g.querySelector('.held'), bubble: g.querySelector('.bubble'), btxt: g.querySelector('text'),
        pos: { x: CENTER_X, y: SHOULDER_Y[p] } };
      drawArm(p);
    });
  }

  /** draw the arm from the shoulder to wherever the hand is */
  function drawArm(p) {
    var a = Arms[p], pos = a.pos;
    var ax = CENTER_X + clamp((pos.x - CENTER_X) / 60, -1, 1) * 50, ay = SHOULDER_Y[p];
    var len = Math.hypot(pos.x - ax, pos.y - ay), side = pos.x >= CENTER_X ? 1 : -1;
    var cx = (ax + pos.x) / 2 + side * Math.min(70, len * 0.2), cy = (ay + pos.y) / 2;
    a.skin.setAttribute('d', 'M' + ax + ' ' + ay + ' Q' + cx + ' ' + cy + ' ' + pos.x + ' ' + pos.y);
    var t = 0.45, u = 1 - t;
    var q1x = ax + t * (cx - ax), q1y = ay + t * (cy - ay);
    var rx = u * u * ax + 2 * u * t * cx + t * t * pos.x, ry = u * u * ay + 2 * u * t * cy + t * t * pos.y;
    a.sleeve.setAttribute('d', 'M' + ax + ' ' + ay + ' Q' + q1x + ' ' + q1y + ' ' + rx + ' ' + ry);
    a.hand.setAttribute('transform', 'translate(' + pos.x + ' ' + pos.y + ') rotate(' + (p === 0 ? 0 : 180) + ')');
    a.bubble.setAttribute('transform', 'translate(' + (pos.x + 32) + ' ' + (pos.y + (p === 0 ? 20 : -20)) + ')');
  }
  function styleArm(p) {
    var ch = CH.byId(G.players[p].ch);
    Arms[p].g.style.setProperty('--skin', ch.skin);
    Arms[p].g.style.setProperty('--sleeve', ch.sleeve);
  }
  function resetArms() {
    [0, 1].forEach(function (p) {
      Arms[p].pos = { x: CENTER_X, y: SHOULDER_Y[p] }; Arms[p].g.style.opacity = 0; setHeld(p, 0); drawArm(p);
    });
  }
  function setHeld(p, n) {
    var a = Arms[p];
    a.btxt.textContent = n; a.bubble.style.display = n > 0 ? '' : 'none';
    var h = '';
    for (var i = 0; i < Math.min(n, 5); i++) h += '<circle cx="' + HELD_AT[i][0] + '" cy="' + HELD_AT[i][1] + '" r="5.6" fill="#6b5f52" stroke="#3a332b"/>';
    a.held.innerHTML = h;
  }
  function tween(dur, fn) {
    return new Promise(function (resolve) {
      if (dur <= 0) { fn(1); return resolve(); }
      var t0 = performance.now();
      (function frame(now) {
        var t = Math.min(1, (now - t0) / dur);
        fn(easeInOut(t));
        if (t < 1) requestAnimationFrame(frame); else resolve();
      })(t0);
    });
  }
  function moveHand(p, target, dur) {
    var a = Arms[p], from = { x: a.pos.x, y: a.pos.y };
    return tween(dur, function (t) {
      a.pos.x = from.x + (target.x - from.x) * t; a.pos.y = from.y + (target.y - from.y) * t; drawArm(p);
    });
  }
  function handPos(p) { return { x: Arms[p].pos.x, y: Arms[p].pos.y }; }

  /** a pebble that flies in an arc from one point to another. Resolves true when it lands. */
  function flySeed(from, to, dur, delay, size) {
    var s = el('i', 'seed fly', els.fly);
    s.dataset.t = Math.floor(Math.random() * 4);
    s.style.setProperty('--seed', (size || 27) + 'px');
    s.style.left = from.x + 'px'; s.style.top = from.y + 'px';
    var dx = to.x - from.x, dy = to.y - from.y, arc = clamp(Math.hypot(dx, dy) * 0.28, 16, 70);
    var anim = s.animate([
      { transform: 'translate(0,0) scale(1)' },
      { transform: 'translate(' + dx / 2 + 'px,' + (dy / 2 - arc) + 'px) scale(1.2)', offset: 0.5 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(1)' }
    ], { duration: Math.max(dur, 1), delay: delay || 0, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'both' });
    return anim.finished.then(function () { s.remove(); return true; }, function () { return false; });
  }
  function clearFly() { if (els.fly) els.fly.innerHTML = ''; }

  /* ===================== BOARD DISPLAY ===================== */
  function setPit(i, n) {
    G.display[i] = n; els.box[i].set(n); els.num[i].textContent = n;
    els.pit[i].setAttribute('aria-label', 'Pit ' + (i < 6 ? 'bottom ' + (i + 1) : 'top ' + (12 - i)) + ', ' + n + (n === 1 ? ' seed' : ' seeds'));
  }
  function setTray(p, n) {
    G.tray[p] = n; els.trayBox[p].set(n); els.trayNum[p].textContent = n;
    var sc = $('#hud' + p + ' [data-score]'); if (sc) sc.textContent = n;
  }
  function syncBoard(state) {
    for (var i = 0; i < 12; i++) setPit(i, state.pits[i]);
    setTray(0, state.scores[0]); setTray(1, state.scores[1]);
  }

  /* ===================== CHARACTERS ===================== */
  function setMood(p, mood, revertMs) {
    var ch = CH.byId(G.players[p].ch);
    G.mood[p] = mood; els.avatar[p].innerHTML = CH.avatarSVG(ch, mood);
    clearTimeout(G.moodTimer[p]);
    if (revertMs) G.moodTimer[p] = setTimeout(function () { setMood(p, 'idle'); }, revertMs);
  }
  function applyPlayers() {
    [0, 1].forEach(function (p) {
      var ch = CH.byId(G.players[p].ch), hud = $('#hud' + p);
      setMood(p, 'idle');
      els.plate[p].innerHTML = '<b></b><span></span>';
      $('b', els.plate[p]).textContent = G.players[p].name; $('span', els.plate[p]).textContent = ch.role;
      $('[data-name]', hud).textContent = G.players[p].name; $('[data-role]', hud).textContent = ch.role;
      $('[data-mini]', hud).innerHTML = CH.avatarSVG(ch, 'idle');
      styleArm(p);
    });
  }

  /* ===================== 5. PLAYING A MOVE ===================== */
  function guard(tok) { if (tok !== G.token) throw ABORT; }
  function say(t) { var m = $('#msg'); if (m) m.textContent = t; }
  function pname(p) { return G.players[p].name; }
  function humanTurn() {
    if (!G.state || G.over) return false;
    if (G.mode === 'cpu') return G.state.turn === 0 && !G.thinking;
    if (G.mode === 'tutorial') return G.state.turn === 0;
    if (G.mode === 'online') return G.state.turn === G.me && !G.thinking;
    return true;
  }

  function reject(i, why) {
    Sfx.error();
    var p = els.pit[i]; p.classList.remove('shake'); void p.offsetWidth; p.classList.add('shake');
    say(why);
  }

  function onPitClick(i) {
    Sfx.unlock();
    if (!G.state || G.over || G.busy || !humanTurn()) return;
    var st = G.state;
    if (G.mode === 'tutorial' && Tutorial.expect !== null && i !== Tutorial.expect) { reject(i, 'Tap the glowing pit to continue the lesson.'); return; }
    if (E.ownerOf(i) !== st.turn) { reject(i, 'That pit belongs to ' + pname(E.ownerOf(i)) + '. Choose a pit on your own row.'); return; }
    if (st.pits[i] === 0) { reject(i, 'That pit is empty. Choose a pit with seeds.'); return; }
    if (E.legalMoves(st).indexOf(i) === -1) {
      reject(i, st.rules === 'abapa' ? 'Your opponent has no seeds, so you must make a move that gives them some.' : 'You cannot play that pit.');
      return;
    }
    doMove(i);
  }

  async function doMove(pit, remote) {
    if (G.busy || G.over) return;
    var res = E.applyMove(G.state, pit);
    if (!res) return;
    if (G.mode === 'online' && !remote && G.conn) G.conn.send({ t: 'move', pit: pit });   // tell the friend
    var tok = G.token;
    G.busy = true; clearHint();
    G.undo.push(G.state);
    updateHud();
    try {
      await playMove(res, tok);
      checkDisplay(res);
      G.state = res.state;
      if (res.sweep) {   // show the board as it was just before the final sweep
        for (var i = 0; i < 12; i++) setPit(i, res.sweep.pits[i]);
        setTray(0, res.state.scores[0] - res.sweep.gain[0]); setTray(1, res.state.scores[1] - res.sweep.gain[1]);
      } else { syncBoard(res.state); }
      updateHud();
      if (res.state.over) { await finishGame(res, tok); return; }
      G.busy = false;
      if (G.mode === 'tutorial') { Tutorial.afterMove(res); updateHud(); return; }
      updateHud();
      maybeCpu();
    } catch (e) { if (e !== ABORT) { console.error(e); G.busy = false; } }
  }

  /** what the board shows when the move is finished (captured pits are already empty), before any end-of-game sweep */
  function finalBoard(res) {
    return (res.sweep ? res.sweep.pits : res.state.pits).slice();
  }

  /** Development check: after the animation, the board on screen must match the engine. */
  function checkDisplay(res) {
    var want = res.sweep ? res.sweep.pits : res.state.pits;
    for (var i = 0; i < 12; i++) {
      if (G.display[i] !== want[i]) {
        G.mismatches++;
        console.warn('[oware] board on screen does not match the engine', G.display.slice(), want.slice());
        return;
      }
    }
  }

  /** the message shown after a move: what was captured, or why nothing was */
  function moveNote(res) {
    var p = res.player, name = pname(p), total = res.captures.reduce(function (a, c) { return a + c.count; }, 0);
    var seeds = function (n) { return n + (n === 1 ? ' seed' : ' seeds'); };
    if (res.rules === 'relay') {
      var pre = res.capped ? 'The relay ran ' + res.segments.length + ' rounds, so it stops here. ' : '';
      if (total > 0) {
        var np = res.captures.length;
        return pre + name + ' collects ' + seeds(total) + (np > 1 ? ' from ' + np + ' pits that reached four!' : ' from a pit that reached four!');
      }
      return pre + 'The relay stopped in an empty pit. No pit reached four seeds.';
    }
    if (total > 0) return name + ' captures ' + seeds(total) + '!';
    if (res.grandSlam) return 'Grand slam! That would take every seed, so nothing is captured.';
    return '';
  }

  var RELAY_ANIM_ROUNDS = 40;   // longer relays are animated this far, then jump to the end

  /** a pit reached four seeds: it glows, then its seeds fly into the tray of the player who is moving */
  async function collectPit(p, c, m, tok) {
    say(pname(p) + ' made four and collects them!');
    if (G.mood[p] !== 'happy') { setMood(p, 'happy', 2600); setMood(1 - p, 'sad', 2600); }
    els.pit[c.pit].classList.add('glow'); Sfx.capture();
    await sleep(480 * m); guard(tok);
    var n = els.box[c.pit].seeds.length;
    setPit(c.pit, 0);
    var fl = [];
    for (var q = 0; q < n; q++) fl.push(toTray(c.pit, p, 430 * m, q * 60 * m, tok));
    await Promise.all(fl); guard(tok);
    els.pit[c.pit].classList.remove('glow');
  }

  /** sow one segment: scoop `seg.from`, then drop a seed in each pit of `seg.path` */
  async function sowSegment(p, seg, m, tok) {
    setPit(seg.from, 0); setHeld(p, seg.seeds); Sfx.pick();
    await sleep(120 * m); guard(tok);
    var flights = [], held = seg.seeds, fours = {};
    (seg.collects || []).forEach(function (c) { fours[c.at] = c; });   // which drops make a pit reach four
    for (var s = 0; s < seg.path.length; s++) {
      var idx = seg.path[s];
      await moveHand(p, pitCenter(idx), 175 * m); guard(tok);
      held--; setHeld(p, held);
      var slot = els.box[idx].nextSlot(), c = pitCenter(idx);
      flights.push(flySeed(handPos(p), { x: c.x + slot.x, y: c.y + slot.y }, 210 * m).then((function (idx) {
        return function (ok) { if (!ok || tok !== G.token) return; setPit(idx, els.box[idx].seeds.length + 1); Sfx.click(); };
      })(idx)));
      if (fours[s]) {   // this seed made the pit reach four: let it land, then collect before sowing on
        await Promise.all(flights); guard(tok); flights = [];
        await collectPit(p, fours[s], m, tok);
      }
    }
    await Promise.all(flights); guard(tok);   // every seed has landed before the next scoop
  }

  /** the full animation for one move */
  async function playMove(res, tok) {
    var p = res.player, opp = 1 - p, name = pname(p);
    var total = res.captures.reduce(function (a, c) { return a + c.count; }, 0);
    if (Settings.skip) { await instantMove(res, tok); return; }
    var m = SPEED[Settings.speed] || 1, segs = res.segments;

    Arms[p].g.style.opacity = 1;
    await moveHand(p, pitCenter(res.from), 240 * m); guard(tok);
    for (var g = 0; g < segs.length; g++) {
      var mm = m * Math.max(0.35, 1 - g * 0.07);   // long relays speed up a little each round
      if (g > 0) {
        // the hand is already over the last pit: pause, then scoop it again
        say(name + ' keeps sowing… (round ' + (g + 1) + ')');
        await sleep(280 * mm); guard(tok);
      }
      if (g === RELAY_ANIM_ROUNDS) {
        say('The relay goes on for ' + segs.length + ' rounds…');
        var fin = finalBoard(res);
        for (var i = 0; i < 12; i++) setPit(i, fin[i]);
        await moveHand(p, pitCenter(res.last), 300 * m); guard(tok);
        Sfx.click(); await sleep(500 * m); guard(tok);
        break;
      }
      await sowSegment(p, segs[g], mm, tok);
    }
    setHeld(p, 0);
    await sleep(140 * m); guard(tok);

    // captures (Abapa captures after the sowing; relay pits were already collected while sowing)
    var note = moveNote(res);
    if (res.rules === 'relay' && total > 0 && G.mood[p] !== 'happy') { setMood(p, 'happy', 2200); setMood(opp, 'sad', 2200); }
    if (res.rules !== 'relay' && total > 0) {
      say(note);
      setMood(p, 'happy', 2200); setMood(opp, 'sad', 2200);
      for (var k = 0; k < res.captures.length; k++) {
        var cap = res.captures[k];
        els.pit[cap.pit].classList.add('glow'); Sfx.capture();
        await sleep(520 * m); guard(tok);
        var n = els.box[cap.pit].seeds.length;
        setPit(cap.pit, 0);
        var fl = [];
        for (var q = 0; q < n; q++) fl.push(toTray(cap.pit, p, 430 * m, q * 60 * m, tok));
        await Promise.all(fl); guard(tok);
        els.pit[cap.pit].classList.remove('glow');
      }
    } else if (note) {
      say(note);
    }
    G.note = note;
    // hand goes back to rest
    await moveHand(p, { x: CENTER_X, y: SHOULDER_Y[p] }, 280 * m); guard(tok);
    Arms[p].g.style.opacity = 0;
  }

  /** a seed flies from a pit into a capture tray */
  function toTray(pitIdx, p, dur, delay, tok) {
    var tc = trayCenter(p), from = pitCenter(pitIdx);
    // seeds land in the order they were sent, so predict each one's resting place
    var idx = els.trayBox[p].seeds.length + (toTray.pending[p] || 0);
    toTray.pending[p] = (toTray.pending[p] || 0) + 1;
    var pos = els.trayBox[p].pos(idx, idx + 1);
    return flySeed(from, { x: tc.x + pos.x, y: tc.y + pos.y }, dur, delay, 22).then(function (ok) {
      toTray.pending[p] = Math.max(0, (toTray.pending[p] || 1) - 1);
      if (!ok || tok !== G.token) return;
      setTray(p, G.tray[p] + 1); Sfx.click(0.6);
    });
  }
  toTray.pending = [0, 0];

  /** skip-animation version: just update and play a sound */
  async function instantMove(res, tok) {
    var total = res.captures.reduce(function (a, c) { return a + c.count; }, 0), p = res.player;
    var note = moveNote(res);
    Sfx.click();
    if (total > 0) { Sfx.capture(); setMood(p, 'happy', 1800); setMood(1 - p, 'sad', 1800); }
    if (note) say(note);
    G.note = note;
    var fin = finalBoard(res);   // the board as the animation would have left it
    for (var i = 0; i < 12; i++) setPit(i, fin[i]);
    await sleep(160); guard(tok);
  }

  /* ---- end of game ---- */
  var END_TEXT = {
    score: function (w) { return pname(w) + ' has ' + (G.rules === 'relay' ? 'collected' : 'captured') + ' 25 seeds or more!'; },
    blocked: function () {
      if (G.rules === 'relay') { var t = G.state.turn; return pname(t) + ' has no seeds to play, so ' + pname(1 - t) + ' keeps the seeds on their side.'; }
      return 'No move is possible, so each player keeps the seeds on their own side.';
    },
    quiet: function () { return (G.rules === 'relay' ? 'Nothing collected for ' : 'No captures for ') + E.QUIET_LIMIT + ' moves, so each player keeps the seeds on their own side.'; },
    repetition: function () { return 'The position keeps repeating, so each player keeps the seeds on their own side.'; }
  };

  async function finishGame(res, tok) {
    var st = res.state;
    if (res.sweep) {
      say(END_TEXT[st.endReason](st.winner));
      if (!Settings.skip) {
        var m = SPEED[Settings.speed] || 1, fl = [];
        res.sweep.pits.forEach(function (n, i) {
          if (!n) return;
          var p = E.ownerOf(i); setPit(i, 0);
          for (var k = 0; k < n; k++) fl.push(toTray(i, p, 380 * m, (k * 45 + i * 25) * m, tok));
        });
        await sleep(300); await Promise.all(fl); guard(tok);
      }
    }
    G.over = true; G.busy = false;
    syncBoard(st); updateHud();
    var w = st.winner;
    if (w === null) { say('A draw! Both players finish with ' + st.scores[0] + ' seeds.'); setMood(0, 'think'); setMood(1, 'think'); }
    else {
      if (!res.sweep) say(END_TEXT.score(w));
      setMood(w, 'happy'); setMood(1 - w, 'sad');
    }
    Sfx.win();
    if (G.mode !== 'tutorial') {
      Store.recordMatch({
        p0: { ch: G.players[0].ch, name: G.players[0].name }, p1: { ch: G.players[1].ch, name: G.players[1].name },
        s0: st.scores[0], s1: st.scores[1], winner: w, mode: G.mode, rules: G.rules
      });
    }
    await sleep(1300); guard(tok);
    showWinner(st);
  }

  /* ===================== 6. HUD, CPU, HINT, UNDO ===================== */
  function updateHud() {
    var st = G.state; if (!st) return;
    [0, 1].forEach(function (p) {
      var hud = $('#hud' + p);
      $('[data-side]', hud).textContent = E.seedsOn(st.pits, p);
      var active = !st.over && st.turn === p && !(G.mode === 'tutorial' && p === 1);
      hud.classList.toggle('active', active);
      els.avatar[p].classList.toggle('active', active);
      els.plate[p].classList.toggle('active', active);
    });
    var tt = $('#turnText');
    if (st.over) tt.textContent = st.winner === null ? 'It is a draw!' : pname(st.winner) + ' wins!';
    else if (G.mode === 'tutorial') tt.textContent = 'Lesson';
    else if (G.mode === 'online') tt.textContent = st.turn === G.me ? 'Your turn' : 'Waiting for ' + pname(st.turn) + '…';
    else if (G.thinking) tt.textContent = pname(1) + ' is thinking…';
    else tt.textContent = pname(st.turn) + '\'s turn';

    var legal = humanTurn() && !G.busy ? E.legalMoves(st) : [];
    for (var i = 0; i < 12; i++) {
      var ok = legal.indexOf(i) !== -1 && !(G.mode === 'tutorial' && Tutorial.expect !== null && Tutorial.expect !== i);
      els.pit[i].classList.toggle('playable', ok);
      els.pit[i].setAttribute('aria-disabled', ok ? 'false' : 'true');
    }
    var canAct = humanTurn() && !G.busy && !G.thinking;
    $('#btnHint').disabled = !canAct || G.mode === 'tutorial';
    $('#btnUndo').disabled = !(canAct && G.mode !== 'tutorial' && undoTarget() !== null);
  }

  function showTurnPrompt() {
    if (!G.state || G.over || G.mode === 'tutorial') return;
    var note = G.note; G.note = '';
    if (G.mode === 'online' && G.state.turn !== G.me) { say((note ? note + ' ' : '') + 'Waiting for ' + pname(G.state.turn) + ' to play…'); return; }
    say((note ? note + ' ' : '') + 'Choose a pit on the ' + (G.state.turn === 0 ? 'bottom' : 'top') + ' row.');
  }

  /* ---- computer opponent ---- */
  async function maybeCpu() {
    if (G.mode === 'online') { showTurnPrompt(); pumpRemote(); return; }
    if (G.mode !== 'cpu' || G.over || G.busy || G.state.turn !== 1) { showTurnPrompt(); return; }
    var tok = G.token;
    G.thinking = true; updateHud(); setMood(1, 'think');
    var note = G.note; G.note = '';
    say((note ? note + ' ' : '') + pname(1) + ' is choosing a pit…');
    await sleep(750 + Math.random() * 600);
    if (tok !== G.token) return;
    var move = AI.chooseMove(G.state, G.level);
    G.thinking = false; setMood(1, 'idle');
    if (move === null) return;
    doMove(move);
  }

  /* ---- hints ---- */
  function clearHint() {
    clearTimeout(G.hintTimer);
    if (G.hintPit !== null) els.pit[G.hintPit].classList.remove('hint');
    G.hintPit = null;
  }
  function markHint(i, ms) {
    clearHint(); G.hintPit = i; els.pit[i].classList.add('hint');
    if (ms) G.hintTimer = setTimeout(clearHint, ms);
  }
  function onHint() {
    Sfx.unlock();
    if (!humanTurn() || G.busy || G.over) return;
    var h = AI.hint(G.state); if (!h) return;
    markHint(h.move, 6000); Sfx.hint();
    var verb = G.rules === 'relay' ? 'collects' : 'captures';
    var extra = h.captured > 0 ? ' It ' + verb + ' ' + h.captured + ' seeds!' : ' It looks strongest a few moves ahead.';
    say('Hint: try the glowing pit with ' + h.seeds + (h.seeds === 1 ? ' seed.' : ' seeds.') + extra);
  }

  /* ---- undo ---- */
  function undoTarget() {
    // returns the index in G.undo to go back to, or null
    if (!G.undo.length || G.mode === 'online') return null;   // no undo in online matches
    if (G.mode !== 'cpu') return G.undo.length - 1;
    // vs computer: go back to the position before YOUR last move
    for (var i = G.undo.length - 1; i >= 0; i--) if (G.undo[i].turn === 0) return i;
    return null;
  }
  function onUndo() {
    if (G.busy || G.thinking || G.over) return;
    var t = undoTarget(); if (t === null) return;
    var back = G.undo[t]; G.undo.length = t;
    G.state = back; clearHint(); syncBoard(back); updateHud();
    setMood(0, 'idle'); setMood(1, 'idle'); say('Move undone. ' + pname(back.turn) + ' to play.');
  }

  /* ===================== 7. MODALS ===================== */
  var modalKeyHandler = null;
  function closeModal() {
    var r = $('#modalRoot'); r.innerHTML = '';
    if (modalKeyHandler) { document.removeEventListener('keydown', modalKeyHandler); modalKeyHandler = null; }
  }
  function openModal(html, sticky) {
    closeModal();
    var bg = el('div', 'modal-bg', $('#modalRoot')), box = el('div', 'modal', bg);
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.innerHTML = html;
    if (!sticky) {
      bg.addEventListener('click', function (e) { if (e.target === bg) closeModal(); });
      modalKeyHandler = function (e) { if (e.key === 'Escape') closeModal(); };
      document.addEventListener('keydown', modalKeyHandler);
    }
    var first = $('button', box); if (first) first.focus();
    return box;
  }

  /** which rules apply right now: the game on screen, or the choice on the setup screen */
  function activeRules() { return $('#game').classList.contains('hidden') ? Settings.rules : G.rules; }

  var HOW_INTRO =
    '<p>Two players sit on opposite sides of a board with two rows of six pits. Each pit starts with <b>4 seeds</b>. ' +
    'The player on the bottom row is <b>South</b>; the player on the top row is <b>North</b>. You own the six pits on your side.</p>';
  var HOW = {
    relay:
      '<h2>How to play Oware (traditional relay)</h2>' + HOW_INTRO +
      '<h3>Your move</h3><ol>' +
      '<li>Choose one of your pits that has seeds and lift <b>all</b> of them.</li>' +
      '<li>Drop them one at a time into the following pits, going <b>counter-clockwise</b>: left to right along the bottom row, then right to left along the top row. ' +
      'On a long lap you drop seeds into the pit you lifted from too.</li>' +
      '<li><b>Keep going:</b> if your last seed lands in a pit that already had seeds, lift <b>all</b> of that pit and keep sowing from the next pit.</li>' +
      '<li>When your last seed falls into an <b>empty</b> pit, the relay stops and the turn passes.</li></ol>' +
      '<h3>Collecting seeds</h3>' +
      '<p>While you sow, every pit that reaches <b>exactly four seeds</b> is yours: you collect all four into your tray. ' +
      'It does not matter whose side the pit is on. Your own side or your opponent\'s, you collect it because you are the one moving. ' +
      'It counts even in the middle of a round, and then you keep sowing. If your <b>last seed</b> makes a pit four, you collect it and the move ends. ' +
      'A pit that already holds four is left alone until a seed makes it reach four.</p>' +
      '<h3>End of the game</h3><ul>' +
      '<li>The first player to collect <b>25 or more</b> seeds wins at once.</li>' +
      '<li>If the player to move has <b>no seeds</b>, the game ends and the other player keeps the seeds on their side.</li>' +
      '<li>After ' + E.QUIET_LIMIT + ' moves with nothing collected, or if a position repeats 3 times, each player keeps the seeds on their own side.</li>' +
      '<li>Most seeds wins. Equal totals is a draw.</li></ul>' +
      '<p style="opacity:.75">There is no feeding rule and no grand-slam rule. A relay that never finds an empty pit stops after ' + E.RELAY_MAX_SEGMENTS + ' rounds.</p>',
    abapa:
      '<h2>How to play Oware (Abapa)</h2>' + HOW_INTRO +
      '<h3>Your move</h3><ol>' +
      '<li>Choose one of your pits that has seeds and lift <b>all</b> of them.</li>' +
      '<li>Drop them one at a time into the following pits, going <b>counter-clockwise</b>: left to right along the bottom row, then right to left along the top row.</li>' +
      '<li>If you pick up <b>12 or more</b> seeds, skip the pit you started from.</li></ol>' +
      '<h3>Capturing</h3>' +
      '<p>If your <b>last seed</b> lands in a pit on your opponent\'s side and makes it hold exactly <b>2 or 3</b> seeds, you capture them. ' +
      'Then check the pit just before it: if it is also on your opponent\'s side and holds 2 or 3, capture that too, and keep going backwards until the chain breaks.</p>' +
      '<h3>Special rules</h3><ul>' +
      '<li><b>Feeding:</b> if your opponent has no seeds, you must make a move that gives them some.</li>' +
      '<li><b>Grand slam:</b> a move that would capture <i>all</i> of your opponent\'s seeds is allowed, but you capture nothing.</li>' +
      '<li>If a player cannot move, or the same position keeps repeating, each player keeps the seeds on their own side.</li></ul>' +
      '<h3>Winning</h3><p>The first player to capture <b>25 seeds</b> wins. If the final scores are equal (24 each) it is a draw.</p>'
  };

  function showHow() {
    var box = openModal(HOW[activeRules()] +
      '<div class="row"><button class="btn primary" data-act="close">Got it</button><button class="btn" data-act="tut">Try the tutorial</button></div>');
    box.addEventListener('click', function (e) {
      var a = e.target.getAttribute && e.target.getAttribute('data-act');
      if (a === 'close') closeModal(); if (a === 'tut') { closeModal(); startTutorial(); }
    });
  }

  function showStats() {
    var st = Store.loadStats(), rows = '', hist = '';
    CH.list.forEach(function (c) {
      var s = st.chars[c.id] || { w: 0, l: 0, d: 0 };
      rows += '<tr><td>' + c.name + ' <small style="opacity:.6">· ' + c.role + '</small></td><td>' + s.w + '</td><td>' + s.l + '</td><td>' + s.d + '</td></tr>';
    });
    st.history.forEach(function (h) {
      var w = h.winner === null ? 'Draw' : esc(h.winner === 0 ? h.p0.name : h.p1.name) + ' won';
      var d = new Date(h.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
      var r = h.rules ? ' <small style="opacity:.6">· ' + (RULE_NAMES[h.rules] || h.rules) + '</small>' : '';
      hist += '<tr><td>' + d + '</td><td colspan="3">' + esc(h.p0.name) + ' ' + h.s0 + ' – ' + h.s1 + ' ' + esc(h.p1.name) + ' · ' + w + r + '</td></tr>';
    });
    var box = openModal(
      '<h2>Scoreboard</h2><p style="opacity:.75;margin-top:0">Saved on this device only.</p>' +
      '<table><thead><tr><th>Character</th><th>Wins</th><th>Losses</th><th>Draws</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<h3>Last matches</h3>' + (hist ? '<table><tbody>' + hist + '</tbody></table>' : '<p style="opacity:.7">No matches yet. Go and play one!</p>') +
      '<div class="row"><button class="btn primary" data-act="close">Close</button><button class="btn" data-act="reset">Reset stats</button></div>');
    var armed = false;
    box.addEventListener('click', function (e) {
      var a = e.target.getAttribute && e.target.getAttribute('data-act');
      if (a === 'close') closeModal();
      if (a === 'reset') {
        if (!armed) { armed = true; e.target.textContent = 'Click again to confirm'; return; }
        Store.resetStats(); showStats();
      }
    });
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function showWinner(st) {
    var w = st.winner, html;
    if (w === null) {
      html = '<div class="win"><h2>A draw!</h2><div class="duo">' +
        '<div class="big-avatar">' + CH.avatarSVG(CH.byId(G.players[0].ch), 'think') + '</div>' +
        '<div class="big-avatar">' + CH.avatarSVG(CH.byId(G.players[1].ch), 'think') + '</div></div>' +
        '<div class="score">' + st.scores[0] + ' – ' + st.scores[1] + '</div><p class="quote">Evenly matched. Time for a decider?</p>';
    } else {
      var ch = CH.byId(G.players[w].ch);
      html = '<div class="win"><h2>' + esc(pname(w)) + ' wins!</h2>' +
        '<div class="big-avatar">' + CH.avatarSVG(ch, 'happy') + '</div>' +
        '<div class="score">' + st.scores[0] + ' – ' + st.scores[1] + '</div>' +
        '<p class="quote">“' + esc(ch.win) + '”</p>';
    }
    if (G.mode === 'online') {
      html += '<div class="row"><button class="btn primary" data-act="change">Back to menu</button><button class="btn" data-act="view">View board</button></div></div>';
    } else {
      html += '<div class="row"><button class="btn primary" data-act="again">Play again</button>' +
        '<button class="btn" data-act="change">Change players</button><button class="btn" data-act="view">View board</button></div></div>';
    }
    var box = openModal(html, true);
    box.addEventListener('click', function (e) {
      var a = e.target.getAttribute && e.target.getAttribute('data-act');
      if (a === 'again') { closeModal(); startGame(G.config); }
      if (a === 'change') { closeModal(); toMenu(); }
      if (a === 'view') closeModal();
    });
  }

  /* ===================== 8. SETUP SCREEN ===================== */
  var Setup = { mode: 'pvp', ch: ['kwabena', 'esi'], names: ['Kwabena', 'Esi Adowa'], touched: [false, false] };

  function renderSetup() {
    [0, 1].forEach(function (p) {
      var box = $('#pick' + p); box.innerHTML = '';
      var label = p === 0 ? 'Player 1 <small>· bottom row (South)</small>'
        : (Setup.mode === 'pvp' ? 'Player 2 <small>· top row (North)</small>' : 'Computer <small>· top row (North)</small>');
      el('h3', null, box).innerHTML = label;
      var input = el('input', null, box); input.type = 'text'; input.maxLength = 16; input.value = Setup.names[p];
      input.setAttribute('aria-label', 'Name for player ' + (p + 1));
      input.addEventListener('input', function () { Setup.names[p] = input.value; Setup.touched[p] = true; });
      var grid = el('div', 'char-grid', box);
      CH.list.forEach(function (c) {
        var b = el('button', 'char-card', grid); b.type = 'button';
        b.setAttribute('aria-pressed', Setup.ch[p] === c.id ? 'true' : 'false');
        b.disabled = Setup.ch[1 - p] === c.id;
        b.innerHTML = CH.avatarSVG(c, 'idle') + '<b>' + c.name + '</b><span>' + c.role + '</span>';
        b.addEventListener('click', function () {
          var prevDefault = CH.byId(Setup.ch[p]).name;
          if (!Setup.touched[p] || Setup.names[p] === prevDefault) { Setup.names[p] = c.name; Setup.touched[p] = false; }
          Setup.ch[p] = c.id; renderSetup();
        });
      });
    });
  }

  function currentConfig(mode) {
    var m = Setup.mode;
    return {
      mode: mode || (m === 'pvp' ? 'pvp' : 'cpu'),
      level: m === 'cpu-easy' ? 'easy' : 'normal',
      rules: Settings.rules,
      players: [0, 1].map(function (p) { return { ch: Setup.ch[p], name: (Setup.names[p] || '').trim() || CH.byId(Setup.ch[p]).name }; })
    };
  }

  function showScreen(which) {
    $('#setup').classList.toggle('hidden', which !== 'setup');
    $('#game').classList.toggle('hidden', which !== 'game');
    window.scrollTo(0, 0);
    requestAnimationFrame(fit);
  }

  function toMenu() {
    leaveOnline();
    G.token++; G.busy = false; G.thinking = false; clearFly(); clearHint();
    $('#tutPanel').classList.add('hidden'); Tutorial.expect = null; Tutorial.active = false;
    closeModal(); showScreen('setup'); renderSetup();
  }

  function startGame(cfg) {
    if (cfg.conn !== G.conn) leaveOnline();
    G.token++;
    G.me = cfg.me || 0; G.conn = cfg.conn || null; remoteQueue = [];
    if (G.conn) { G.conn.ondata = onRemoteData; G.conn.onclose = onRemoteClose; G.conn.onerror = onRemoteClose; }
    G.config = cfg; G.mode = cfg.mode; G.level = cfg.level || 'normal'; G.players = cfg.players;
    G.rules = cfg.rules || E.DEFAULT_RULES; G.note = '';
    $('#rulesTag').textContent = 'Rules: ' + RULE_NAMES[G.rules] + (G.mode === 'online' ? ' · Online match' : '');
    G.state = E.newGame(G.rules); G.undo = []; G.busy = false; G.thinking = false; G.over = false;
    toTray.pending = [0, 0];
    clearFly(); clearHint(); closeModal();
    $('#tutPanel').classList.add('hidden'); Tutorial.active = false; Tutorial.expect = null;
    applyPlayers(); resetArms(); syncBoard(G.state);
    showScreen('game'); updateHud(); showTurnPrompt();
    if (G.mode === 'tutorial') Tutorial.begin();
  }

  /* ===================== TUTORIAL ===================== */
  /* Each lesson position below was checked with engine.js (see tests/tests.js). */
  var TUTORIALS = {
    relay: [
      { title: 'Welcome to Oware', text: 'Oware is a game of sowing seeds. You are South, so the bottom row is yours; your opponent owns the top row. Each pit starts with 4 seeds. This lesson teaches the traditional relay: you keep sowing until your last seed falls into an empty pit, and any pit that reaches four seeds is collected by the player moving. The first player to collect 25 seeds wins.' },
      { title: 'Lift and sow',
        text: 'Pick one of your pits, lift ALL its seeds and drop them one by one into the pits that follow, going counter-clockwise: left to right along your row, then right to left along the opponent\'s row. Tap the glowing pit to try.',
        setup: { pits: [1, 3, 1, 3, 1, 3, 5, 1, 0, 4, 3, 2] }, expect: 5,
        after: 'Your last seed fell into an empty pit, so the move ended and the turn passes to your opponent.' },
      { title: 'Keep sowing: the relay',
        text: 'If your LAST seed lands in a pit that already has seeds, lift all of them and keep sowing from the next pit. The glowing pit has 3 seeds; its last seed lands in a pit that holds 2. Tap it and watch the hand keep going.',
        setup: { pits: [3, 2, 4, 2, 5, 2, 0, 1, 0, 4, 1, 2] }, expect: 0,
        after: 'The last seed made 3, so you lifted all 3 and sowed again. That round ended in an empty pit, so the relay stopped.' },
      { title: 'Four seeds: collect them!',
        text: 'Whenever a seed you drop makes a pit hold exactly four, you collect all four. The glowing pit has 3 seeds, and the third one lands in a pit that holds 3. Tap it!',
        setup: { pits: [3, 2, 4, 3, 5, 3, 1, 1, 2, 0, 2, 0] }, expect: 0,
        after: 'That pit went from 3 to 4, so you collected the four seeds into your tray. The move ends there, because the pit is empty again.' },
      { title: 'Either side counts',
        text: 'It does not matter whose side the pit is on. You are the one sowing, so you collect any pit that reaches four, even on your opponent\'s row. Your last seed lands in the top-right pit, which holds 3. Tap the glowing pit!',
        setup: { pits: [5, 1, 1, 3, 0, 0, 3, 5, 2, 2, 2, 0] }, expect: 3,
        after: 'Your opponent\'s pit went from 3 to 4, so those four seeds are yours. When your opponent sows, they collect any pit that reaches four on either side too.' },
      { title: 'Even in the middle of a round',
        text: 'A pit that reaches four is collected at once, even if you still have seeds in your hand. Then you keep sowing. Watch the second pit you drop into. Tap the glowing pit!',
        setup: { pits: [0, 3, 3, 4, 3, 1, 1, 0, 3, 1, 4, 3] }, expect: 2,
        after: 'The second seed made a pit reach four, so you collected it, and then the hand kept sowing. The pit that already held four was left alone: only a seed that makes a pit reach four collects it.' },
      { title: 'A few more rules',
        text: 'The relay stops when your last seed falls into an empty pit. On a long lap, seeds go into the pit you lifted from too. There is no feeding rule. If the player to move has no seeds, the game ends and the other player keeps the seeds on their side. After 150 moves with nothing collected, or a position repeating 3 times, each player keeps their own side. Most seeds wins.' },
      { title: 'You are ready!',
        text: 'In a real game, press Hint any time to see a strong move, and Undo to take a move back. Have fun, and may every pit you sow into reach four.', last: true }
    ],
    abapa: [
      { title: 'Welcome to Oware', text: 'Oware (called Abapa in Ghana) is a game of sowing seeds. You are South, so the bottom row is yours; your opponent owns the top row. Each pit starts with 4 seeds, and the first player to capture 25 seeds wins.' },
      { title: 'How a move works',
        text: 'Pick one of your pits, lift ALL its seeds and drop them one by one into the pits that follow, going counter-clockwise: left to right along your row, then right to left along the opponent\'s row. Tap the glowing pit to try.',
        setup: { pits: [4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4] }, expect: 2,
        after: 'You lifted 4 seeds and dropped one in each of the next four pits. Then the turn passes to your opponent.' },
      { title: 'Capturing seeds',
        text: 'You capture when your LAST seed lands on your opponent\'s side and makes a pit hold exactly 2 or 3 seeds. The top-right pit has 2 seeds, and your highlighted pit has 3, so its last seed will land there. Tap it!',
        setup: { pits: [4, 4, 0, 3, 4, 4, 2, 4, 4, 4, 4, 4] }, expect: 3,
        after: 'That pit went from 2 to 3 seeds, so you captured all 3 into your tray.' },
      { title: 'Chain captures',
        text: 'After a capture, look at the pit just before it. If it is also on your opponent\'s side and holds 2 or 3 seeds, you capture it too, and so on backwards. Tap the glowing pit.',
        setup: { pits: [4, 4, 4, 4, 4, 3, 1, 2, 1, 4, 4, 4] }, expect: 5,
        after: 'Three pits in a row held 2, 3 and 2 seeds. That is 7 seeds in one move!' },
      { title: 'A few more rules',
        text: 'Feeding: if your opponent has no seeds, you must make a move that gives them some. Grand slam: a move that would capture ALL their seeds is allowed, but captures nothing. A pit with 12 or more seeds skips its own pit while sowing. If nobody can move, each player keeps the seeds on their own side.' },
      { title: 'You are ready!',
        text: 'In a real game, press Hint any time to see a strong move, and Undo to take a move back. Have fun, and may your seeds always land well.', last: true }
    ]
  };
  var Tutorial = {
    active: false, i: 0, expect: null, steps: TUTORIALS.relay,
    begin: function () { Tutorial.active = true; Tutorial.steps = TUTORIALS[G.rules] || TUTORIALS.relay; Tutorial.show(0); },
    show: function (i) {
      var s = Tutorial.steps[i]; Tutorial.i = i;
      $('#tutPanel').classList.remove('hidden');
      $('#tutStep').textContent = 'Step ' + (i + 1) + ' of ' + Tutorial.steps.length;
      $('#tutTitle').textContent = s.title; $('#tutText').textContent = s.text;
      $('#tutAfter').classList.add('hidden'); $('#tutAfter').textContent = '';
      clearHint(); G.busy = false;
      if (s.setup) {
        G.state = E.createState(s.setup.pits, s.setup.scores || [0, 0], 0, G.rules); G.undo = []; G.over = false;
        syncBoard(G.state); resetArms(); setMood(0, 'idle'); setMood(1, 'idle');
      }
      Tutorial.expect = s.expect !== undefined ? s.expect : null;
      $('#tutNext').classList.toggle('hidden', Tutorial.expect !== null);
      $('#tutNext').textContent = s.last ? 'Choose players & play' : 'Next';
      say(Tutorial.expect !== null ? 'Tap the glowing pit.' : '');
      updateHud();
      if (Tutorial.expect !== null) markHint(Tutorial.expect);
      requestAnimationFrame(fit);
    },
    afterMove: function (res) {
      var s = Tutorial.steps[Tutorial.i];
      Tutorial.expect = null; clearHint();
      $('#tutAfter').textContent = s.after || ''; $('#tutAfter').classList.remove('hidden');
      $('#tutNext').classList.remove('hidden');
      say(''); updateHud(); requestAnimationFrame(fit);
    },
    next: function () {
      if (Tutorial.steps[Tutorial.i].last) { toMenu(); return; }
      Tutorial.show(Tutorial.i + 1);
    }
  };
  function startTutorial() {
    var cfg = currentConfig('tutorial'); cfg.level = 'normal';
    startGame(cfg);
  }

  /* ===================== LAYOUT & CONTROLS ===================== */
  function fit() {
    var wrap = $('#stageWrap'); if (!wrap || $('#game').classList.contains('hidden')) return;
    var top = wrap.getBoundingClientRect().top;
    var availW = document.documentElement.clientWidth - 16, availH = window.innerHeight - top - 12;
    var s = Math.max(0.25, Math.min(availW / STAGE_W, availH / STAGE_H, 1.25));
    wrap.style.width = (STAGE_W * s) + 'px'; wrap.style.height = (STAGE_H * s) + 'px';
    els.stage.style.transform = 'scale(' + s + ')';
  }

  function applySettings() {
    Sfx.enabled = Settings.sound;
    document.documentElement.dataset.theme = Settings.theme;
    document.body.classList.toggle('hide-numbers', !Settings.numbers);
    var b;
    b = $('#btnSound'); b.textContent = 'Sound: ' + (Settings.sound ? 'On' : 'Off'); b.setAttribute('aria-pressed', Settings.sound);
    $('#btnTheme').textContent = 'Theme: ' + Settings.theme.charAt(0).toUpperCase() + Settings.theme.slice(1);
    b = $('#btnNumbers'); b.textContent = 'Numbers: ' + (Settings.numbers ? 'On' : 'Off'); b.setAttribute('aria-pressed', Settings.numbers);
    $('#btnSpeed').textContent = 'Speed: ' + Settings.speed.charAt(0).toUpperCase() + Settings.speed.slice(1);
    b = $('#btnSkip'); b.textContent = 'Animations: ' + (Settings.skip ? 'Off' : 'On'); b.setAttribute('aria-pressed', !Settings.skip);
    Array.prototype.forEach.call($('#rulesSeg').children, function (x) { x.setAttribute('aria-pressed', x.dataset.rules === Settings.rules ? 'true' : 'false'); });
    $('#rulesNote').textContent = Settings.rules === 'relay'
      ? 'Keep sowing until your last seed falls into an empty pit. Any pit that reaches four seeds is collected by the player moving.'
      : 'One round of sowing. Capture pits on the other side that you make into 2 or 3.';
    Store.saveSettings(Settings);
  }

  function wire() {
    $('#btnHow').addEventListener('click', showHow);
    $('#btnStats').addEventListener('click', showStats);
    $('#btnTutorial').addEventListener('click', function () { Sfx.unlock(); startTutorial(); });
    $('#btnFriends').addEventListener('click', openFriends);
    $('#btnOnline').addEventListener('click', openFriends);
    $('#btnSound').addEventListener('click', function () { Settings.sound = !Settings.sound; applySettings(); Sfx.unlock(); });
    $('#btnTheme').addEventListener('click', function () { Settings.theme = THEMES[(THEMES.indexOf(Settings.theme) + 1) % THEMES.length]; applySettings(); });
    $('#btnNumbers').addEventListener('click', function () { Settings.numbers = !Settings.numbers; applySettings(); });
    $('#btnSpeed').addEventListener('click', function () { var k = ['slow', 'normal', 'fast']; Settings.speed = k[(k.indexOf(Settings.speed) + 1) % 3]; applySettings(); });
    $('#btnSkip').addEventListener('click', function () { Settings.skip = !Settings.skip; applySettings(); });
    $('#btnHint').addEventListener('click', onHint);
    $('#btnUndo').addEventListener('click', onUndo);
    $('#btnMenu').addEventListener('click', toMenu);
    $('#tutNext').addEventListener('click', Tutorial.next);
    $('#tutExit').addEventListener('click', toMenu);
    $('#btnStart').addEventListener('click', function () { Sfx.unlock(); startGame(currentConfig()); });
    $('#btnStartTutorial').addEventListener('click', function () { Sfx.unlock(); startTutorial(); });
    $('#rotateOk').addEventListener('click', function () { $('#rotateHint').classList.add('dismissed'); });
    $('#rulesSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      Settings.rules = b.dataset.rules; applySettings();
    });
    $('#modeSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      Setup.mode = b.dataset.mode;
      Array.prototype.forEach.call($('#modeSeg').children, function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      renderSetup();
    });
    window.addEventListener('resize', fit);
    if (window.ResizeObserver) new ResizeObserver(fit).observe($('#gameTop'));
  }

  /* ===================== ONLINE: FRIENDS & MATCHES ===================== */
  var remoteQueue = [];        // moves from the friend that arrived while our own animation was still playing
  var friendState = {};        // code -> 'checking' | 'online' | 'busy' | 'offline'
  var friendsBox = null, friendsTimer = 0, challenging = false;

  function myIdentity() {
    var ch = Setup.ch[0];
    return { ch: ch, name: ((Setup.names[0] || '').trim() || CH.byId(ch).name).slice(0, 16) };
  }
  function validCh(id) { return CH.list.some(function (c) { return c.id === id; }); }
  /** busy = a game is on screen and not finished (so we do not accept invites mid-game) */
  function amBusy() { return !$('#game').classList.contains('hidden') && !G.over; }

  function pumpRemote() {
    if (G.mode !== 'online' || G.busy || G.over || !remoteQueue.length) return;
    if (G.state.turn === G.me) return;                       // not their turn: ignore stray moves
    doMove(remoteQueue.shift(), true);
  }
  function onRemoteData(m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'move' && typeof m.pit === 'number' && m.pit >= 0 && m.pit < 12) { remoteQueue.push(m.pit | 0); pumpRemote(); }
    else if (m.t === 'leave') onRemoteClose();
  }
  function onRemoteClose() {
    if (G.mode !== 'online' || !G.conn) return;
    var gone = G.players[1 - G.me].name, wasOver = G.over;
    G.conn = null; remoteQueue = [];
    if (wasOver) return;                                     // the match had finished: nothing to report
    G.token++; G.busy = false; G.thinking = false; G.over = true; clearFly(); clearHint();
    syncBoard(G.state); updateHud();
    say(gone + ' left the match.');
    var box = openModal('<h2>' + esc(gone) + ' left the match</h2><p>The connection to your friend was closed.</p>' +
      '<div class="row"><button class="btn primary" data-act="menu">Back to menu</button><button class="btn" data-act="view">View board</button></div>', true);
    box.addEventListener('click', function (e) {
      var a = e.target.getAttribute && e.target.getAttribute('data-act');
      if (a === 'menu') toMenu(); if (a === 'view') closeModal();
    });
  }
  function leaveOnline() {
    if (!G.conn) return;
    var c = G.conn; G.conn = null; remoteQueue = [];
    c.ondata = null; c.onclose = null; c.onerror = null;
    try { c.send({ t: 'leave' }); } catch (e) { /* already gone */ }
    setTimeout(function () { c.close(); }, 300);
  }

  function startOnline(cfg, conn, me) {
    closeModal();
    startGame({ mode: 'online', level: 'normal', rules: cfg.rules, players: cfg.players, me: me, conn: conn });
  }

  /** we are the host: invite a friend, wait for the answer, then send both sides the start message */
  async function challengeFriend(code) {
    if (challenging) return;
    var me = myIdentity(), rules = Settings.rules, f = ON.friends().filter(function (x) { return x.code === code; })[0];
    challenging = true;
    var box = openModal('<h2>Challenge sent</h2><p>Waiting for <b>' + esc(f ? f.name : code) + '</b> to accept a game of <b>' + RULE_NAMES[rules] + '</b>…</p>' +
      '<div class="row"><button class="btn" data-act="cancel">Cancel</button></div>', true);
    box.addEventListener('click', function (e) { if (e.target.getAttribute && e.target.getAttribute('data-act') === 'cancel') ON.cancelChallenge(); });
    var r = await ON.challenge(code, { name: me.name, ch: me.ch, rules: rules });
    challenging = false;
    if (!r.accepted) {
      var why = { busy: 'is already in a match.', declined: 'said not now.', offline: 'is not online any more.', timeout: 'did not answer in time.', closed: 'closed the invite.' }[r.why] || 'could not be reached.';
      openModal('<h2>No match</h2><p>' + esc(f ? f.name : 'Your friend') + ' ' + why + '</p><div class="row"><button class="btn primary" data-act="ok">OK</button></div>')
        .addEventListener('click', function (e) { if (e.target.getAttribute && e.target.getAttribute('data-act') === 'ok') openFriends(); });
      return;
    }
    var gch = validCh(r.guest.ch) && r.guest.ch !== me.ch ? r.guest.ch
      : CH.list.filter(function (c) { return c.id !== me.ch; })[0].id;
    var gname = r.guest.name || (f ? f.name : 'Friend');
    if (validCh(r.guest.ch) && gname === CH.byId(r.guest.ch).name && gch !== r.guest.ch) gname = CH.byId(gch).name;   // default name follows the character
    if (gname.toLowerCase() === me.name.toLowerCase()) gname = (gname + ' 2').slice(0, 16);
    var players = [{ ch: me.ch, name: me.name }, { ch: gch, name: gname }];
    r.conn.send({ t: 'start', rules: rules, players: players });
    startOnline({ rules: rules, players: players }, r.conn, 0);
  }

  /** a friend challenged us */
  ON.onInvite = function (inv) {
    Sfx.unlock();
    var box = openModal('<h2>' + esc(inv.name) + ' challenges you!</h2><p>A game of <b>' + RULE_NAMES[inv.rules] + '</b>. You will play as <b>' +
      esc(myIdentity().name) + '</b>.</p><div class="row"><button class="btn primary" data-act="yes">Accept</button><button class="btn" data-act="no">Not now</button></div>', true);
    var timer = setTimeout(function () { if (document.body.contains(box)) { inv.decline('timeout'); closeModal(); } }, 30000);
    ON.onInviteCancelled = function (x) { if (x === inv && document.body.contains(box)) { clearTimeout(timer); closeModal(); } };
    box.addEventListener('click', function (e) {
      var a = e.target.getAttribute && e.target.getAttribute('data-act');
      if (a === 'no') { clearTimeout(timer); inv.decline('declined'); closeModal(); }
      if (a === 'yes') {
        clearTimeout(timer);
        var conn = inv.accept(myIdentity());
        conn.ondata = function (m) {
          if (!m || m.t !== 'start' || !m.players || m.players.length !== 2) return;
          var rules = m.rules === 'abapa' ? 'abapa' : 'relay';
          var players = m.players.map(function (p, i) {
            return { ch: validCh(p.ch) ? p.ch : CH.list[i].id, name: String(p.name || '').replace(/[<>&"']/g, '').slice(0, 16) || CH.list[i].name };
          });
          if (players[0].ch === players[1].ch) players[1].ch = CH.list.filter(function (c) { return c.id !== players[0].ch; })[0].id;
          startOnline({ rules: rules, players: players }, conn, 1);
        };
        box.innerHTML = '<h2>Starting…</h2><p>Waiting for ' + esc(inv.name) + '’s board to open.</p>';
      }
    });
  };
  ON.isBusy = amBusy;
  ON.identity = myIdentity;

  /* ---- the Friends window ---- */
  var STATE_TEXT = { checking: 'Checking…', online: 'Online', busy: 'In a match', offline: 'Offline' };

  function refreshFriends() {
    var list = ON.friends();
    list.forEach(function (f) { friendState[f.code] = 'checking'; });
    renderFriendList();
    list.forEach(function (f) {
      ON.ping(f.code).then(function (r) {
        friendState[f.code] = r.online ? (r.busy ? 'busy' : 'online') : 'offline';
        renderFriendList();
      });
    });
  }

  function renderFriendList() {
    if (!friendsBox || !document.body.contains(friendsBox)) return;
    var me = myIdentity(), st = ON.status;
    $('#netStatus', friendsBox).textContent = st === 'ready' ? (ON.note || 'You are online. Friends who have your code can see you.')
      : st === 'connecting' ? 'Connecting to the online lobby…' : (ON.note || 'You are offline.');
    $('#netStatus', friendsBox).className = 'net-status ' + st;
    $('#myCode', friendsBox).textContent = ON.code || '······';
    $('#netYou', friendsBox).innerHTML = 'You will play as <b>' + esc(me.name) + '</b> · ' + RULE_NAMES[Settings.rules] +
      ' <small>(change on the start screen)</small>';
    var box = $('#friendList', friendsBox), inGame = amBusy(), list = ON.friends();
    box.innerHTML = '';
    if (!list.length) { el('p', 'net-empty', box).textContent = 'No friends yet. Give a friend your code (or the invite link) and add theirs.'; return; }
    list.forEach(function (f) {
      var s = friendState[f.code] || 'offline', row = el('div', 'friend ' + s, box);
      el('span', 'dot', row);
      var nm = el('span', 'fname', row); nm.textContent = f.name;
      var tx = el('small', 'fstate', row); tx.textContent = STATE_TEXT[s];
      var b = el('button', 'btn small primary', row); b.textContent = 'Challenge'; b.dataset.act = 'challenge'; b.dataset.code = f.code;
      b.disabled = s !== 'online' || inGame || st !== 'ready';
      if (inGame) b.title = 'Finish or leave your current match first.';
      var r = el('button', 'btn small', row); r.textContent = 'Remove'; r.dataset.act = 'remove'; r.dataset.code = f.code;
    });
  }

  function copyText(text, done) {
    function fallback() { window.prompt('Copy this:', text); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
  }

  function openFriends() {
    Sfx.unlock();
    if (ON.status === 'idle' || ON.status === 'offline') ON.start().then(refreshFriends);
    friendsBox = openModal('<h2>Play with friends</h2>' +
      '<p class="net-status" id="netStatus"></p><p id="netYou"></p>' +
      '<div class="net-code"><span>Your code</span><b id="myCode"></b>' +
      '<button class="btn small" data-act="copycode">Copy code</button><button class="btn small" data-act="copylink">Copy invite link</button></div>' +
      '<h3>Add a friend</h3><div class="net-add">' +
      '<input id="fCode" maxlength="12" placeholder="Friend’s code" aria-label="Friend’s code" autocomplete="off">' +
      '<input id="fName" maxlength="16" placeholder="Nickname (optional)" aria-label="Nickname" autocomplete="off">' +
      '<button class="btn primary small" data-act="addf">Add</button></div><p class="net-err" id="netErr" role="alert"></p>' +
      '<h3>Your friends</h3><div id="friendList"></div>' +
      '<div class="row"><button class="btn" data-act="refresh">Refresh</button><button class="btn" data-act="close">Close</button></div>');
    friendsBox.addEventListener('click', function (e) {
      var t = e.target; if (!t.dataset) return; var a = t.dataset.act;
      if (a === 'close') closeModal();
      else if (a === 'refresh') { if (ON.status !== 'ready') ON.start().then(refreshFriends); else refreshFriends(); }
      else if (a === 'copycode') copyText(ON.code, function () { t.textContent = 'Copied!'; setTimeout(function () { t.textContent = 'Copy code'; }, 1400); });
      else if (a === 'copylink') copyText(ON.inviteLink(myIdentity().name), function () { t.textContent = 'Copied!'; setTimeout(function () { t.textContent = 'Copy invite link'; }, 1400); });
      else if (a === 'addf') {
        var r = ON.addFriend($('#fCode', friendsBox).value, $('#fName', friendsBox).value);
        $('#netErr', friendsBox).textContent = r.ok ? '' : r.why;
        if (r.ok) { $('#fCode', friendsBox).value = ''; $('#fName', friendsBox).value = ''; refreshFriends(); }
      }
      else if (a === 'remove') { ON.removeFriend(t.dataset.code); }
      else if (a === 'challenge') { challengeFriend(t.dataset.code); }
    });
    ON.onChange = renderFriendList;
    clearInterval(friendsTimer);
    friendsTimer = setInterval(function () {
      if (!friendsBox || !document.body.contains(friendsBox)) { clearInterval(friendsTimer); return; }
      if (!challenging && ON.status === 'ready') refreshFriends();
    }, 12000);
    renderFriendList(); if (ON.status === 'ready') refreshFriends();
  }

  /* ===================== START UP ===================== */
  function init() {
    buildStage();
    wire();
    applySettings();
    renderSetup();
    showScreen('setup');
    // online: register our code, and handle an invite link like  ?add=K7M2QX&name=Ama
    var qs = new URLSearchParams(location.search), add = qs.get('add');
    ON.start().then(function () { if (add) refreshFriends(); });
    if (add) {
      var added = ON.addFriend(add, qs.get('name') || '');
      try { history.replaceState(null, '', location.pathname + (ON.mode === 'local' ? '?net=local' : '')); } catch (e) { /* ignore */ }
      if (added.ok) openFriends();
    }
    // handy for experiments in the browser console
    window.__oware = { G: G, doMove: doMove, startGame: startGame, Settings: Settings, Online: ON };
  }
  init();
})();
