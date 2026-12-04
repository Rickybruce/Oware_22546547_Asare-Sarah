/* ============================================================================
   engine.js  -  the RULES of Oware.

   Two rule sets live here:
     'relay'  Traditional relay sowing (the DEFAULT): keep lifting and sowing
              until your last seed falls into an empty pit. Any pit that
              reaches exactly FOUR seeds is collected by the player moving.
     'abapa'  Abapa: one round of sowing, capture 2s and 3s on the other side.

   Nothing in this file draws anything. It only knows the board, the seeds
   and the rules, which means students can restyle the whole game without
   ever touching it.

   BOARD LAYOUT (12 pits, numbered 0-11)

        North's row (player 1)     11  10   9   8   7   6      <- sown right-to-left
        South's row (player 0)      0   1   2   3   4   5      <- sown left-to-right

   Seeds always move COUNTER-CLOCKWISE:  0 -> 1 -> ... -> 5 -> 6 -> ... -> 11 -> 0
   Player 0 ("South") owns pits 0-5.  Player 1 ("North") owns pits 6-11.
   The pit directly OPPOSITE pit i is pit 11 - i (0<->11, 1<->10, ... 5<->6).
   ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.OwareEngine = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var PITS = 12;
  var WIN_SCORE = 25;      // capture 25 or more seeds and you win (48 seeds in all, so 25 is a majority)
  var QUIET_LIMIT = 150;   // safety net: this many moves with no capture ends the game
  var RULES = ['relay', 'abapa'];
  var DEFAULT_RULES = 'relay';

  /** Which player owns pit i?  0 = South, 1 = North. */
  function ownerOf(i) { return i < 6 ? 0 : 1; }

  /** The pit directly across the board from pit i. */
  function oppositeOf(i) { return 11 - i; }

  /** How many seeds are sitting on one player's side? */
  function seedsOn(pits, player) {
    var start = player === 0 ? 0 : 6, total = 0;
    for (var i = start; i < start + 6; i++) total += pits[i];
    return total;
  }

  /** A text fingerprint of the position (used to spot endless repetition). */
  function positionKey(pits, turn) { return pits.join(',') + '|' + turn; }

  /**
   * Build a game state from scratch (also used by the tutorial for set-ups).
   * `rules` is 'relay' (default) or 'abapa'.
   */
  function createState(pits, scores, turn, rules) {
    var s = {
      pits: pits.slice(),
      scores: (scores || [0, 0]).slice(),
      turn: turn || 0,
      rules: RULES.indexOf(rules) !== -1 ? rules : DEFAULT_RULES,
      over: false, winner: null, endReason: null,
      seen: {}, quiet: 0
    };
    s.seen[positionKey(s.pits, s.turn)] = 1;
    return s;
  }

  /** A brand-new game: 4 seeds in every pit, South to move. */
  function newGame(rules) {
    return createState([4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4], [0, 0], 0, rules);
  }

  function cloneState(s) {
    return {
      pits: s.pits.slice(), scores: s.scores.slice(), turn: s.turn, rules: s.rules,
      over: s.over, winner: s.winner, endReason: s.endReason,
      seen: Object.assign({}, s.seen), quiet: s.quiet
    };
  }

  /* ==========================================================================
     ABAPA RULES
     ========================================================================== */

  /**
   * Lift every seed out of pit `from` and drop them one by one into the
   * following pits. If there are 12 or more seeds we skip the starting pit.
   * Returns the new pits, the list of pits that received a seed (in order),
   * and the pit that got the LAST seed.
   */
  function sowSeeds(pits, from) {
    var out = pits.slice();
    var n = out[from];
    out[from] = 0;
    var path = [], i = from;
    while (n > 0) {
      i = (i + 1) % PITS;
      if (i === from) continue;      // never drop a seed back into the pit we started from
      out[i] += 1;
      path.push(i);
      n--;
    }
    return { pits: out, path: path, last: i };
  }

  /**
   * Capturing: if the last seed landed on the OPPONENT's side and that pit now
   * holds exactly 2 or 3 seeds, take them. Then step backwards pit by pit and
   * keep taking while the pits are still on the opponent's side with 2 or 3.
   */
  function findCaptures(pits, last, player) {
    var opp = 1 - player, caps = [], i = last;
    while (ownerOf(i) === opp && (pits[i] === 2 || pits[i] === 3)) {
      caps.push({ pit: i, count: pits[i] });
      i = (i + 11) % PITS;           // one pit backwards
    }
    return caps;
  }

  /** One Abapa move on the (already copied) state `s`. Fills in `res`. */
  function playAbapa(s, pit, res) {
    var player = s.turn, opp = 1 - player;
    var sw = sowSeeds(s.pits, pit);
    s.pits = sw.pits;

    var caps = findCaptures(s.pits, sw.last, player);
    var total = caps.reduce(function (a, c) { return a + c.count; }, 0);
    // "Grand slam": a move that would capture EVERY seed on the opponent's side
    // is allowed, but nothing is captured.
    if (caps.length && total === seedsOn(s.pits, opp)) { res.grandSlam = true; caps = []; total = 0; }
    caps.forEach(function (c) { s.pits[c.pit] = 0; });
    s.scores[player] += total;

    res.path = sw.path; res.last = sw.last; res.captures = caps;
    res.segments = [{ from: pit, seeds: res.seeds, path: sw.path, last: sw.last, collects: [] }];
    res.capture = caps.length ? { pit: caps[0].pit, count: total } : null;
    return total;
  }

  /* ==========================================================================
     TRADITIONAL RELAY RULES

     ---------------- THE RULES YOU MAY WANT TO CHANGE ----------------
     Every decision of the relay game is in one of these small functions
     or numbers. Change one, run `node tests/tests.js`, and play.

       RELAY_COLLECT_AT     how many seeds a pit must reach to be collected (4)
       RELAY_COLLECT_ON     'every-drop'  any seed that makes a pit reach four
                                          collects it, even in the middle of a round
                            'last-seed'   only the last seed of a round can collect
       relayCollects        the collection rule itself (uses the two above)
       relayShouldContinue  does the relay go on after the last seed lands?
       relayLegalMoves      which pits may the player choose?
       RELAY_MAX_SEGMENTS   safety cap: how many sowing rounds one move may have
       checkGameEnd         (shared with Abapa) when is the game over?
     ------------------------------------------------------------------
     ========================================================================== */

  /** Safety cap. After this many sowing segments the move simply stops where it is. */
  var RELAY_MAX_SEGMENTS = 300;

  /** A pit that reaches exactly this many seeds is collected by the player who is moving. */
  var RELAY_COLLECT_AT = 4;

  /** 'every-drop' or 'last-seed': WHEN a pit reaching four is collected (see above). */
  var RELAY_COLLECT_ON = 'every-drop';

  /** Switch WHEN a pit reaching four is collected ('every-drop' or 'last-seed'). The tests use this. */
  function setRelayCollectOn(mode) {
    if (mode !== 'every-drop' && mode !== 'last-seed') throw new Error('unknown collect mode: ' + mode);
    RELAY_COLLECT_ON = mode;
  }

  /**
   * RULE: a seed has just been dropped and the pit now holds `seedsNow`.
   * Is that pit collected by the player who is moving?
   * It does not matter whose side the pit is on: either player collects any
   * pit that reaches four while they are sowing. `isLastSeed` is true for the
   * last seed of a sowing round.
   */
  function relayCollects(seedsNow, isLastSeed) {
    if (seedsNow !== RELAY_COLLECT_AT) return false;
    return RELAY_COLLECT_ON === 'every-drop' || isLastSeed;
  }

  /**
   * RULE: after the last seed of a round lands (and any collection is done),
   * keep going? `seedsNow` = how many seeds that pit holds now.
   *   2 or more -> the pit already had seeds: lift them all and keep sowing.
   *   exactly 1 -> the pit was empty: the relay stops.
   *   0         -> the pit was just collected (it reached four): the relay stops.
   */
  function relayShouldContinue(seedsNow) {
    return seedsNow > 1;
  }

  /** RULE: in relay, any pit on your side with seeds may be played (no feeding rule). */
  function relayLegalMoves(state) {
    var start = state.turn === 0 ? 0 : 6, mine = [];
    for (var i = start; i < start + 6; i++) if (state.pits[i] > 0) mine.push(i);
    return mine;
  }

  /**
   * One sowing round: lift every seed from `from` and drop them one at a
   * time into the following pits. The lifted pit counts as empty and is NOT
   * skipped on a long lap. A pit that reaches four is collected on the spot
   * (it is emptied, and `collects` remembers which drop did it).
   * Changes `pits` in place.
   * Returns { from, seeds, path, last, collects } where
   *   path     the pits that received a seed (null when record is false,
   *            which the computer player uses to search faster)
   *   collects [{ at, pit, count }]: `at` is the position in `path` of the
   *            drop that made the pit reach four
   */
  function relaySowSegment(pits, from, record) {
    var n = pits[from], i = from, path = record ? [] : null, collects = [];
    pits[from] = 0;
    for (var k = 0; k < n; k++) {
      i = (i + 1) % PITS;
      pits[i] += 1;
      if (record) path.push(i);
      if (relayCollects(pits[i], k === n - 1)) {
        collects.push({ at: k, pit: i, count: pits[i] });
        pits[i] = 0;
      }
    }
    return { from: from, seeds: n, path: path, last: i, collects: collects };
  }

  /**
   * The whole relay for one move: sow, and while the last pit was not empty,
   * lift it and sow again. Changes `pits` in place.
   * Returns { segments, stop, capped }.
   */
  function sowRelay(pits, from, record) {
    var segments = [], pit = from, capped = false, seg;
    while (true) {
      seg = relaySowSegment(pits, pit, record);
      segments.push(seg);
      if (!relayShouldContinue(pits[seg.last])) break;
      if (segments.length >= RELAY_MAX_SEGMENTS) { capped = true; break; }   // stop where it is
      pit = seg.last;
    }
    return { segments: segments, stop: seg.last, capped: capped };
  }

  /** One relay move on the (already copied) state `s`. Fills in `res`. */
  function playRelay(s, pit, res, record) {
    var player = s.turn;
    var r = sowRelay(s.pits, pit, record);
    // every collected pit, in the order it happened (the same pit can appear twice)
    var caps = [];
    r.segments.forEach(function (g) {
      g.collects.forEach(function (c) { caps.push({ pit: c.pit, count: c.count }); });
    });
    var total = caps.reduce(function (a, c) { return a + c.count; }, 0);
    s.scores[player] += total;

    res.segments = r.segments; res.capped = r.capped;
    res.last = r.stop;
    res.path = record ? [].concat.apply([], r.segments.map(function (g) { return g.path; })) : null;
    res.captures = caps;                       // same shape as Abapa, so the AI and UI can share code
    res.capture = caps.length ? { pit: caps[caps.length - 1].pit, count: total } : null;
    return total;
  }

  /* ==========================================================================
     SHARED: legal moves, game end, applyMove
     ========================================================================== */

  /**
   * Which pits may the player to move choose?
   * Abapa: if the opponent has NO seeds, you must make a move that gives them some.
   * Relay: any of your pits with seeds.
   */
  function legalMoves(state) {
    if (state.over) return [];
    if (state.rules === 'relay') return relayLegalMoves(state);
    var p = state.turn, opp = 1 - p, start = p === 0 ? 0 : 6, mine = [];
    for (var i = start; i < start + 6; i++) if (state.pits[i] > 0) mine.push(i);
    if (seedsOn(state.pits, opp) === 0) {
      return mine.filter(function (m) {
        return seedsOn(sowSeeds(state.pits, m).pits, opp) > 0;
      });
    }
    return mine;
  }

  /** The game is over: decide the winner from the scores (equal = draw). */
  function finish(s, reason) {
    s.over = true;
    s.endReason = reason;
    s.winner = s.scores[0] > s.scores[1] ? 0 : (s.scores[1] > s.scores[0] ? 1 : null);
  }

  /** Each player keeps the seeds that are still on their own side. */
  function sweepOwnSides(s) {
    var info = { pits: s.pits.slice(), gain: [seedsOn(s.pits, 0), seedsOn(s.pits, 1)] };
    s.scores[0] += info.gain[0];
    s.scores[1] += info.gain[1];
    s.pits = s.pits.map(function () { return 0; });
    return info;
  }

  /**
   * RULE (both rule sets): is the game over after a move?
   *   'score'      someone has 25 or more captured seeds: they win at once.
   *   'blocked'    the player to move cannot move (relay: has no seeds).
   *   'quiet'      no captures for QUIET_LIMIT moves.
   *   'repetition' the same position has appeared 3 times.
   * In the last three cases each player keeps the seeds on their own side.
   * Returns the sweep info (or null). `fast` skips the repetition checks.
   */
  function checkGameEnd(s, fast) {
    if (s.scores[0] >= WIN_SCORE || s.scores[1] >= WIN_SCORE) { finish(s, 'score'); return null; }
    if (legalMoves(s).length === 0) {
      var sw = sweepOwnSides(s); finish(s, 'blocked'); return sw;
    }
    if (fast) return null;
    var key = positionKey(s.pits, s.turn);
    s.seen[key] = (s.seen[key] || 0) + 1;
    var reason = s.seen[key] >= 3 ? 'repetition' : (s.quiet >= QUIET_LIMIT ? 'quiet' : null);
    if (reason) { var info = sweepOwnSides(s); finish(s, reason); return info; }
    return null;
  }

  /**
   * Play a move. Returns null if the move is not allowed, otherwise a result:
   *   { player, from, seeds, rules,
   *     segments: [{ from, seeds, path, last, collects }],  <- every sowing round, in order
   *     path, last,                                <- all landing pits, and the final pit
   *     capture: {pit,count} | null,               <- total captured (pit = the last one captured)
   *     captures: [{pit,count}],                   <- each captured pit, in order (Abapa chains; relay: every pit that reached four)
   *     grandSlam, capped, sweep,
   *     state }      <- `state` is the NEW state (the old one is untouched)
   * `opts.fast` skips repetition tracking and path recording (used by the AI when searching).
   */
  function applyMove(state, pit, opts) {
    var fast = !!(opts && opts.fast);
    if (state.over) return null;
    if (legalMoves(state).indexOf(pit) === -1) return null;

    var s = fast
      ? { pits: state.pits.slice(), scores: state.scores.slice(), turn: state.turn, rules: state.rules,
          over: false, winner: null, endReason: null, seen: state.seen, quiet: state.quiet }
      : cloneState(state);

    var player = s.turn;
    var res = { player: player, from: pit, seeds: s.pits[pit], rules: s.rules,
                segments: [], path: [], last: pit, capture: null, captures: [],
                grandSlam: false, capped: false, sweep: null, state: s };

    var total = s.rules === 'relay' ? playRelay(s, pit, res, !fast) : playAbapa(s, pit, res);
    s.quiet = total > 0 ? 0 : s.quiet + 1;
    s.turn = 1 - player;
    res.sweep = checkGameEnd(s, fast);
    return res;
  }

  return {
    PITS: PITS, WIN_SCORE: WIN_SCORE, QUIET_LIMIT: QUIET_LIMIT,
    RULES: RULES, DEFAULT_RULES: DEFAULT_RULES, RELAY_MAX_SEGMENTS: RELAY_MAX_SEGMENTS,
    RELAY_COLLECT_AT: RELAY_COLLECT_AT, setRelayCollectOn: setRelayCollectOn,
    ownerOf: ownerOf, oppositeOf: oppositeOf, seedsOn: seedsOn,
    newGame: newGame, createState: createState, cloneState: cloneState,
    legalMoves: legalMoves, applyMove: applyMove,
    // exposed so tests and curious students can call the rule pieces directly
    relayShouldContinue: relayShouldContinue, relayCollects: relayCollects,
    sowRelay: sowRelay, checkGameEnd: checkGameEnd
  };
});
