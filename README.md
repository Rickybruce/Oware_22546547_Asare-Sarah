# Oware: the seed game of Ghana

A realistic, browser-based Oware game. Two people play on one device, one person plays the computer, or you challenge a friend online. It is plain HTML, CSS and JavaScript, with no frameworks and no build step.

**Course:** DILG 101: Foundation and History of Digital Learning Games  
**Built by:** Sarah Asare (22546547)

**Play it:** https://rickybruce.github.io/Oware_22546547_Asare-Sarah/

![Screenshot of the game](assets/screenshot.png)

## What's inside

- A carved-wood board with hinges, deep pits and river-pebble seeds on a stone floor, all drawn with CSS
- Six original African anime-style characters (Kwabena, Esi Adowa, Tersiaki, Ama, Kojo and Akosua), drawn in code. They sit at the board and sow the seeds with their hands
- Seed-by-seed sowing animation, capture glow and fly-to-tray effects, wooden click sounds
- Two rule sets: **Traditional relay** (the default) and **Abapa**, chosen on the setup screen
- Two players on one device, or **vs Computer** (Easy / Normal)
- **Play with friends**: a friends list that shows who is online, challenges, and a live match over the internet
- **Hint** button, **Undo**, and an interactive **tutorial**
- Scoreboard and last-10-match history, saved on the device (localStorage)
- Three board themes (**Kente** is the default, plus Classic wood and Ebony), keyboard play (Tab, arrow keys, Enter), reduced-motion support

## How to play

Each player owns one row of six pits, starting with 4 seeds each. South (bottom row) moves first. Seeds move **counter-clockwise**. Choose the rules on the setup screen; your choice is remembered.

### Traditional relay (default)

1. Lift **all** the seeds from one of your pits and drop them one by one into the following pits. On a long lap, seeds go into the pit you lifted from too.
2. **Relay:** if your last seed lands in a pit that already had seeds, lift that whole pit and keep sowing from the next pit. Repeat.
3. When your last seed falls into an **empty** pit, the relay stops.
4. **Collecting:** whenever a seed you drop makes a pit hold **exactly four** seeds, you collect all four into your tray. It does not matter whose side the pit is on: you are the one sowing, so you collect it. It counts in the middle of a round too (then you keep sowing), and if your last seed makes the pit four you collect it and the move ends (the pit is empty again). A pit that already holds four is left alone until a seed makes it reach four.
5. The turn passes. The first to collect **25 or more** seeds wins.

The game also ends if the player to move has no seeds (the other player keeps the seeds on their side), after 150 moves with nothing collected, or when a position repeats 3 times (each player keeps their own side). Most seeds wins; equal totals is a draw. There is no feeding rule and no grand-slam rule. A relay that never reaches an empty pit stops after 300 rounds and is treated as stopping where it is.

### Abapa

1. Lift **all** the seeds from one of your pits and drop them one by one into the following pits.
2. If your **last** seed lands on your opponent's side and makes a pit hold exactly **2 or 3**, you capture it. Keep checking the pits behind it: every pit with 2 or 3 is captured too.
3. First to capture **25** seeds wins.

Special rules: 12+ seeds skip the starting pit. If your opponent has no seeds you must feed them. A move that would capture *everything* captures nothing (grand slam). If no one can move, each player keeps the seeds on their own side.

## Play with friends (online)

1. Press **Friends** (or **Play with friends** on the start screen). You get a 6-character **code**, saved in your browser.
2. Send your code, or the **invite link**, to a friend. Add their code under **Add a friend**. Opening an invite link adds the sender for you.
3. A friend shows a green dot when their page is open and online. Press **Challenge**. They get a pop-up and press **Accept**.
4. The challenger plays the bottom row and moves first; the friend plays the top row. Hint works; Undo is switched off in online matches.

How it works: `js/online.js` registers your code with the free PeerJS matchmaking server, and the two browsers then talk directly to each other. Only the moves are sent; both pages run the same rules engine. No account, and nothing is stored on a server. PeerJS lives in `js/vendor/peerjs.min.js` (MIT licence).

**Try it with no internet:** open `index.html?net=local` in **two tabs** of the same browser. Each tab gets its own code, so you can add one from the other and play yourself.

## Run it on your computer

Open `index.html` in a browser. That's it (online play needs an internet connection; everything else works offline).

## Publish it with GitHub Pages

```bash
git init
git add .
git commit -m "Oware (Abapa) v1.0"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/oware-abapa.git
git push -u origin main
```

Then on GitHub: **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)` → Save.** After a minute your game is live at `https://YOUR-USERNAME.github.io/oware-abapa/`.

## Make it your own (for students)

| I want to… | Edit |
|---|---|
| Change colours, wood and floor | `css/style.css`: the `THEMES` blocks at the top |
| Add a new theme | Copy a `:root[data-theme="…"]` block, then add its name to `THEMES` in `js/app.js` |
| Add or redraw a character, or rename one | `js/characters.js`: copy an object in `CHARACTERS` and change the colours, style or `name` |
| Change the online features | `js/online.js` (friends list, presence, challenges) and the **ONLINE** section of `js/app.js` (the Friends window and match start) |
| Change the sounds | `js/audio.js` |
| Change how clever the computer is | `js/ai.js`: the `DEPTH` table (one row per rule set) |
| Change the relay rules | `js/engine.js`: the **THE RULES YOU MAY WANT TO CHANGE** block. `RELAY_COLLECT_AT` (how many seeds a pit must reach to be collected, 4), `RELAY_COLLECT_ON` (`'every-drop'` collects mid-round, `'last-seed'` only on the last seed of a round), `relayCollects`, `relayShouldContinue` (keep sowing?), `relayLegalMoves`, `RELAY_MAX_SEGMENTS`, and `checkGameEnd` (shared end-of-game rules). Then run the tests |
| Change the Abapa rules | `js/engine.js`: `sowSeeds`, `findCaptures`, `legalMoves` |
| Change the default rules | `DEFAULT_RULES` in `js/engine.js` |
| Change the tutorial lessons | `TUTORIALS` in `js/app.js` (one list per rule set) |

## How the code is organised

```
index.html          the page
css/style.css       themes, textures, layout, animations
js/engine.js        THE RULES (relay + Abapa). No drawing. Easy to test
js/ai.js            hints + computer opponent (look-ahead search)
js/characters.js    the six characters, drawn as SVG
js/audio.js         sound effects made with the Web Audio API
js/storage.js       settings + scoreboard in localStorage
js/online.js        friends list, online status, challenges (PeerJS)
js/vendor/          peerjs.min.js, the matchmaking and peer-to-peer library
js/app.js           the screens, board, animation, tutorial
tests/              open tests/engine.test.html, or run: node tests/tests.js
```

The key idea: **`engine.js` knows the rules but draws nothing; `app.js` draws everything but never decides the rules.** That is why you can restyle the whole game without breaking it.

## Tests

```bash
node tests/tests.js
```

Abapa: checks the opening move, captures, chains, grand slam, feeding and game endings.
Relay: checks a relay with one re-lift, collecting a pit that reaches four (on your own side, on the opponent's side, in the middle of a round, and for North), a pit that already holds four being left alone, the `last-seed` option, the long lap, the 300-round cap and a player with no seeds.
Both: plays 1,000 random games of each rule set to make sure every game ends and no seed is ever lost, and checks that the computer plays legal moves in under a second (and that Normal beats Easy).
