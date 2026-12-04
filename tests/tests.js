/* ============================================================================
   tests.js  -  checks that the rules in engine.js behave correctly.
   Run in a browser:  open tests/engine.test.html
   Run in a terminal: node tests/tests.js
   ========================================================================== */
(function () {
  var isNode = typeof module === 'object' && module.exports;
  var E = isNode ? require('../js/engine.js') : window.OwareEngine;
  var AI = isNode ? require('../js/ai.js') : window.OwareAI;
  var results = [];
  var A = 'abapa', R = 'relay';

  function test(name, fn) {
    try { fn(); results.push({ name: name, ok: true }); }
    catch (e) { results.push({ name: name, ok: false, msg: e.message }); }
  }
  function eq(actual, expected, label) {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      throw new Error((label || 'value') + ': expected ' + JSON.stringify(expected) + ' but got ' + JSON.stringify(actual));
    }
  }

  /* ======================= ABAPA RULES ======================= */
  test('new game: 12 pits with 4 seeds each, South to move', function () {
    var s = E.newGame(A);
    eq(s.pits, [4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4]); eq(s.turn, 0); eq(s.scores, [0, 0]);
  });

  test('opening move sows counter-clockwise and passes the turn', function () {
    var r = E.applyMove(E.newGame(A), 0);
    eq(r.state.pits, [0, 5, 5, 5, 5, 4, 4, 4, 4, 4, 4, 4]); eq(r.state.turn, 1);
  });

  test('cannot play an empty pit or the opponent\'s pit', function () {
    var s = E.createState([0, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4], [0, 0], 0, A);
    eq(E.applyMove(s, 0), null, 'empty pit');
    eq(E.applyMove(s, 7), null, 'opponent pit');
  });

  test('single capture: last seed makes 3 on the opponent\'s side', function () {
    var s = E.createState([4, 4, 0, 3, 4, 4, 2, 4, 4, 4, 4, 4], [0, 0], 0, A);
    var r = E.applyMove(s, 3);
    eq(r.captures, [{ pit: 6, count: 3 }]); eq(r.state.scores, [3, 0]); eq(r.state.pits[6], 0);
  });

  test('chain capture walks backwards through 2s and 3s', function () {
    var s = E.createState([4, 4, 4, 4, 4, 3, 1, 2, 1, 4, 4, 4], [0, 0], 0, A);
    var r = E.applyMove(s, 5);
    eq(r.captures.map(function (c) { return c.pit; }), [8, 7, 6]); eq(r.state.scores, [7, 0]);
  });

  test('no capture when the last seed lands on your OWN side', function () {
    var s = E.createState([1, 1, 0, 0, 0, 0, 2, 2, 2, 2, 2, 2], [0, 0], 0, A);
    var r = E.applyMove(s, 0);
    eq(r.captures, []); eq(r.state.scores, [0, 0]);
  });

  test('grand slam: capturing everything is allowed but captures nothing', function () {
    var s = E.createState([1, 0, 0, 0, 0, 3, 1, 2, 1, 0, 0, 0], [0, 0], 0, A);
    var r = E.applyMove(s, 5);
    eq(r.grandSlam, true); eq(r.captures, []); eq(r.state.scores, [0, 0]); eq(r.state.pits[8], 2);
  });

  test('12+ seeds skip the starting pit', function () {
    var s = E.createState([12, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1], [0, 0], 0, A);
    var r = E.applyMove(s, 0);
    eq(r.state.pits[0], 0, 'start pit stays empty'); eq(r.state.pits[1], 2, 'pit 1 gets two seeds');
  });

  test('feeding rule: with an empty opponent you must give them seeds', function () {
    var s = E.createState([1, 0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0], [0, 0], 0, A);
    eq(E.legalMoves(s), [5]);
  });

  test('game ends when the player to move cannot move: each keeps their own side', function () {
    var s = E.createState([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2], [10, 10], 1, A);
    var r = E.applyMove(s, 11);
    eq(r.state.over, true); eq(r.state.endReason, 'blocked'); eq(r.state.scores, [12, 10]); eq(r.state.winner, 0);
  });

  test('reaching 25 captured seeds wins immediately', function () {
    var s = E.createState([4, 4, 4, 4, 4, 3, 1, 2, 1, 4, 4, 4], [20, 0], 0, A);
    var r = E.applyMove(s, 5);
    eq(r.state.over, true); eq(r.state.winner, 0); eq(r.state.endReason, 'score');
  });

  test('equal scores at the end is a draw', function () {
    // North plays its last 2 seeds onto South's side; South cannot feed, so South keeps them: 13 - 13
    var s = E.createState([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2], [11, 13], 1, A);
    var r = E.applyMove(s, 11);
    eq(r.state.over, true); eq(r.state.scores, [13, 13]); eq(r.state.winner, null);
  });

  test('1000 random games: seeds are conserved and every game ends', function () {
    for (var g = 0; g < 1000; g++) {
      var s = E.newGame(A), moves = 0;
      while (!s.over) {
        var legal = E.legalMoves(s);
        if (!legal.length) throw new Error('game not over but no legal moves');
        var r = E.applyMove(s, legal[Math.floor(Math.random() * legal.length)]);
        s = r.state; moves++;
        var total = s.pits.reduce(function (a, b) { return a + b; }, 0) + s.scores[0] + s.scores[1];
        if (total !== 48) throw new Error('seeds not conserved: ' + total);
        if (moves > 2000) throw new Error('game did not end');
      }
    }
  });

  /* ======================= RELAY RULES ======================= */
  function seedsTotal(s) { return s.pits.reduce(function (a, b) { return a + b; }, 0) + s.scores[0] + s.scores[1]; }
  function segs(r) { return r.segments.map(function (g) { return [g.from, g.seeds, g.path, g.last]; }); }

  test('relay is the default rule set for new games', function () {
    eq(E.newGame().rules, 'relay'); eq(E.createState([4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4]).rules, 'relay');
  });

  test('relay: one re-lift, then the last seed falls in an empty pit', function () {
    // pit 2 (3 seeds) ends in pit 5, which had 2 -> lift 3 and sow 6,7,8; pit 8 was empty -> stop
    var s = E.createState([3, 0, 3, 0, 3, 2, 2, 2, 0, 2, 2, 2], [0, 0], 0, R);
    var r = E.applyMove(s, 2);
    eq(segs(r), [[2, 3, [3, 4, 5], 5], [5, 3, [6, 7, 8], 8]]);
    eq(r.last, 8); eq(r.state.pits, [3, 0, 0, 1, 4, 0, 3, 3, 1, 2, 2, 2]); eq(r.state.turn, 1);
  });

  test('relay: ending on the opponent\'s side captures nothing', function () {
    var s = E.createState([3, 3, 0, 3, 3, 0, 0, 0, 3, 3, 3, 3], [0, 0], 0, R);
    var r = E.applyMove(s, 3);
    eq(r.segments.length, 1); eq(r.last, 6); eq(r.capture, null); eq(r.captures, []); eq(r.state.scores, [0, 0]);
  });

  test('relay: ending on your own side captures the whole opposite pit', function () {
    // pit 0 -> 1,2 ; pit 2 had 1 -> lift 2 -> 3,4 ; pit 4 was empty -> stop. Opposite pit 7 holds 5.
    var s = E.createState([2, 0, 1, 0, 0, 3, 2, 5, 2, 2, 2, 2], [0, 0], 0, R);
    var r = E.applyMove(s, 0);
    eq(r.capture, { pit: 7, count: 5 }); eq(r.captures, [{ pit: 7, count: 5 }]);
    eq(r.state.scores, [5, 0]); eq(r.state.pits[7], 0, 'opposite emptied'); eq(r.state.pits[4], 1, 'ending seed stays');
  });

  test('relay: North captures the opposite pit too', function () {
    var s = E.createState([2, 5, 2, 2, 2, 2, 2, 0, 1, 0, 0, 3], [0, 0], 1, R);
    var r = E.applyMove(s, 6);
    eq(r.last, 10); eq(r.capture, { pit: 1, count: 5 }); eq(r.state.scores, [0, 5]);
  });

  test('relay: empty opposite pit means no capture', function () {
    // pit 1 -> 2,3 ; pit 3 had 1 -> lift 2 -> 4,5 ; stop in pit 5. Opposite pit 6 is empty.
    var s = E.createState([0, 2, 0, 1, 0, 0, 0, 3, 3, 3, 3, 3], [0, 0], 0, R);
    var r = E.applyMove(s, 1);
    eq(r.segments.length, 2); eq(r.last, 5); eq(r.capture, null); eq(r.state.scores, [0, 0]);
  });

  test('relay: a long lap drops a seed back into the lifted pit (no skipping)', function () {
    var s = E.createState([12, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1], [0, 0], 0, R);
    var r = E.applyMove(s, 0);
    eq(r.segments[0].path, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0]);
    eq(r.last, 0); eq(r.capture, { pit: 11, count: 2 }); eq(r.state.pits[0], 1);
  });

  test('relay: no feeding rule', function () {
    eq(E.legalMoves(E.createState([1, 0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0], [0, 0], 0, R)), [0, 5]);
  });

  test('relay: an endless relay stops after 300 segments', function () {
    // a real position (found by random play) whose relay never reaches an empty pit
    var s = E.createState([0, 1, 0, 1, 0, 1, 0, 2, 1, 2, 0, 1], [20, 19], 1, R);
    var r = E.applyMove(s, 9);
    eq(r.segments.length, E.RELAY_MAX_SEGMENTS); eq(r.capped, true);
    eq(seedsTotal(r.state), 48); eq(r.state.turn, 0);
  });

  test('relay: a player with no seeds to move ends the game; the other keeps their side', function () {
    // North plays 1 seed from pit 6 to the empty pit 7 (opposite pit 4 is empty). South has nothing.
    var s = E.createState([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], [23, 23], 1, R);
    var r = E.applyMove(s, 6);
    eq(r.state.over, true); eq(r.state.endReason, 'blocked');
    eq(r.sweep.gain, [0, 2]); eq(r.state.scores, [23, 25]); eq(r.state.winner, 1);
  });

  test('relay: reaching 25 wins immediately', function () {
    var s = E.createState([2, 0, 1, 0, 0, 3, 2, 5, 2, 2, 2, 2], [20, 0], 0, R);
    var r = E.applyMove(s, 0);
    eq(r.state.over, true); eq(r.state.endReason, 'score'); eq(r.state.winner, 0);
  });

  test('1000 random relay games: segments add up, seeds are conserved, every game ends', function () {
    for (var g = 0; g < 1000; g++) {
      var s = E.newGame(R), moves = 0;
      while (!s.over) {
        var legal = E.legalMoves(s);
        if (!legal.length) throw new Error('game not over but no legal moves');
        var m = legal[Math.floor(Math.random() * legal.length)], before = s.pits.slice();
        var r = E.applyMove(s, m);
        // the animation contract: each segment starts where the last one ended, and drops `seeds` seeds
        if (r.segments[0].from !== m || r.segments[0].seeds !== before[m]) throw new Error('bad first segment');
        for (var k = 0; k < r.segments.length; k++) {
          var sg = r.segments[k];
          if (sg.path.length !== sg.seeds || sg.path[sg.path.length - 1] !== sg.last) throw new Error('bad segment ' + k);
          if (k > 0 && sg.from !== r.segments[k - 1].last) throw new Error('relay did not continue from the last pit');
        }
        if (r.last !== r.segments[r.segments.length - 1].last) throw new Error('bad last');
        s = r.state; moves++;
        if (seedsTotal(s) !== 48) throw new Error('seeds not conserved: ' + seedsTotal(s));
        if (moves > 2000) throw new Error('game did not end');
      }
    }
  });

  /* ======================= COMPUTER PLAYER ======================= */
  [A, R].forEach(function (rules) {
    test('AI (' + rules + ') always returns a legal move, each in under a second', function () {
      var s = E.newGame(rules), worst = 0;
      for (var i = 0; i < 30 && !s.over; i++) {
        var t0 = Date.now();
        var m = AI.chooseMove(s, i % 2 ? 'easy' : 'normal');
        var h = AI.hint(s);
        worst = Math.max(worst, Date.now() - t0);
        if (E.legalMoves(s).indexOf(m) === -1) throw new Error('illegal AI move ' + m);
        if (E.legalMoves(s).indexOf(h.move) === -1) throw new Error('illegal hint ' + h.move);
        s = E.applyMove(s, m).state;
      }
      if (worst > 1000) throw new Error('AI too slow: ' + worst + ' ms');
    });
  });

  test('AI (relay): Normal beats Easy most of the time', function () {
    var normalWins = 0;
    for (var g = 0; g < 10; g++) {
      var s = E.newGame(R), N = g % 2;
      while (!s.over) s = E.applyMove(s, AI.chooseMove(s, s.turn === N ? 'normal' : 'easy')).state;
      if (s.winner === N) normalWins++;
    }
    if (normalWins < 7) throw new Error('Normal only won ' + normalWins + ' of 10');
  });

  // ---- report ----
  var failed = results.filter(function (r) { return !r.ok; }).length;
  var lines = results.map(function (r) { return (r.ok ? 'PASS  ' : 'FAIL  ') + r.name + (r.ok ? '' : '\n      -> ' + r.msg); });
  lines.push('', (results.length - failed) + ' passed, ' + failed + ' failed');
  if (isNode) { console.log(lines.join('\n')); if (failed) process.exit(1); }
  else {
    var pre = document.getElementById('out');
    pre.textContent = lines.join('\n'); pre.className = failed ? 'bad' : 'good';
  }
})();
