// SkyBall "Çini Ada" görsel demosu. Fizik ve bot: oyunun kendi sim.js'i (kopya). Adres: ?sade=1 zayıf telefon kipi, ?kalite=1 tam kip.
import * as T from 'three';
import { GLTFLoader } from './lib/GLTFLoader.js'; import { KTX2Loader } from './lib/KTX2Loader.js'; import { MeshoptDecoder } from './lib/meshopt_decoder.module.js';
import * as G from './golge.js'; import { Match, STEP, HX, HZ, GD, BR } from './lib/sim.js';
const Q = new URLSearchParams(location.search), $ = i => document.getElementById(i), damp = (k, dt) => 1-Math.exp(-k*dt), kis = (v, a, b) => v < a ? a : v > b ? b : v;
const tuval = $('c'), R = new T.WebGLRenderer({ canvas: tuval, antialias: true, powerPreference: 'high-performance' });
R.toneMapping = T.NoToneMapping; R.outputColorSpace = T.LinearSRGBColorSpace; R.autoClear = false; R.info.autoReset = false; R.setClearColor(0x9fc4d8, 1);
let sade = Q.has('sade'); const S = new T.Scene(), K = new T.PerspectiveCamera(56, 2, .3, 700); S.matrixWorldAutoUpdate = true;
const gunes = new T.Vector3(-.42, .62, -.74).normalize(), nes = [new T.Vector4(0, 0, .01, 99), new T.Vector4(0, 0, .01, 99), new T.Vector4(0, 0, .01, 99)];
const U = { uCevre: { value: null }, uIsik: { value: null }, uGolge: { value: null }, uGolgeM: { value: new T.Matrix4() }, uZaman: { value: 0 }, uPoz: { value: 1.08 }, uGunes: { value: gunes }, uNes: { value: nes }, uGizle: { value: new T.Vector2(1, 0) } };
const hepsi = []; const mal = (v, f, u = {}, d = {}, o = {}) => { const m = new T.ShaderMaterial({ vertexShader: v, fragmentShader: f, uniforms: { ...U, ...u }, defines: { ...d }, ...o }); hepsi.push(m); return m; };
const kipAyar = () => { for (const m of hepsi) { if (sade) { delete m.defines.GOLGE; m.defines.DOGRUDAN = 1; } else { m.defines.GOLGE = 1; delete m.defines.DOGRUDAN; } m.needsUpdate = true; } };

// ---------- yükleme
const ktx = new KTX2Loader().setTranscoderPath('./lib/').detectSupport(R), gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), ani = Math.min(8, R.capabilities.getMaxAnisotropy());
let biten = 0; const say = p => p.then(x => { biten++; $('dolu').style.width = biten/18*100+'%'; return x; });
const kt = (a, an = 1) => say(ktx.loadAsync(`./varlik/${a}.ktx2`)).then(t => { t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = an; t.needsUpdate = true; return t; });
const wp = (a, mip) => say(new T.TextureLoader().loadAsync(`./varlik/${a}.webp`)).then(t => { t.wrapS = T.RepeatWrapping; t.colorSpace = T.NoColorSpace; t.generateMipmaps = mip; t.minFilter = mip ? T.LinearMipmapLinearFilter : T.LinearFilter; return t; });
const [dunya, oyuncu, isik, cini, cini_n, serit, serit_n, tas, tas_n, kaya, kaya_n, top, top_n, cim, cim_n, su_n, gok, cevre] = await Promise.all([say(gl.loadAsync('./varlik/dunya.glb')), say(gl.loadAsync('./varlik/oyuncu.glb')), kt('isik'), kt('cini', 4), kt('cini_n', 4), kt('serit', ani), kt('serit_n', ani), kt('tas', ani), kt('tas_n', 4), kt('kaya', 2), kt('kaya_n', 2), kt('top', 4), kt('top_n', 4), kt('cim', ani), kt('cim_n', 4), kt('su_n', 2), wp('gok', false), wp('cevre', true)]);
isik.wrapS = isik.wrapT = T.ClampToEdgeWrapping; U.uCevre.value = cevre; U.uIsik.value = isik;

