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
  function mirror(pits) { return pits.slice(6).concat(pits.slice(0, 6)); }   // swap the two rows (South <-> North)

  test('relay is the default rule set for new games', function () {
    eq(E.newGame().rules, 'relay'); eq(E.createState([4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4]).rules, 'relay');
  });

  test('relay: one re-lift, then the last seed falls in an empty pit (no pit reaches four)', function () {
    // pit 0 (3 seeds) ends in pit 3, which had 2 -> lift 3 and sow 4,5,6; pit 6 was empty -> stop
    var s = E.createState([3, 2, 4, 2, 5, 2, 0, 1, 0, 4, 1, 2], [0, 0], 0, R);
    var r = E.applyMove(s, 0);
    eq(segs(r), [[0, 3, [1, 2, 3], 3], [3, 3, [4, 5, 6], 6]]);
    eq(r.captures, []); eq(r.capture, null); eq(r.state.scores, [0, 0]);
    eq(r.state.pits, [0, 3, 5, 0, 6, 3, 1, 1, 0, 4, 1, 2]); eq(r.state.turn, 1);
  });

  test('relay: the last seed makes four on your own side: you collect it and the move ends', function () {
    var s = E.createState([3, 2, 4, 3, 5, 3, 1, 1, 2, 0, 2, 0], [0, 0], 0, R);
    var r = E.applyMove(s, 0);
    eq(r.segments.length, 1, 'the relay stops: the pit is empty again');
    eq(r.captures, [{ pit: 3, count: 4 }]); eq(r.state.scores, [4, 0]);
    eq(r.state.pits, [0, 3, 5, 0, 5, 3, 1, 1, 2, 0, 2, 0]);
  });

  test('relay: four on the OPPONENT\'s side is collected by the player who is moving', function () {
    var s = E.createState([5, 1, 1, 3, 0, 0, 3, 5, 2, 2, 2, 0], [0, 0], 0, R);
    var r = E.applyMove(s, 3);
    eq(r.captures, [{ pit: 6, count: 4 }]); eq(r.state.scores, [4, 0]); eq(r.state.pits[6], 0);
  });

  test('relay: North collects pits that reach four too, on either side', function () {
    var own = E.applyMove(E.createState(mirror([3, 2, 4, 3, 5, 3, 1, 1, 2, 0, 2, 0]), [0, 0], 1, R), 6);
    eq(own.captures, [{ pit: 9, count: 4 }]); eq(own.state.scores, [0, 4]);
    var other = E.applyMove(E.createState(mirror([5, 1, 1, 3, 0, 0, 3, 5, 2, 2, 2, 0]), [0, 0], 1, R), 9);
    eq(other.captures, [{ pit: 0, count: 4 }]); eq(other.state.scores, [0, 4]);
  });

  test('relay: a pit that reaches four in the MIDDLE of a round is collected, then sowing goes on', function () {
    var s = E.createState([0, 3, 3, 4, 3, 1, 1, 0, 3, 1, 4, 3], [0, 0], 0, R);
    var r = E.applyMove(s, 2);
    eq(r.segments[0].collects, [{ at: 1, pit: 4, count: 4 }]);
    eq(segs(r), [[2, 3, [3, 4, 5], 5], [5, 2, [6, 7], 7]]);
    eq(r.state.scores, [4, 0]); eq(r.state.pits, [0, 3, 0, 5, 0, 0, 2, 1, 3, 1, 4, 3]);
  });

  test('relay: a pit that already holds four is NOT collected when a fifth seed lands in it', function () {
    var s = E.createState([3, 4, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0], [0, 0], 0, R);
    var r = E.applyMove(s, 0);
    eq(r.captures, []); eq(r.state.scores, [0, 0]); eq(r.state.pits[1], 5);
  });

  test('relay: a collected pit can fill up and be collected again on a long lap', function () {
    // 16 seeds lap the board once and reach pit 3 a second time
    var s = E.createState([16, 0, 0, 3, 0, 0, 1, 0, 0, 0, 0, 0], [0, 0], 0, R);
    var r = E.applyMove(s, 0);
    eq(seedsTotal(r.state), 20);
    r.segments.forEach(function (g) { g.collects.forEach(function (c) { eq(c.count, 4); eq(g.path[c.at], c.pit); }); });
    eq(r.state.scores[0], 4 * r.captures.length); eq(r.state.scores[1], 0);
  });

  test('relay: "last-seed" mode only collects on the final seed of a round (set in engine.js)', function () {
    E.setRelayCollectOn('last-seed');
    try {
      var mid = E.applyMove(E.createState([0, 3, 3, 4, 3, 1, 1, 0, 3, 1, 4, 3], [0, 0], 0, R), 2);
      eq(mid.captures, []); eq(mid.state.pits[4], 4, 'the pit that reached four mid-round stays');
      var end = E.applyMove(E.createState([3, 2, 4, 3, 5, 3, 1, 1, 2, 0, 2, 0], [0, 0], 0, R), 0);
      eq(end.captures, [{ pit: 3, count: 4 }]);
    } finally { E.setRelayCollectOn('every-drop'); }
  });

  test('relay: a long lap drops a seed back into the lifted pit (no skipping)', function () {
    var s = E.createState([12, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1], [0, 0], 0, R);
    var r = E.applyMove(s, 0);
    eq(r.segments[0].path, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0]);
    eq(r.last, 0); eq(r.captures, []); eq(r.state.pits, [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2]);
  });

  test('relay: no feeding rule', function () {
    eq(E.legalMoves(E.createState([1, 0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0], [0, 0], 0, R)), [0, 5]);
  });

  test('relay: an endless relay stops after 300 segments', function () {
    // a real position (found by random play) whose relay never reaches an empty pit
    var s = E.createState([2, 1, 3, 1, 0, 2, 1, 0, 1, 0, 1, 0], [20, 16], 0, R);
    var r = E.applyMove(s, 2);
    eq(r.segments.length, E.RELAY_MAX_SEGMENTS); eq(r.capped, true);
    eq(seedsTotal(r.state), 48); eq(r.state.turn, 1);
  });

  test('relay: a player with no seeds to move ends the game; the other keeps their side', function () {
    // North plays 1 seed from pit 6 to the empty pit 7. South has nothing left.
    var s = E.createState([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], [23, 23], 1, R);
    var r = E.applyMove(s, 6);
    eq(r.state.over, true); eq(r.state.endReason, 'blocked');
    eq(r.sweep.gain, [0, 2]); eq(r.state.scores, [23, 25]); eq(r.state.winner, 1);
  });

  test('relay: reaching 25 collected seeds wins immediately', function () {
    var s = E.createState([3, 2, 4, 3, 5, 3, 1, 1, 2, 0, 2, 0], [22, 0], 0, R);
    var r = E.applyMove(s, 0);
    eq(r.state.over, true); eq(r.state.endReason, 'score'); eq(r.state.winner, 0); eq(r.state.scores, [26, 0]);
  });

  test('1000 random relay games: segments and collections add up, seeds are conserved, every game ends', function () {
    for (var g = 0; g < 1000; g++) {
      var s = E.newGame(R), moves = 0;
      while (!s.over) {
        var legal = E.legalMoves(s);
        if (!legal.length) throw new Error('game not over but no legal moves');
        var m = legal[Math.floor(Math.random() * legal.length)], before = s.pits.slice(), mover = s.turn, scoreBefore = s.scores[mover];
        var r = E.applyMove(s, m);
        // the animation contract: each segment starts where the last one ended, and drops `seeds` seeds
        if (r.segments[0].from !== m || r.segments[0].seeds !== before[m]) throw new Error('bad first segment');
        var collected = 0;
        for (var k = 0; k < r.segments.length; k++) {
          var sg = r.segments[k];
          if (sg.path.length !== sg.seeds || sg.path[sg.path.length - 1] !== sg.last) throw new Error('bad segment ' + k);
          if (k > 0 && sg.from !== r.segments[k - 1].last) throw new Error('relay did not continue from the last pit');
          if (k > 0 && r.segments[k - 1].collects.some(function (c) { return c.pit === r.segments[k - 1].last; })) throw new Error('relay continued from a collected pit');
          sg.collects.forEach(function (c) {
            if (c.count !== 4 || sg.path[c.at] !== c.pit) throw new Error('bad collection ' + JSON.stringify(c));
            collected += c.count;
          });
        }
        if (r.last !== r.segments[r.segments.length - 1].last) throw new Error('bad last');
        var gained = r.sweep ? r.state.scores[mover] - scoreBefore - r.sweep.gain[mover] : r.state.scores[mover] - scoreBefore;
        if (gained !== collected) throw new Error('score gain ' + gained + ' != collected ' + collected);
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
