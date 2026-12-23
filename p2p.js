// SkyBall phone-to-phone play. One phone opens a room and runs the match in its own page;
// friends connect straight to that phone (WebRTC). It offers the same calls the game already uses
// for the Colyseus server, so the game code does not change.
(function () {
  const CFG = window.SKYBALL_P2P || {};
  const PFX = 'skyball-nn-v1-';
  const BOT_NAMES = ['Bulut', 'Rüzgâr', 'Şimşek', 'Kartal', 'Fırtına', 'Yaprak', 'Kıvılcık'];
  const CHARS = ['pirpir', 'pofuduk', 'bipbip', 'benekli', 'murekkep', 'kivilcim', 'yildo'];
  const RECONNECT = 25, SILENT = 8;
  // rules version: the game page sets window.SKYBALL_PV to the PROTO of its sim.js (a test checks they match). Older pages send none and are turned away with a clear line.
  const pvNow = () => +window.SKYBALL_PV || 48;
  const clean = s => String(s || '').replace(/[<>&"'`]/g, '').slice(0, 10);
  let SimMod = null;
  const sim = async () => SimMod || (SimMod = await import(CFG.simUrl || './sim.js'));
  const peerOpts = () => {
    const o = { debug: 0, config: { iceServers: CFG.ice || [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }] } };
    if (CFG.host) { o.host = CFG.host; o.port = CFG.port; o.path = CFG.path || '/'; o.secure = !!CFG.secure; o.key = CFG.key || 'peerjs' }
    return o;
  };
  const rid = () => Math.random().toString(36).slice(2, 10);
  const dbg = (...a) => { if (CFG.debug) console.log('[p2p]', ...a) };

  // what the game holds: the same shape as a Colyseus room
  class Room {
    constructor() { this.h = {}; this.sendFn = null; this.leaveFn = null; this.reconnectionToken = rid() + rid(); this.left = false }
    // messages that arrive before the game has set its handlers wait, then go out in order
    onMessage(t, f) { this.h[t] = f; if (!this.ready && !this.fl) { this.fl = true; setTimeout(() => { this.ready = true; const q = this.q || []; this.q = []; for (const [t2, d2] of q) this.fire(t2, d2) }, 0) } }
    recv(t, d) { if (!this.ready) { (this.q || (this.q = [])).push([t, d]); return } this.fire(t, d) }
    fire(t, d) { const f = this.h[t]; if (f) try { f(d) } catch (e) { console.warn(e) } }
    send(t, d) { if (!this.left && this.sendFn) this.sendFn(t, d) }
    onLeave(f) { this.leaveFn = f }
    drop(code) { if (this.left) return; this.left = true; if (this.leaveFn) this.leaveFn(code || 4000) }
    leave() { if (this.left) return; this.left = true; if (this.closeFn) this.closeFn() }
  }

  // the match itself, run by the phone that opened the room (same rules as the online server)
  class HostRoom {
    constructor(S, opt) {
      this.S = S; this.friend = !!opt.friend; this.max = opt.max || 2; this.speed = 1; this.botWait = opt.friend ? 0 : 0.2;
      this.sky = (opt.sky | 0) % 7; this.m = new S.Match({ ev: (t, d) => this.events.push([t, d]), diff: 1, day: S.DAYS ? S.DAYS[this.sky] : {} });
      this.events = []; this.players = new Map(); this.phase = 'wait'; this.phaseT = 0; this.timeLeft = CFG.matchSecs || S.MATCH; this.overtime = false; this.tick = 0; this.acc = 0;
      this.last = performance.now(); this.iv = setInterval(() => { const t = performance.now(); const dt = Math.min(.25, (t - this.last) / 1000); this.last = t; this.update(dt) }, 1000 / 60);
    }
    join(client, options) {
      const S = this.S;
      if ((+options.pv || 0) !== (S.PROTO || 0)) return 'ver';
      if (options.rejoin) { for (const p of this.players.values()) if (p.token === options.rejoin && !p.local) { if (p.connected) { try { p.client.kick && p.client.kick() } catch (e) { } } this.reattach(p, client); return true } if (this.phase !== 'wait') return false }
      // after a match a newcomer may take a bot's seat, so the next rematch has them in
      if (this.phase === 'end') {
        const taken = new Set([...this.players.values()].map(p => p.car));
        const seat = this.m.cars.find(c => c.bot && !taken.has(c));
        if (!seat) return 'full';
        const c = seat; c.bot = false; c.human = true; c.spd = 1; c.ai = { t: 0 }; c.name = clean(options.name) || 'Oyuncu'; c.char = CHARS.includes(options.char) ? options.char : 'pirpir'; c.alt = Math.max(0, Math.min(1e7, +options.alt || 0)) | 0; c.fe = S.feClean ? S.feClean(options.fe) : null; c.kickN = 0; c.jumpN = 0; c.pwN = 0;
        const p = { client, team: c.team, car: c, connected: true, token: client.token, seen: performance.now() }; this.players.set(client.id, p);
        client.send('hello', { team: c.team, code: this.code || null, botWait: 0, pv: S.PROTO }); if (this.endMsg) client.send('end', Object.assign({ wait: 1 }, this.endMsg));
        this.broadcast('info', { t: 'seat', team: c.team, c: c.id, name: c.name }); return true;
      }
      if (this.phase !== 'wait') return 'busy';
      if (this.m.cars.length >= this.max) return 'full';
      const team = this.teamFor(this.m.cars.filter(c => !c.bot).length);
      const char = CHARS.includes(options.char) ? options.char : 'pirpir';
      const car = this.m.addCar(team, { name: clean(options.name) || (team ? '2. Oyuncu' : '1. Oyuncu'), char });
      car.alt = Math.max(0, Math.min(1e7, +options.alt || 0)) | 0;
      car.fe = S.feClean ? S.feClean(options.fe) : null;
      car.kickN = 0; car.jumpN = 0; car.pwN = 0;
      const p = { client, team, car, connected: true, token: client.token, seen: performance.now() };
      this.players.set(client.id, p);
      client.send('hello', { team, code: this.code || null, botWait: this.friend ? 0 : 1, pv: S.PROTO });
      this.lobby();
      if (this.m.cars.length >= this.max) this.begin();
      return true;
    }
    // team layout for 2v2 rooms: 'mix' puts people on alternating teams (bots fill the gaps), 'same' puts the first two together
    teamFor(i) { return this.max <= 2 ? (i ? 1 : 0) : this.layout === 'same' ? (i < 2 ? 0 : 1) : i % 2 }
    setLayout(l) {
      if (this.phase !== 'wait' || this.max <= 2 || (l !== 'mix' && l !== 'same')) return; this.layout = l; let i = 0;
      for (const p of this.players.values()) { const t = this.teamFor(i++); p.team = t; p.car.team = t; if (p.connected) p.client.send('hello', { team: t, code: this.code || null, botWait: 0, pv: this.S.PROTO }) }
      this.lobby();
    }
    lobby() { const L = this.m.cars.map(c => ({ team: c.team, name: c.name })); for (const p of this.players.values()) if (p.connected) p.client.send('lobby', { n: L.length, max: this.max, list: L, layout: this.layout || 'mix', sp: this.speed }) }
    reattach(p, client) {
      this.players.delete(p.client.id); p.client = client; p.connected = true; p.seen = performance.now(); this.players.set(client.id, p);
      const c = p.car; c.bot = false; c.human = true; c.spd = 1; c.ai = { t: 0 }; c.lag = 0; Object.assign(c.inp, { x: 0, z: 0, boost: false, kick: false, jump: false, pw: false });
      client.send('hello', { team: p.team, code: this.code || null, botWait: 0, pv: this.S.PROTO });
      if (this.phase === 'end' && this.endMsg) { client.send('end', this.endMsg); return }
      // a fresh page coming back mid-match (after a reload) needs the line-up; one still in the match ignores it
      if (this.phase !== 'wait' && this.startMsg) client.send('start', Object.assign({ me: p.car.id, re: 1 }, this.startMsg));
      this.broadcast('info', { t: 'back', team: p.team, c: p.car.id });
    }
    addBot() {
      if (this.m.cars.length >= this.max) return;
      const n0 = this.m.cars.filter(c => c.team === 0).length, n1 = this.m.cars.filter(c => c.team === 1).length;
      const team = n0 <= n1 ? 0 : 1;
      const bot = this.m.addCar(team, { name: BOT_NAMES[(Math.random() * BOT_NAMES.length) | 0], char: CHARS[(Math.random() * CHARS.length) | 0], bot: { diff: 1 } });
      if (this.S.feClean) bot.fe = [2, 2, 2, 2, 2];
      bot.human = false;
    }
    fill() { if (this.phase !== 'wait') return; while (this.m.cars.length < this.max) this.addBot(); this.begin() }
    begin() {
      if (this.phase !== 'wait') return;
      if (this.S.setArena) this.S.setArena(this.max > 2);
      this.m.cars.sort((a, b) => a.team - b.team); this.m.cars.forEach((c, i) => c.id = i);
      for (const p of this.players.values()) p.slot = p.car.id;
      this.m.kickoff(); this.phase = 'countdown'; this.phaseT = 0;
      this.startMsg = { sp: this.speed, sky: this.sky, cars: this.m.cars.map(c => ({ team: c.team, name: c.name, char: c.char, bot: c.bot, alt: c.bot ? 0 : (c.alt | 0), pers: c.bot && c.ai && c.ai.P ? c.ai.P.name : null })) };
      for (const p of this.players.values()) if (p.connected) p.client.send('start', Object.assign({ me: p.car.id }, this.startMsg));
    }
    // relay links get every other snapshot (15 a second) with the skipped events carried over
    broadcast(t, d) {
      for (const p of this.players.values()) {
        if (!p.connected) continue; const cl = p.client;
        if (t === 's' && cl.relay) {
          cl.sn = (cl.sn || 0) + 1;
          if (cl.sn % 2) { if (d.e) (cl.pe || (cl.pe = [])).push(...d.e); continue }
          if (cl.pe && cl.pe.length) { const e = cl.pe.concat(d.e || []); cl.pe = null; cl.send(t, Object.assign({}, d, { e })); continue }
        }
        cl.send(t, d);
      }
    }
    msg(client, t, d) {
      const p = this.players.get(client.id); if (!p) return; p.seen = performance.now();
      if (t === 'in') this.input(p, d);
      else if (t === 'ping') client.send('pong', d);
      else if (t === 'bot') { if (this.phase === 'wait') this.fill() }
      else if (t === 'layout') { if (p.local && d) this.setLayout(d.l) }
      else if (t === 'speed') { if (p.local && d && this.phase === 'wait') { const v = +d.v; if (v >= .8 && v <= 1.35) { this.speed = v; this.lobby() } } }
      else if (t === 'rematch') { if (p.local) this.rematch() }
      else if (t === 'emo') this.emo(p, d);
    }
    input(p, d) {
      if (!d) return; const c = p.car; let x = +d.x || 0, z = +d.z || 0; const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l }
      if (c.bot) return;
      c.inp.x = x; c.inp.z = z; c.inp.boost = !!d.b;
      if ((d.k | 0) > c.kickN) { c.kickN = d.k | 0; if (this.phase === 'play') { c.inp.kick = true; c.inp.ks = Array.isArray(d.s) && [1, 2, 3].includes(d.s[0] | 0) ? { t: d.s[0] | 0, c: Math.max(-1, Math.min(1, +d.s[1] || 0)) } : null; c.lag = p.local ? 0 : Math.max(0, Math.min(.3, +d.l || 0)) } }
      if ((d.j | 0) > c.jumpN) { c.jumpN = d.j | 0; if (this.phase === 'play') c.inp.jump = true }
      if ((d.p | 0) > c.pwN) { c.pwN = d.p | 0; if (this.phase === 'play') c.inp.pw = true }
    }
    emo(p, d) {
      if (!d || this.phase === 'wait' || this.phase === 'end') return; const k = d.k | 0; if (k < 0 || k > 3 || k !== +d.k) return;
      const t = Date.now(); if (p.emoT && t - p.emoT < 2500) return; p.emoT = t; this.events.push(['emo', { c: p.car.id, k }]);
    }
    leave(client, consented) {
      const p = this.players.get(client.id); if (!p || !p.connected) return;
      p.connected = false;
      if (this.phase === 'end') return;
      if (this.phase === 'wait') { this.players.delete(client.id); { this.m.cars = this.m.cars.filter(c => c !== p.car); if (this.max > 2) this.setLayout(this.layout || 'mix'); else this.lobby() } return }
      this.m.makeBot(p.car, { diff: 1 }); p.car.human = false;
      this.broadcast('info', { t: consented ? 'left' : 'drop', team: p.team, c: p.car.id });
    }
    update(dt) {
      const now = performance.now();
      for (const p of this.players.values()) if (p.connected && !p.local && now - p.seen > SILENT * 1000) { this.leave(p.client, false); try { p.client.kick && p.client.kick() } catch (e) { } }
      this.phaseT += dt;
      // keep quiet links alive while people wait in the room (no match messages flow yet)
      this.hbT = (this.hbT || 0) - dt; if (this.hbT <= 0) { this.hbT = 1; if (this.phase === 'wait' || this.phase === 'end') this.broadcast('hb', 0) }
      if (this.phase === 'wait') { if (!this.friend && this.phaseT > this.botWait) this.fill(); return }
      if (this.phase === 'countdown') { if (this.phaseT >= 3) { this.phase = 'play'; this.phaseT = 0 } }
      else if (this.phase === 'play') {
        this.acc += dt * this.speed; let n = 0;
        while (this.acc >= this.S.STEP && n < 12) {
          this.acc -= this.S.STEP; n++;
          const g = this.m.step(this.S.STEP, { bots: true, lockKick: this.phaseT < 1.5 });
          if (g >= 0) { this.phase = 'goal'; this.phaseT = 0; break }
        }
        if (this.phase === 'play') {
          this.timeLeft += this.overtime ? dt : -dt;
          if (!this.overtime && this.timeLeft <= 0) { this.timeLeft = 0; if (this.m.score[0] === this.m.score[1]) { this.overtime = true; this.events.push(['overtime', {}]) } else this.finish() }
        }
      } else if (this.phase === 'goal') {
        if (this.phaseT > 3) { if (this.overtime || this.timeLeft <= 0) this.finish(); else { this.m.kickoff(); this.phase = 'countdown'; this.phaseT = 1.5 } }
      }
      this.tick++;
      if (this.phase !== 'end' && this.tick % 2 === 0) this.snap();
    }
    snap() {
      const s = this.m.snap();
      s.ph = this.phase; s.pt = Math.round(this.phaseT * 100) / 100; s.tl = Math.round(this.timeLeft * 10) / 10; s.ot = this.overtime ? 1 : 0; s.sc = this.m.score; s.k = Math.round(performance.now() * .06); if (this.m.day && this.m.day.wind) s.w = Math.round(this.S.windAt(this.m.day, this.m.t) * 10) / 10;
      if (this.events.length) { s.e = this.events; this.events = [] }
      this.broadcast('s', s);
    }
    finish() {
      if (this.phase === 'end') return;
      this.phase = 'end'; this.snap();
      this.endMsg = { sc: this.m.score.slice(), touches: this.m.cars.map(c => c.tc) };
      this.broadcast('end', this.endMsg);
      clearTimeout(this.idleTO); this.idleTO = setTimeout(() => this.close(), 15 * 60000);
    }
    // same people, same room, a fresh match; anyone who left is played by a bot
    rematch() {
      if (this.phase !== 'end' || this.closed) return; clearTimeout(this.idleTO);
      const S = this.S, m = this.m;
      for (const p of this.players.values()) if (!p.connected && !p.local && !p.car.bot) { m.makeBot(p.car, { diff: 1 }) }
      for (const c of m.cars) { if (c.bot) c.human = false; c.kickN = c.kickN || 0; c.tc = 0; c.pw = null; c.ice = 0; c.frz = 0; c.lag = 0; c.boost = 34 }
      m.score = [0, 0]; m.goalT = [0, 0]; m.t = 0; m.bh = null; if (m.pwReset) m.pwReset(); else m.pw = { orb: null, next: 15, gwK: [1, 1], gwT: [0, 0], mag: null, magT: 0 };
      Object.assign(m.ball, { heat: 0, comet: false, cometT: 0, hidden: false, last: -1, lc: null, kind: null, kx: null });
      if (S.skyNew) m.sky = S.skyNew(); if (!m.pwReset) for (const o of m.orbs) o.t = 0;
      this.events = []; this.timeLeft = CFG.matchSecs || S.MATCH; this.overtime = false; this.endMsg = null; this.phase = 'wait'; this.acc = 0;
      this.begin();
    }
    close() {
      if (this.closed) return; this.broadcast('closed', 0); clearInterval(this.iv); clearTimeout(this.idleTO); this.closed = true;
      if (this.onClose) setTimeout(this.onClose, 1500)
    }
  }

  // ---- relay: public MQTT brokers over secure WebSockets, used when two phones cannot reach each other directly
  const RELAYS = CFG.relays || ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
  const RT = code => 'skb1nn/' + code;
  // connect to up to `max` brokers; stop waiting 2.5 s after the first one answers
  const mqttTry = (urls, max) => new Promise(res => {
    const out = []; let left = urls.length, fin = false, t2 = null;
    const done = () => { if (fin) return; fin = true; clearTimeout(t2); res(out.slice()) };
    for (const u of urls) MqttLite.connect(u, { clientId: 'skb', timeout: 7000 }).then(c => { if (fin || out.length >= max) { c.end(); return } out.push(c); if (out.length >= max) done(); else if (!t2) t2 = setTimeout(done, 2500) }).catch(() => { }).finally(() => { if (--left === 0) done() });
  });
  const mqttFirst = urls => new Promise(res => {
    let done = false, left = urls.length;
    for (const u of urls) MqttLite.connect(u, { clientId: 'skb', timeout: 7000 }).then(c => { if (done) c.end(); else { done = true; res(c) } }).catch(() => { if (--left === 0 && !done) res(null) });
  });
  const openPeer = (id) => new Promise((res, rej) => {
    if (!window.Peer) return rej(new Error('webrtc'));
    const p = id ? new Peer(id, peerOpts()) : new Peer(peerOpts());
    const to = setTimeout(() => { try { p.destroy() } catch (e) { } rej(new Error('timeout')) }, 6000);
    let up = false;
    p.on('open', () => { up = true; clearTimeout(to); res(p) });
    // before it opens an error means no link; after that (e.g. the sign-in server blinked) live links stay and we only sign in again
    p.on('error', e => { if (up) { dbg('peer error after open', e && e.type); return } clearTimeout(to); try { p.destroy() } catch (_) { } rej(e) });
  });

  // the phone that opens the room: its own game talks to the match directly, friends come in over WebRTC or the relay
  async function hostRoom(opt, friend) {
    const S = await sim();
    const room = new Room();
    const host = new HostRoom(S, { friend, max: opt.max === 4 ? 4 : 2, sky: opt.sky }); host.dev = opt.dev || null;
    const onHide = e => { if (!e.persisted) host.close() }; window.addEventListener('pagehide', onHide);
    const local = { id: 'local', token: room.reconnectionToken, send: (t, d) => queueMicrotask(() => room.recv(t, d)) };
    room.sendFn = (t, d) => host.msg(local, t, d);
    let peer = null, mqs = [];
    host.onClose = () => { window.removeEventListener('pagehide', onHide); clearInterval(host.peerIv); document.removeEventListener('visibilitychange', onVis); try { peer && peer.destroy() } catch (e) { } for (const c of mqs) c.end() };
    // the room's phone was in the background (iOS stops its timers): nobody counts as gone for that, and the links are opened again
    const onVis = () => { if (document.hidden || host.closed) return; const t = performance.now(); host.last = t; for (const p of host.players.values()) p.seen = t; try { if (peer && !peer.destroyed && peer.disconnected) peer.reconnect() } catch (e) { } };
    document.addEventListener('visibilitychange', onVis);
    room.closeFn = () => { host.close() };
    const incoming = (cl, kickFn) => {
      let joined = false;
      return {
        data(m) {
          if (!Array.isArray(m)) return; const [t, d] = m;
          if (!joined) { if (t !== 'join') return; dbg('host join', cl.id, d && d.name, d && d.rejoin); cl.token = String((d && d.token) || rid()); const r = host.join(cl, d || {}); joined = r === true; if (!joined) { cl.send(r === 'busy' ? 'busy' : r === 'self' ? 'self' : r === 'ver' ? 'ver' : 'full', { pv: host.S.PROTO }); setTimeout(kickFn, 300) } return }
          if (t === 'bye') { if (joined) { joined = false; host.leave(cl, true) } return }
          host.msg(cl, t, d);
        },
        gone(polite) { if (joined) { joined = false; host.leave(cl, !!polite) } }
      };
    };
    if (friend) {
      host.code = String(opt.code || '').toUpperCase();
      // open both ways at once; the room is ready as soon as one works, the other joins in when it arrives
      const relayG = new Map();
      const addPeer = p => {
        if (host.closed) { try { p.destroy() } catch (e) { } return } peer = p;
        peer.on('connection', conn => {
          const cl = { id: rid(), token: null, send: (t, d) => { try { if (conn.open) conn.send([t, d]) } catch (e) { } }, kick: () => { try { conn.close() } catch (e) { } } };
          const h = incoming(cl, cl.kick);
          conn.on('data', h.data); conn.on('close', h.gone); conn.on('error', h.gone);
        });
        // the signalling link can drop on a phone; open matches keep running and the code is taken again
        peer.on('disconnected', () => { if (!host.closed) setTimeout(() => { try { if (!peer.destroyed && peer.disconnected) peer.reconnect() } catch (e) { } }, 1000) });
        host.peerIv = setInterval(() => { if (host.closed) { clearInterval(host.peerIv); return } try { if (!peer.destroyed && peer.disconnected) peer.reconnect() } catch (e) { } }, 4000);
      };
      const addMq = mq => {
        if (host.closed || mqs.some(o => o.url === mq.url && !o.closed)) { mq.end(); return } mqs.push(mq);
        mq.subscribe(RT(host.code) + '/h');
        mq.onMessage((topic, raw) => {
          let o; try { o = JSON.parse(raw) } catch (e) { return } if (!o || typeof o.f !== 'string' || !Array.isArray(o.m)) return;
          // a phone may knock on several brokers at once: the first broker its join arrives on is the one we answer on
          const key = o.f; let g = relayG.get(key);
          if (g && g.mq !== mq) { if (!g.mq.closed) return; g.mq = mq }
          if (!g) {
            if (o.m[0] !== 'join') return;
            const out = RT(host.code) + '/g/' + o.f.replace(/[^a-z0-9]/gi, '').slice(0, 16);
            const cl = { id: rid(), token: null, relay: true, send: (t, d) => { const g2 = relayG.get(key); (g2 ? g2.mq : mq).publish(out, JSON.stringify([t, d])) }, kick: () => { const g2 = relayG.get(key); (g2 ? g2.mq : mq).publish(out, JSON.stringify(['bye', 0])); relayG.delete(key) } };
            g = { cl, mq, h: incoming(cl, () => relayG.delete(key)) }; relayG.set(key, g);
          }
          if (o.m[0] === 'bye') { g.h.gone(true); relayG.delete(key); return }
          g.h.data(o.m);
        });
        mq.onclose = () => { for (const [k, g] of relayG) if (g.mq === mq) { g.h.gone(); relayG.delete(k) }
          mqs = mqs.filter(o => o !== mq); if (!host.closed) setTimeout(() => { if (!host.closed) MqttLite.connect(mq.url, { clientId: 'skb', timeout: 7000 }).then(addMq, () => { }) }, 3000) };
      };
      let ready = null; const readyP = new Promise(r => ready = r); let fails = 0;
      const fail = () => { if (++fails >= 1 + RELAYS.length) ready() };
      openPeer(PFX + host.code).then(p => { addPeer(p); if (mqs.length || fails >= RELAYS.length) ready(); setTimeout(ready, 2500) }, fail);
      for (const u of RELAYS) MqttLite.connect(u, { clientId: 'skb', timeout: 7000 }).then(mq => { addMq(mq); if (peer) ready(); setTimeout(ready, 3500) }, fail);
      setTimeout(ready, 9000);
      await readyP;
      if (!peer && !mqs.length) { host.close(); throw new Error('nonet') }
    }
    host.local = local;
    host.join(local, Object.assign({}, opt, { pv: pvNow() }));
    for (const p of host.players.values()) if (p.client === local) p.local = true;
    room.host = host; room.ways = (peer ? 'direct' : '') + (mqs.length ? '+relay' + mqs.length : '');
    return room;
  }

  // a friend's phone: first tries to reach the room's phone directly, then through the relay
  function guestCommon(room, link, token, opt) {
    let gotHello = false, started = !!token, lastMsg = performance.now();
    const helloP = new Promise((res, rej) => {
      const to = setTimeout(() => rej(new Error('nohello')), 7000);
      link.onData(m => {
        if (!Array.isArray(m)) return; lastMsg = performance.now(); const [t, d] = m;
        if (t === 'full' || t === 'busy' || t === 'self' || t === 'ver') { clearTimeout(to); rej(new Error(t === 'ver' && d && +d.pv < pvNow() ? 'verhost' : t)); return }
        if (t === 'bye') { lost('bye'); return }
        if (t === 'closed') { room.closedByHost = true; lost('closed', 4001); return }
        if (t === 'hello' && !gotHello) { if ((+(d && d.pv) || 0) !== pvNow()) { clearTimeout(to); rej(new Error((+(d && d.pv) || 0) < pvNow() ? 'verhost' : 'ver')); try { link.send(['bye', 0]) } catch (e) { } return } gotHello = true; clearTimeout(to); res() }
        if (t === 'start') started = true;
        room.recv(t, d);
      });
    });
    room.sendFn = (t, d) => link.send([t, d]); room.via = link.kind;
    const watch = setInterval(() => { room.sendFn('hb', 0); if (gotHello && performance.now() - lastMsg > (started ? SILENT : 12) * 1000) lost('silent') }, 1000);
    room.closeFn = () => { clearInterval(watch); link.close(true) };
    const lost = (why, code) => { dbg('guest lost', link.kind, why && why.type || why); if (room.left) return; clearInterval(watch); link.close(false); room.drop(code) };
    link.onClose(() => lost('close'));
    room.sendFn('join', Object.assign({}, opt, { token: room.reconnectionToken, rejoin: token || null, pv: pvNow() }));
    return helloP.catch(e => { room.left = true; clearInterval(watch); link.close(false); throw e });
  }
  async function directLink(code) {
    const peer = await openPeer(null);
    const conn = await new Promise((res, rej) => {
      const c = peer.connect(PFX + code, { reliable: true, serialization: 'json' });
      const to = setTimeout(() => rej(new Error('noroom')), CFG.directWait || 5500);
      peer.on('error', e => { clearTimeout(to); rej(e) });
      c.on('open', () => { clearTimeout(to); res(c) });
    }).catch(e => { try { peer.destroy() } catch (_) { } throw e });
    return { kind: 'direct', _conn: conn,
      send: m => { try { if (conn.open) conn.send(m) } catch (e) { } },
      onData: f => conn.on('data', f), onClose: f => { conn.on('close', f); conn.on('error', f) },
      close: polite => { if (polite) { try { if (conn.open) conn.send(['bye', 1]) } catch (e) { } } setTimeout(() => { try { conn.close() } catch (e) { } setTimeout(() => { try { peer.destroy() } catch (e) { } }, 200) }, polite ? 120 : 0) } };
  }
  async function relayLink(code, skip) {
    const urls = RELAYS.filter(u => !(skip || []).includes(u)); if (!urls.length) throw new Error('norelay');
    // talk through every broker that answers until the room's phone replies on one; then keep only that one
    let mqs = await mqttTry(urls, 3); if (!mqs.length) throw new Error('norelay');
    const gid = rid() + rid(), base = RT(code);
    let onD = null, onC = null, shut = false, won = null;
    const pick = mq => { if (won) return; won = mq; for (const o of mqs) if (o !== mq) o.end(); mqs = [mq] };
    for (const mq of mqs) {
      mq.subscribe(base + '/g/' + gid);
      mq.onMessage((t, raw) => { let m; try { m = JSON.parse(raw) } catch (e) { return } if (won && won !== mq) return; pick(mq); if (onD) onD(m) });
      mq.onclose = () => { if (shut) return; if (won === mq || (!won && mqs.every(o => o.closed))) { if (onC) onC() } };
    }
    const pub = (m) => { for (const mq of (won ? [won] : mqs)) mq.publish(base + '/h', JSON.stringify({ f: gid, m })) };
    return { kind: 'relay', get url() { return (won || mqs[0]).url }, _conn: { close: () => { for (const mq of mqs) mq.end(); if (onC) onC() }, get open() { return mqs.some(mq => !mq.closed) } },
      send: m => pub(m),
      onData: f => { onD = f }, onClose: f => { onC = f },
      close: polite => { shut = true; if (polite) pub(['bye', 0]); setTimeout(() => { for (const mq of mqs) mq.end() }, 150) } };
  }
  async function guestRoom(opt, token, prefer) {
    const code = String(opt.code || '').toUpperCase();
    const order = prefer === 'relay' || CFG.forceRelay ? ['relay', 'direct'] : ['direct', 'relay'];
    // the relay connection is opened at the same time, so a failed direct try costs only a few seconds
    let relP = relayLink(code).catch(e => null), last = null, used = false;
    const tried = [];
    const kinds = []; for (const k of order) { if (k === 'direct' && CFG.forceRelay) continue; kinds.push(k); if (k === 'relay') kinds.push('relay2', 'relay3') }
    for (const kind of kinds) {
      let link; try { if (kind === 'direct') link = await directLink(code); else if (kind === 'relay') { link = await relP; used = true; if (!link) throw new Error('norelay') } else { if (!tried.length) continue; link = await relayLink(code, tried) } } catch (e) { last = e; continue }
      if (link.url) tried.push(link.url);
      const room = new Room(); if (token) room.reconnectionToken = token;
      try { await guestCommon(room, link, token, opt) } catch (e) { last = e; if (['full', 'busy', 'self', 'ver', 'verhost'].includes(e.message)) { if (!used) relP.then(l => l && l.close(false)); throw e } continue }
      room._conn = link._conn; room.code = code; room.way = kind === 'direct' ? 'direct' : 'relay';
      if (!used) relP.then(l => l && l.close(false));
      return room;
    }
    throw last || new Error('noroom');
  }

  // same entry points as Colyseus.Client
  class Client {
    constructor() { }
    async create(kind, opt) { return hostRoom(opt, true) }
    async join(kind, opt) { this.lastOpt = opt; const r = await guestRoom(opt, opt.rejoin || null); this.way = r.way; return r }
    async joinOrCreate(kind, opt) { return hostRoom(opt, false) }
    async reconnect(token) { if (!this.lastOpt) throw new Error('host'); const r = await guestRoom(this.lastOpt, token, this.way); this.way = r.way; return r }
  }
  window.SkyP2P = { Client, PFX };
  if (!window.Colyseus) window.Colyseus = { Client };
})();