// ---------- durgun dünya
const v = x => ({ value: x }), dk = (d, n, k) => mal(G.DUNYA_V, G.DUNYA_F, { uDoku: v(d), uNor: v(n), uNk: v(k) }), cift = { side: T.DoubleSide };
const zm = (d, n, k, df) => mal(G.ZEMIN_V, G.ZEMIN_F, { uDoku: v(d), uNor: v(n), uNk: v(k) }, df), boya = mal(G.DUNYA_V, G.DUNYA_F, {}, { BOYA: 1 }, cift);
const MD = { tas: dk(tas, tas_n, .8), serit: dk(serit, serit_n, .7), cini: dk(cini, cini_n, .7), kaya: dk(kaya, kaya_n, 1), boya_a: boya, boya_b: boya, boya_u: boya, cim: zm(cim, cim_n, .5, {}), teras: zm(tas, tas_n, .7, { TERAS: 1 }), bahce: zm(cim, cim_n, .6, { BAHCE: 1 }),
  su: mal(G.SU_V, G.SU_F, { uNor: v(su_n), uDoku: v(cini) }), selale: mal(G.SU_V, G.SU_F, { uNor: v(su_n), uDoku: v(cini) }, { SELALE: 1 }, { transparent: true, depthWrite: false, side: T.DoubleSide }) };
MD.tas.side = MD.cini.side = MD.kaya.side = T.DoubleSide;
const hazirla = g => { if (g.attributes.color) { g.setAttribute('aRenk', g.attributes.color); g.deleteAttribute('color'); } if (g.attributes._mat) { g.setAttribute('aMat', g.attributes._mat); g.deleteAttribute('_mat'); } return g; };
dunya.scene.updateMatrixWorld(true); const durgun = []; dunya.scene.traverse(o => { if (o.isMesh) durgun.push(o); });
for (const o of durgun) { const ad = (o.name in MD ? o.name : o.parent.name); hazirla(o.geometry); o.material = MD[ad]; const m = new T.Mesh(o.geometry, MD[ad]); m.name = ad; m.matrixAutoUpdate = false; m.matrix.copy(o.matrixWorld); m.renderOrder = { cim: 3, teras: 2, bahce: 2, selale: 30 }[ad] ?? 1; S.add(m); }
const gokM = mal(G.GOK_V, G.GOK_F, { uGok: v(gok), uNor: v(su_n), uTersIz: v(new T.Matrix4()) }, {}, { depthWrite: false, depthFunc: T.LessEqualDepth }), ucgen = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
{ const m = new T.Mesh(ucgen, gokM); m.frustumCulled = false; m.renderOrder = 20; S.add(m); }

// ---------- çim yaprakları
const OTN = 104, OTB = 11, otA = OTN*OTN, otB = 31, otG = new T.InstancedBufferGeometry(), otU = { uOrta: v(new T.Vector4(0, 0, otB, otB/OTN*1.5)), uBoy: v(new T.Vector2(17, 27)) };
{ const a = []; for (let i = 0; i < OTB; i++) a.push(i, -1, 0, i, 1, 0, i, 0, 1); otG.setAttribute('aYap', new T.BufferAttribute(new Float32Array(a), 3)); otG.setAttribute('position', new T.BufferAttribute(new Float32Array(OTB*9), 3));
  const y = new Float32Array(otA*4); let s = 7; const r = () => (s = s*16807%2147483647)/2147483647; const sr = [...Array(otA).keys()]; for (let i = otA-1; i > 0; i--) { const j = r()*(i+1)|0; [sr[i], sr[j]] = [sr[j], sr[i]]; }
  for (let k = 0; k < otA; k++) { const i = sr[k]; y.set([(i%OTN)/OTN, (i/OTN|0)/OTN, r(), 0], k*4); } otG.setAttribute('aYer', new T.InstancedBufferAttribute(y, 4)); otG.instanceCount = otA; }
