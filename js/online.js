/* ============================================================================
   online.js  -  play with friends over the internet.

   HOW IT WORKS (plain words)
   - Every player gets a short CODE (like K7M2QX). It is saved in this browser.
   - Your code is registered with the free PeerJS matchmaking server while the
     page is open. That is how a friend's page can tell you are "online".
   - To find out if a friend is online we knock on their code ("hello"). If
     they answer ("hi") they are online.
   - A challenge sends an "invite". If the friend accepts, the two browsers
     talk DIRECTLY to each other (peer to peer). Only the moves travel across
     (for example { t: 'move', pit: 3 }); both pages run the same engine, so
     the boards stay identical.

   Nothing is stored on a server. Your friends list lives in localStorage.

   TWO TRANSPORTS (so students can experiment)
   - PeerAdapter    : real internet play (needs js/vendor/peerjs.min.js)
   - ChannelAdapter : two tabs of the SAME browser, no internet needed.
                      Switch it on by opening index.html?net=local
   ========================================================================== */
(function (root) {
  'use strict';

  var KEY = 'oware.online.v1';
  var ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // no 0/O/1/I/L: easy to read out loud
  var PREFIX = 'oware-';
  var PING_TIMEOUT = 5000;      // ms to wait for a friend to answer "hello"
  var INVITE_TIMEOUT = 35000;   // ms a friend has to accept a challenge

  /* ---------------- saved data ---------------- */
  function read() {
    try { var r = JSON.parse(localStorage.getItem(KEY)); if (r && r.friends) return r; } catch (e) { /* ignore */ }
    return { code: null, friends: [] };
  }
  function write() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* private mode */ } }
  var data = read();

  function randomCode() { var s = ''; for (var i = 0; i < 6; i++) s += ALPHA.charAt(Math.floor(Math.random() * ALPHA.length)); return s; }
  function clean(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); }
  function tidyName(n) { return String(n || '').replace(/[<>&"']/g, '').trim().slice(0, 16); }
  function peerId(code) { return PREFIX + clean(code).toLowerCase(); }

  /* ---------------- transport 1: the internet (PeerJS) ---------------- */
  function PeerAdapter() {
    var peer = null, pending = {};
    function wrap(c) {
      var o = { remote: c.peer, open: !!c.open };
      c.on('open', function () { o.open = true; if (o.onopen) o.onopen(); });
      c.on('data', function (d) { if (o.ondata) o.ondata(d); });
      c.on('close', function () { o.open = false; if (o.onclose) o.onclose(); });
      c.on('error', function (e) { if (o.onerror) o.onerror(e); });
      o.send = function (m) { if (c.open) c.send(m); };
      o.close = function () { try { c.close(); } catch (e) { /* already closed */ } };
      return o;
    }
    return {
      start: function (id, incoming) {
        return new Promise(function (resolve, reject) {
          if (peer) { try { peer.destroy(); } catch (e) { /* ignore */ } }
          var opened = false;
          peer = new root.Peer(id);
          peer.on('open', function () { opened = true; resolve(); });
          peer.on('connection', function (c) { incoming(wrap(c)); });
          peer.on('disconnected', function () { if (opened) { try { peer.reconnect(); } catch (e) { /* ignore */ } } });
          peer.on('error', function (err) {
            if (err.type === 'peer-unavailable') {          // the friend's code is not registered = offline
              var m = /peer\s+(\S+)/.exec(err.message || ''), o = m && pending[m[1]];
              if (o && o.onerror) o.onerror({ type: 'unavailable' });
              return;
            }
            if (!opened) reject({ type: err.type === 'unavailable-id' ? 'taken' : 'network', err: err });
          });
        });
      },
      connect: function (id) { var o = wrap(peer.connect(id, { reliable: true })); pending[id] = o; return o; }
    };
  }

  /* ---------------- transport 2: two tabs of one browser ---------------- */
  function ChannelAdapter() {
    var bc = new BroadcastChannel('oware-net'), me = '', conns = {}, incoming = null;
    function mk(cid, remote) {
      var o = { remote: remote, open: false };
      o.send = function (m) { if (conns[cid]) bc.postMessage({ k: 'data', to: remote, from: me, cid: cid, d: m }); };
      o.close = function () {
        if (!conns[cid]) return;
        delete conns[cid]; o.open = false;
        bc.postMessage({ k: 'close', to: remote, from: me, cid: cid });
      };
      conns[cid] = o; return o;
    }
    bc.onmessage = function (e) {
      var m = e.data, c;
      if (!m || m.to !== me) return;
      if (m.k === 'conn') {
        c = mk(m.cid, m.from); c.open = true;
        bc.postMessage({ k: 'ack', to: m.from, from: me, cid: m.cid });
        if (incoming) incoming(c);
      } else if (m.k === 'ack') {
        c = conns[m.cid]; if (c) { c.open = true; if (c.onopen) c.onopen(); }
      } else if (m.k === 'data') {
        c = conns[m.cid]; if (c && c.ondata) c.ondata(m.d);
      } else if (m.k === 'close') {
        c = conns[m.cid]; if (c) { delete conns[m.cid]; c.open = false; if (c.onclose) c.onclose(); }
      }
    };
    return {
      start: function (id, inc) { me = id; incoming = inc; return Promise.resolve(); },
      connect: function (id) {
        var cid = Math.random().toString(36).slice(2), o = mk(cid, id);
        bc.postMessage({ k: 'conn', to: id, from: me, cid: cid });
        setTimeout(function () {                 // nobody answered: that code is not online
          if (!o.open && conns[cid]) { delete conns[cid]; if (o.onerror) o.onerror({ type: 'unavailable' }); }
        }, 700);
        return o;
      }
    };
  }

  /* ---------------- the public object ---------------- */
  var adapter = null, pendingChallenge = null;
  var Online = {
    mode: /[?&]net=local\b/.test(root.location.search) ? 'local' : 'peer',
    status: 'idle',            // idle | connecting | ready | offline
    note: '',
    code: '',
    onChange: null,            // app sets: called when status or friends change
    onInvite: null,            // app sets: called with an invite object
    identity: function () { return { name: 'Player', ch: '' }; },   // app sets
    isBusy: function () { return false; }                           // app sets
  };

  function setStatus(s, note) { Online.status = s; Online.note = note || ''; if (Online.onChange) Online.onChange(); }

  Online.friends = function () { return data.friends.map(function (f) { return { code: f.code, name: f.name }; }); };
  Online.addFriend = function (code, name) {
    code = clean(code);
    if (code.length !== 6) return { ok: false, why: 'A code has 6 letters and numbers.' };
    if (code === Online.code) return { ok: false, why: 'That is your own code.' };
    var f = data.friends.filter(function (x) { return x.code === code; })[0];
    name = tidyName(name);
    if (f) { if (name) f.name = name; }
    else data.friends.push({ code: code, name: name || 'Friend ' + code });
    write(); if (Online.onChange) Online.onChange();
    return { ok: true, code: code };
  };
  Online.removeFriend = function (code) {
    data.friends = data.friends.filter(function (x) { return x.code !== code; });
    write(); if (Online.onChange) Online.onChange();
  };
  function touch(code, name, add) {
    code = clean(code); name = tidyName(name);
    var f = data.friends.filter(function (x) { return x.code === code; })[0];
    if (f) { if (name && f.name === 'Friend ' + code) { f.name = name; write(); } }   // a nickname you typed is never overwritten
    else if (add && code.length === 6 && code !== Online.code) { data.friends.push({ code: code, name: name || 'Friend ' + code }); write(); }
  }

  Online.inviteLink = function (name) {
    var base = root.location.origin + root.location.pathname;
    return base + '?add=' + Online.code + (name ? '&name=' + encodeURIComponent(tidyName(name)) : '');
  };

  /** register this page with the matchmaking server */
  Online.start = function () {
    if (Online.mode === 'local') {
      adapter = adapter || ChannelAdapter();
      var k = 'oware.tabcode';
      try { Online.code = sessionStorage.getItem(k) || ''; if (!Online.code) { Online.code = randomCode(); sessionStorage.setItem(k, Online.code); } }
      catch (e) { Online.code = randomCode(); }
      setStatus('connecting');
      return adapter.start(peerId(Online.code), onIncoming).then(function () { setStatus('ready', 'Local test mode: works between two tabs of this browser.'); });
    }
    if (!root.Peer) { setStatus('offline', 'The online library (js/vendor/peerjs.min.js) did not load.'); return Promise.resolve(); }
    adapter = adapter || PeerAdapter();
    if (!data.code) { data.code = randomCode(); write(); }
    Online.code = data.code;
    setStatus('connecting');
    function attempt(n) {
      return adapter.start(peerId(Online.code), onIncoming).then(function () { setStatus('ready'); }, function (err) {
        if (err && err.type === 'taken' && n < 4) { Online.code = randomCode(); return attempt(n + 1); }   // same code open in another tab
        setStatus('offline', 'Cannot reach the matchmaking server. Check your internet connection.');
      });
    }
    return attempt(0);
  };

  /** knock on a friend's code: resolves { online, name, busy } */
  Online.ping = function (code) {
    return new Promise(function (resolve) {
      if (Online.status !== 'ready') { resolve({ online: false }); return; }
      var c = adapter.connect(peerId(code)), done = false, t;
      function fin(r) { if (done) return; done = true; clearTimeout(t); c.close(); resolve(r); }
      c.onopen = function () { c.send({ t: 'hello', code: Online.code, name: Online.identity().name }); };
      c.ondata = function (m) { if (m && m.t === 'hi') { touch(code, m.name, false); fin({ online: true, name: tidyName(m.name), busy: !!m.busy }); } };
      c.onerror = function () { fin({ online: false }); };
      c.onclose = function () { fin({ online: false }); };
      t = setTimeout(function () { fin({ online: false }); }, PING_TIMEOUT);
    });
  };

  /** ask a friend to play. Resolves { accepted, conn, guest:{name,ch} } or { accepted:false, why } */
  Online.challenge = function (code, offer) {
    return new Promise(function (resolve) {
      var c = adapter.connect(peerId(code)), done = false, t;
      pendingChallenge = c;
      function fin(r) { if (done) return; done = true; clearTimeout(t); pendingChallenge = null; resolve(r); }
      c.onopen = function () { c.send({ t: 'invite', code: Online.code, name: offer.name, ch: offer.ch, rules: offer.rules }); };
      c.ondata = function (m) {
        if (!m) return;
        if (m.t === 'accept') fin({ accepted: true, conn: c, guest: { name: tidyName(m.name), ch: String(m.ch || '') } });
        else if (m.t === 'decline') { fin({ accepted: false, why: m.why || 'declined' }); c.close(); }
      };
      c.onerror = function () { fin({ accepted: false, why: 'offline' }); };
      c.onclose = function () { fin({ accepted: false, why: 'closed' }); };
      t = setTimeout(function () { fin({ accepted: false, why: 'timeout' }); c.close(); }, INVITE_TIMEOUT);
    });
  };
  Online.cancelChallenge = function () { if (pendingChallenge) pendingChallenge.close(); };

  /** somebody connected to us */
  function onIncoming(c) {
    c.ondata = function (m) {
      if (!m || typeof m !== 'object') return;
      if (m.t === 'hello') {
        touch(m.code, m.name, false);
        c.send({ t: 'hi', name: Online.identity().name, busy: !!Online.isBusy() });
        setTimeout(function () { c.close(); }, 1500);
      } else if (m.t === 'invite') {
        var code = clean(m.code);
        if (Online.isBusy() || !Online.onInvite || code.length !== 6) {
          c.send({ t: 'decline', why: 'busy' });
          setTimeout(function () { c.close(); }, 500);
          return;
        }
        var settled = false;
        var inv = {
          code: code, name: tidyName(m.name) || 'A friend', ch: String(m.ch || ''), rules: m.rules === 'abapa' ? 'abapa' : 'relay',
          accept: function (me) {
            settled = true; touch(code, inv.name, true);
            c.send({ t: 'accept', name: me.name, ch: me.ch });
            return c;
          },
          decline: function (why) {
            settled = true; c.send({ t: 'decline', why: why || 'declined' });
            setTimeout(function () { c.close(); }, 500);
          }
        };
        c.onclose = function () { if (!settled && Online.onInviteCancelled) Online.onInviteCancelled(inv); };
        Online.onInvite(inv);
      }
    };
  }

  root.OwareOnline = Online;
})(window);