const ot = new T.Mesh(otG, mal(G.OT_V, G.OT_F, otU, { TEK: 1 }, cift)); ot.frustumCulled = false; ot.renderOrder = 4; S.add(ot);

// ---------- Pırpır ve top
const parca = {}; oyuncu.scene.updateMatrixWorld(true); oyuncu.scene.traverse(o => { if (o.isMesh) parca[o.name in { govde: 1, kanatL: 1, kanatR: 1, anten: 1, goz: 1, top: 1 } ? o.name : o.parent.name] = { g: hazirla(o.geometry), m: o.matrixWorld.clone() }; });
const MILY = { govde: [0, 0, 0], goz: null, kanatL: [-.12, 1.55, -.80], kanatR: [-.12, 1.55, .80], anten: [-.12, 2.10, 0] };
{ const el = .10, r = .95, x = 1.04*r*Math.cos(el), y = 1.2+.93*r*Math.sin(el); MILY.goz = [x, y, 0]; }
function pirpir(takim, boyaM) {
  const k = new T.Group(), ic = new T.Group(), m = mal(G.CANLI_V, G.CANLI_F, { uTakim: v(new T.Color(takim)), uBoya: v(boyaM), uIsi: v(0) }, {}, cift), mk = mal(G.CANLI_V, G.CANLI_F, { uTakim: v(new T.Color(takim)), uBoya: v(boyaM), uIsi: v(0) }, { KANAT: 1 }, cift), P = {}; k.add(ic); S.add(k); k.scale.setScalar(.97);
  for (const ad in MILY) { const g = new T.Group(), me = new T.Mesh(parca[ad].g, ad.startsWith('kanat') ? mk : m); g.position.set(...MILY[ad]); me.matrixAutoUpdate = false; me.matrix.makeTranslation(-MILY[ad][0], -MILY[ad][1], -MILY[ad][2]).multiply(parca[ad].m); me.layers.enable(1); me.renderOrder = 0; g.add(me); ic.add(g); P[ad] = g; }
  return { k, ic, P, m, an: 0, ax: 0, av: 0, sq: 1, sv: 0, eg: 0, yat: 0, goz: 2, vur: 0, yp: 0, a0: 0 }; }
const birim = new T.Matrix3(), mavi = new T.Matrix3().set(.02, .06, .10, .30, .62, .10, .86, .10, .30);                     // rakip: aynı kuş, turkuaz tüy
const kus = [pirpir('#ff5a1f', birim), pirpir('#19c8f0', mavi)]; const topK = new T.Group(), topM = new T.Mesh(parca.top.g, mal(G.CANLI_V, G.CANLI_F, { uTakim: v(new T.Color(1, 1, 1)), uBoya: v(birim), uIsi: v(0), uDoku: v(top), uNor: v(top_n) }, { TOP: 1 })); topM.matrixAutoUpdate = false; topM.matrix.copy(parca.top.m); topM.layers.enable(1); topK.add(topM); S.add(topK);

// ---------- savrulan yapraklar ve kutlama
const PN = 90, KN = 150, pulG = new T.InstancedBufferGeometry(), aP = new Float32Array((PN+KN)*4), aT = new Float32Array((PN+KN)*4), aC = new Float32Array((PN+KN)*3), RK = [[1, .28, .55], [1, .55, .72], [.98, .30, .08], [.10, .62, .72], [.98, .92, .80], [.08, .16, .62]];
pulG.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -.6, 0, 1, -.6, 0, 1, .6, 0, -1, -.6, 0, 1, .6, 0, -1, .6, 0]), 3));
for (let i = 0; i < PN+KN; i++) { const r = Math.random; aP.set([r()*44, r()*14, r()*40, r()], i*4); aT.set([0, 0, 0, i < PN ? -1 : 1e6], i*4); aC.set(RK[i < PN ? i%2 : i%6], i*3); }
const bP = new T.InstancedBufferAttribute(aP, 4), bT = new T.InstancedBufferAttribute(aT, 4); pulG.setAttribute('aP', bP); pulG.setAttribute('aT', bT); pulG.setAttribute('aC', new T.InstancedBufferAttribute(aC, 3)); pulG.instanceCount = PN+KN; let pulI = 0;
const pulM = mal(G.PUL_V, G.PUL_F, { uAn: v(0) }, {}, cift), pul = new T.Mesh(pulG, pulM); pul.frustumCulled = false; pul.renderOrder = 6; S.add(pul);
function sac(x, y, z, n, h) { for (let i = 0; i < n; i++) { const j = PN+(pulI++%KN), a = Math.random()*6.28, u = Math.random(); aP.set([x, y, z, Math.random()], j*4); aT.set([Math.cos(a)*h*u, h*(.4+Math.random()), Math.sin(a)*h*u, saat], j*4); } bP.needsUpdate = bT.needsUpdate = true; }

// ---------- gölge haritası ve son işlem
const GB = 1024, golgeRT = new T.WebGLRenderTarget(GB, GB, { depthTexture: new T.DepthTexture(GB, GB, T.UnsignedIntType) }); golgeRT.depthTexture.compareFunction = T.LessEqualCompare; golgeRT.depthTexture.minFilter = golgeRT.depthTexture.magFilter = T.LinearFilter; U.uGolge.value = golgeRT.depthTexture;
const gK = new T.OrthographicCamera(-15, 15, 15, -15, 1, 80), derin = new T.ShaderMaterial({ vertexShader: G.DERIN_V, fragmentShader: G.DERIN_F, side: T.DoubleSide, colorWrite: false }); gK.layers.set(1); const yarimM = new T.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
let ana, b1, b2; const tamS = new T.Scene(), tamK = new T.Camera(), tam = new T.Mesh(ucgen); tam.frustumCulled = false; tamS.add(tam);
const ek = (f, u) => new T.ShaderMaterial({ vertexShader: G.TAM_V, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false }), parM = ek(G.PARLAK_F, { uT: v(null), uP: v(new T.Vector2()) }), buM = ek(G.BULAN_F, { uT: v(null), uP: v(new T.Vector2()) }), sonM = ek(G.SON_F, { ...U, uT: v(null), uB: v(null), uPar: v(.55) });
const gec = (m, h) => { tam.material = m; R.setRenderTarget(h); R.render(tamS, tamK); };
let dpr = 0, sinir = 9; function boyut(d) {
  const w = tuval.clientWidth || innerWidth, h = tuval.clientHeight || innerHeight; dpr = d ?? Math.min(devicePixelRatio || 1, sade ? 1.25 : 2, sinir); R.setPixelRatio(dpr); R.setSize(w, h, false); K.aspect = w/h; K.updateProjectionMatrix();
  for (const t of [ana, b1, b2]) t?.dispose(); ana = b1 = b2 = null; if (sade) return; const W = w*dpr|0, H = h*dpr|0, o = { type: T.HalfFloatType, depthBuffer: false }; ana = new T.WebGLRenderTarget(W, H, { type: T.HalfFloatType, samples: 4 }); b1 = new T.WebGLRenderTarget(W>>2, H>>2, o); b2 = new T.WebGLRenderTarget(W>>2, H>>2, o); }
function ciz() {
  R.info.reset(); K.updateMatrixWorld(); gokM.uniforms.uTersIz.value.copy(K.matrixWorld).multiply(K.projectionMatrixInverse); K.getWorldDirection(yon); const l = Math.hypot(yon.x, yon.z) || 1; otU.uOrta.value.x = K.position.x+yon.x/l*15.5; otU.uOrta.value.y = K.position.z+yon.z/l*15.5;
  if (!sade) {
    const fx = (nes[0].x+nes[2].x)/2, fz = (nes[0].y+nes[2].y)/2, br = 30/GB; gK.position.set(Math.round(fx/br)*br, 0, Math.round(fz/br)*br).addScaledVector(gunes, 40); gK.lookAt(gK.position.x-gunes.x, gK.position.y-gunes.y, gK.position.z-gunes.z); gK.updateMatrixWorld();
    U.uGolgeM.value.copy(yarimM).multiply(gK.projectionMatrix).multiply(gK.matrixWorldInverse.copy(gK.matrixWorld).invert()); U.uGolge.value = null; S.overrideMaterial = derin; R.setRenderTarget(golgeRT); R.clear(); R.render(S, gK); S.overrideMaterial = null; U.uGolge.value = golgeRT.depthTexture;
    R.setRenderTarget(ana); R.clear(); R.render(S, K); const p = (t, m, h, x, y) => { m.uniforms.uT.value = t; m.uniforms.uP.value.set(x, y); gec(m, h); };
    p(ana.texture, parM, b1, 1/ana.width, 1/ana.height); p(b1.texture, buM, b2, 1.6/b1.width, 0); p(b2.texture, buM, b1, 0, 1.6/b1.height); sonM.uniforms.uT.value = ana.texture; sonM.uniforms.uB.value = b1.texture; gec(sonM, null);
  } else { R.setRenderTarget(null); R.clear(); R.render(S, K); } }
const yon = new T.Vector3();

// ---------- maç
let saat = 0, bekle = 0, sars = 0, titre = 0; const M = new Match({ ev: olay, diff: 1 }); M.addCar(0, { human: true, name: 'Sen' }); M.addCar(1, { human: false, name: 'Rakip', bot: { diff: 0 } }); for (const o of M.orbs) o.t = 1e9; M.pw.next = 1e9; M.kickoff();
function olay(t, d) {
  if (t === 'kick') { const k = kus[d.c]; k.vur = 1; k.sv -= 5; sac(d.x, d.y, d.z, 10, 5); titre = Math.max(titre, .16); } else if (t === 'jump') { kus[d.c].sv += 5; }
  else if (t === 'goal') { bekle = 2.2; sars = .5; $('skor').innerHTML = `<b class="t">${M.score[0]}</b><i>–</i><b class="m">${M.score[1]}</b>`; const g = $('gol'); g.className = d.team ? 'm ac' : 't ac'; setTimeout(() => g.className = '', 1700); sac(d.x*.93, 2, d.z, 150, 13); } }
const ko = new T.Vector3(-26, 7, 0), kb = new T.Vector3(0, 1, 0); let kyaw = 0; const sq = new T.Quaternion(), se = new T.Vector3();
function kamera(dt) {
  const P = M.cars[0], B = M.ball, bh = B.hidden, bx = (bh ? M.cars[0].p.x : B.p.x)-P.p.x, bz = (bh ? M.cars[0].p.z : B.p.z)-P.p.z, s = Math.hypot(bx, bz), spd = Math.hypot(P.v.x, P.v.z), by = bh ? 1 : B.p.y, bn = kis(1-s/14, 0, 1);
  const rel = Math.atan2(bz, Math.max(Math.abs(bx), .01)*(bx < 0 ? .6 : 1)), hy = kis(rel, -1.2, 1.2)*.42*kis((s-1.5)/7, 0, 1); kyaw += (hy-kyaw)*damp(3.2, dt); const D = 12.5+s*.3+by*.38+spd*.1, H = 6+s*.15+by*.42+spd*.04, w = kis(.4-s*.004, .24, .4), Fx = P.p.x+bx*w, Fz = P.p.z+bz*w, LA = bx < -1 ? -1.5 : 3.5;
  const tx = kis(Fx-Math.cos(kyaw)*D, -(HX+GD+2.5), HX+GD+2.5), tz = kis(Fz-Math.sin(kyaw)*D, -(HZ+1), HZ+1), a = damp(4.2, dt), b = damp(6, dt); ko.x += (tx-ko.x)*a; ko.y += (H-ko.y)*a; ko.z += (tz-ko.z)*a; kb.x += (Fx+LA-kb.x)*b; kb.y += (Math.min(9, 1+by*(.28+.3*bn))-kb.y)*b; kb.z += (Fz-kb.z)*b;
  titre *= Math.exp(-7*dt); K.position.copy(ko); K.position.y += Math.sin(saat*70)*titre*.5; K.position.z += Math.cos(saat*61)*titre*.4; K.lookAt(kb); const gz = U.uGizle.value, ark = Math.abs(ko.x) > 29.5; if (gz.y < .02) gz.x = Math.sign(ko.x) || 1; gz.y = kis(gz.y+(ark && Math.sign(ko.x) === gz.x ? 5 : -5)*dt, 0, 1.01); }
function canlan(dt) {
  M.cars.forEach((c, i) => { const k = kus[i], P = k.P, sp = Math.hypot(c.v.x, c.v.z), h = Math.min(1, sp/23), hava = c.y > .1; k.an += dt*(6+h*11); let da = c.a-k.a0; da = Math.atan2(Math.sin(da), Math.cos(da)); k.a0 = c.a;
    if (!hava && k.yp > .3) k.sv -= 7; k.yp = c.y; k.sv += ((1-k.sq)*190-k.sv*13)*dt; k.sq = kis(k.sq+k.sv*dt, .68, 1.32); k.vur = Math.max(0, k.vur-dt*3.6);
    const zip = hava ? 0 : Math.abs(Math.sin(k.an*.5))*.16*h; k.k.position.set(c.p.x, c.y+zip, c.p.z); k.k.rotation.y = -c.a; k.eg += ((-.20*h-(c.boosting ? .16 : 0)-k.vur*.35)-k.eg)*damp(9, dt); k.yat += (kis(da/dt*.045, -.35, .35)-k.yat)*damp(8, dt); k.ic.rotation.set(k.yat+(hava ? 0 : Math.sin(k.an*.5)*.07*h), 0, k.eg); k.ic.scale.set(2-k.sq > 0 ? 1/Math.sqrt(k.sq) : 1, k.sq, 1/Math.sqrt(k.sq));
    const f = hava ? Math.sin(saat*26)*.75+.25 : Math.sin(k.an)*(.10+.30*h)+.12+(c.boosting ? .3 : 0); P.kanatL.rotation.set(f, h*.35, 0); P.kanatR.rotation.set(-f, -h*.35, 0);
    k.av += ((-k.eg*1.6-k.ax)*95-k.av*6+(c.vy||0)*.0)*dt+(sp-(k.sp||0))*.10; k.sp = sp; k.ax = kis(k.ax+k.av*dt, -.6, .6); P.anten.rotation.set(-k.yat*1.4, 0, -k.ax); k.goz -= dt; if (k.goz < 0) k.goz = 1.6+Math.random()*3; P.goz.scale.y = k.goz < .12 ? .12 : 1; nes[i].set(c.p.x, c.p.z, 1.25, c.y+zip); });
  const b = M.ball; topK.visible = !b.hidden; if (!b.hidden) { topK.position.set(b.p.x, b.p.y, b.p.z); se.set(b.v.z, 0, -b.v.x); const h = se.length(); if (h > .05) topK.quaternion.premultiply(sq.setFromAxisAngle(se.divideScalar(h), h/BR*dt)); } nes[2].set(b.p.x, b.p.z, .9, b.hidden ? 99 : b.p.y-BR); topM.material.uniforms.uIsi.value = b.comet ? 1 : b.heat*.35; }

// ---------- denetim: sol yarı çubuk, sağda üç düğme; klavye: ok/WASD, boşluk zıpla, X şut, Shift turbo
const tus = {}, cub = { id: null, x: 0, y: 0, X: 0, Y: 0 }, gir = M.cars[0].inp; let tur = false;
addEventListener('keydown', e => { if (!e.repeat) { tus[e.code] = 1; if (e.code === 'Space') gir.jump = true; if (e.code === 'KeyX' || e.code === 'Enter') gir.kick = true; } if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); }); addEventListener('keyup', e => tus[e.code] = 0);
const cb = $('cubuk'), tp = $('topuz'), al = $('alan'); al.addEventListener('pointerdown', e => { if (cub.id !== null) return; cub.id = e.pointerId; cub.X = e.clientX; cub.Y = e.clientY; cb.style.left = cub.X+'px'; cb.style.top = cub.Y+'px'; cb.className = 'ac'; try { al.setPointerCapture(e.pointerId); } catch {} });
al.addEventListener('pointermove', e => { if (e.pointerId !== cub.id) return; let x = (e.clientX-cub.X)/52, y = (e.clientY-cub.Y)/52; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } cub.x = x; cub.y = y; tp.style.transform = `translate(${x*34}px,${y*34}px)`; });
const birak = e => { if (e.pointerId === cub.id) { cub.id = null; cub.x = cub.y = 0; cb.className = ''; tp.style.transform = ''; } }; al.addEventListener('pointerup', birak); al.addEventListener('pointercancel', birak);
const dg = (i, b, s) => { const d = $(i); d.addEventListener('pointerdown', e => { e.preventDefault(); d.classList.add('bas'); b(); }); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) d.addEventListener(t, () => { d.classList.remove('bas'); s && s(); }); }; dg('sut', () => gir.kick = true); dg('zip', () => gir.jump = true); dg('turbo', () => tur = true, () => tur = false);
let elle = false, oto = false; $('kip').addEventListener('click', () => { elle = true; oto = false; sinir = 9; kipSec(!sade); }); addEventListener('contextmenu', e => e.preventDefault()); function kipSec(s) { sade = s; $('kip').textContent = sade ? 'Sade kip' : 'Tam kip'; otG.instanceCount = sade ? otA*.45|0 : otA; otU.uBoy.value.set(sade ? 11 : 17, sade ? 19 : 27); pulG.instanceCount = PN+KN; kipAyar(); boyut(); }
function girdi() { let x = (tus.ArrowUp || tus.KeyW ? 1 : 0)-(tus.ArrowDown || tus.KeyS ? 1 : 0), z = (tus.ArrowRight || tus.KeyD ? 1 : 0)-(tus.ArrowLeft || tus.KeyA ? 1 : 0); if (cub.id !== null) { x = -cub.y; z = cub.x; } const c = Math.cos(kyaw), s = Math.sin(kyaw), l = Math.max(1, Math.hypot(x, z)); gir.x = (x*c-z*s)/l; gir.z = (x*s+z*c)/l; gir.boost = !!(tur || tus.ShiftLeft || tus.ShiftRight); }

// ---------- döngü
let son = 0, art = 0, dur = false, yavas = 0; const sim = dt => { art = Math.min(art+dt, .1); while (art >= STEP) { art -= STEP; if (bekle > 0) { bekle -= STEP; if (bekle <= 0) M.kickoff(); } M.step(STEP, { bots: true }); M.sky.tx = M.sky.tz = 0; } };
function ilerle(dt) { saat += dt; U.uZaman.value = saat; pulM.uniforms.uAn.value = saat; girdi(); sim(dt*(bekle > 1.6 ? .45 : 1)); canlan(dt); kamera(dt); const d = M.cars[0]; $('dolum').style.transform = `scaleY(${d.boost/100})`; }
const ka = []; let yazT = 0; const olcum = $('olcum');
function olc5(t, a) { if (a > 0 && a < 1000) ka.push([t, a]); while (ka.length && t-ka[0][0] > 5000) ka.shift(); if (t-yazT < 500 || ka.length < 5) return; yazT = t;
  let top = 0, uzun = 0, dus = 1e9, n = 0, s = 0; for (const [, d] of ka) { top += d; if (d > uzun) uzun = d; n++; s += d; if (s >= 500) { dus = Math.min(dus, n*1000/s); n = s = 0; } } const ort = ka.length*1000/top; if (dus > 1e8) dus = ort;
  olcum.textContent = `Son 5 saniye\nKare/sn: ${ort.toFixed(0)}, en düşük ${dus.toFixed(0)}\nEn uzun kare: ${uzun.toFixed(0)} ms\nKip: ${sade ? 'sade' : 'tam'}${oto ? ' (kendiliğinden)' : ''}\nÇizim: ${tuval.width}×${tuval.height}`; }
document.addEventListener('visibilitychange', () => { ka.length = 0; yavas = 0; });
function kare(t) { requestAnimationFrame(kare); const dt = Math.min((t-son)/1000, .05); olc5(t, t-son); son = t; if (dur || dt <= 0) return; ilerle(dt); ciz();
  if (!Q.has('kalite') && !elle && !sade && saat > 3) { yavas = dt > .024 ? yavas+dt : Math.max(0, yavas-dt*.5); if (yavas > 2.5) { yavas = 0; if (dpr > 1.3) { sinir = Math.max(1.25, dpr-.3); boyut(); } else { oto = true; kipSec(true); } } } }
let bz = 0; new ResizeObserver(() => { clearTimeout(bz); bz = setTimeout(() => { if (tuval.clientWidth && (Math.floor(tuval.clientWidth*dpr) !== tuval.width || Math.floor(tuval.clientHeight*dpr) !== tuval.height)) boyut(); }, 60); }).observe(tuval); tuval.addEventListener('webglcontextlost', e => { e.preventDefault(); olcum.textContent = 'Ekran kartı bağlantısı koptu, sayfayı yenile'; }); kipSec(sade); R.compile(S, K); ilerle(1/60); ciz(); $('yukle').className = 'bitti'; requestAnimationFrame(t => { son = t; kare(t); });
// ---------- deneme kancaları: aynı kareyi hedefle karşılaştırma ve ölçüm
window.__D = { M, kus, K, R, boyut, kipSec, ilerle, ciz, dur: x => dur = x, gir,
  poz(ad) { dur = true; const c = M.cars[0], b = M.ball; c.p.set(2, 0, 4); c.v.set(0, 0, 0); c.y = 0; c.a = -.16; M.cars[1].p.set(-28, 0, 0); b.p.set(8, 2.6, 2); b.v.set(0, 0, 0); b.hidden = false; for (const k of kus) { k.a0 = 0; k.goz = 2; } for (let i = 0; i < 40; i++) canlan(1/60); topK.rotation.set(.5, 1.1, -.35);
    const q = { mac: [-9.4, 7, 4.67, 7.6, 1.35, 3, 50], yuz: [9.6, 2.5, 6.6, 2.2, 1.35, 4, 30], genis: [5.3, 29, 34, 5.3, 0, 1, 39.3] }[ad]; K.fov = q[6]; K.updateProjectionMatrix(); K.position.set(q[0], q[1], q[2]); K.lookAt(q[3], q[4], q[5]); U.uGizle.value.y = 0; saat = 6; U.uZaman.value = 6; ciz(); },
  olc(n = 120) { const g = R.getContext(), px = new Uint8Array(4); const oku = () => { R.setRenderTarget(null); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); }; for (let i = 0; i < 10; i++) { ciz(); oku(); } const t = performance.now(); for (let i = 0; i < n; i++) { ciz(); oku(); } const ms = (performance.now()-t)/n; ciz(); return { ms: +ms.toFixed(2), cizim: R.info.render.calls, ucgen: R.info.render.triangles, w: tuval.width, h: tuval.height, dpr, sade }; } };
