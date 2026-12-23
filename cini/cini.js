// SkyBall "Çini Ada" görünümü: v54'ün oyun kodu aynı kalır, dünya + karakterler + top + kaleler buradan çizilir.
import * as T from 'three';
import { GLTFLoader } from './lib/GLTFLoader.js'; import { KTX2Loader } from './lib/KTX2Loader.js'; import { MeshoptDecoder } from './lib/meshopt_decoder.module.js';
import * as G from './golge.js';
const v = x => ({ value: x }), kis = (x, a, b) => x < a ? a : x > b ? b : x, Y = new URL('./varlik/', import.meta.url).href, C3 = (...a) => new T.Color(...a), cift = { side: T.DoubleSide };

// gökyüzü temaları: gün ve gölge ışığının çarpanı, uzak pusu, fener gücü, pozlama, [yıldız, kutup ışığı, parlaklık]
const TEMA = {
  gunbatimi: { gok: 'gok', cev: 'cevre', gun: [1, 1, 1], gol: [1, 1, 1], pus: [.60, .78, .92], fen: 1, poz: 1.08, ek: [0, 0, 1] },
  altin: { gun: [1.02, .76, .50], gol: [1.25, .86, .80], pus: [.92, .62, .42], fen: 1.5, poz: 1.08, ek: [0, 0, 1] },
  pembe: { gun: [1.0, .80, .86], gol: [1.35, .92, 1.10], pus: [.82, .58, .70], fen: 1.3, poz: 1.08, ek: [0, 0, 1] },
  gece: { gun: [.20, .32, .62], gol: [.42, .46, .62], pus: [.05, .08, .18], fen: 2.6, poz: 1.25, ek: [1, 0, 1.25] },
  kutup: { gun: [.42, .74, .86], gol: [.62, .92, .82], pus: [.20, .42, .46], fen: 1.8, poz: 1.16, ek: [.55, 1, 1.05] },
  zirve: { gun: [.62, .48, .60], gol: [.92, .66, .86], pus: [.28, .19, .36], fen: 2.1, poz: 1.18, ek: [.9, 0, 1.1] } };
// çini topun altı sırı: zemin, kobalt, firuze, mercan yerine; [metal, -]
const HUZME_V = '#define KOSE\n'+G.ORTAK+`varying vec3 vC, vN, vP; varying float vY; void main(){ mat4 M = modelMatrix*instanceMatrix; vC = instanceColor; vY = uv.y; vN = normalize(mat3(M)*normal); vec4 w = M*vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;
const HUZME_F = G.ORTAK+`varying vec3 vC, vN, vP; varying float vY; void main(){ vec3 V = normalize(cameraPosition-vP); float k = pow(clamp(abs(dot(normalize(vec3(vN.x, 0., vN.z)+1e-5), normalize(vec3(V.x, 0., V.z)+1e-5))), 0., 1.), 2.2), y = clamp(vY, 0., 1.); float s = .75+.25*sin(vP.y*2.6-uZaman*3.); gl_FragColor = son(vC*2.2, k*s*pow(1.-y, 1.6)*smoothstep(0., .05, y)*.42); }`;
// turbo alevi: govdeye yakin ucu dolgun, arkaya dogru incelen yumusak isik (eski sert kenarli kure yerine)
// vurus ve gol dalgasi: disi parlak ince tepe, iceri dogru incelen yumusak kuyruk
const DALGA_V = `varying vec3 vP; varying float vR; void main(){ float r = length(position.xz); vR = r; vec3 p = position; p.y += .035*smoothstep(.80, .95, r)*smoothstep(1.04, .95, r); vec4 q = modelMatrix*vec4(p, 1.); vP = q.xyz; gl_Position = projectionMatrix*viewMatrix*q; }`;
const DALGA_F = G.ORTAK+`varying vec3 vP; varying float vR; uniform vec3 uRenk; uniform float uSay; void main(){ float tepe = smoothstep(.90, .955, vR)*smoothstep(1.0, .955, vR), kuy = pow(smoothstep(.60, .955, vR), 2.6)*smoothstep(1.0, .955, vR), k = tepe*.62+kuy*.34; vec3 c = uRenk*uRenk; c = mix(c*1.5, vec3(1.5), tepe*.38); gl_FragColor = son(c, k*uSay*smoothstep(1.5, 7., distance(cameraPosition, vP))); }`;
const ALEV_V = `varying vec3 vN, vP; varying float vK; uniform float uZaman; void main(){ vec3 p = position; vK = clamp(p.x/1.1+.5, 0., 1.); float w = mix(.18, 1.25, pow(vK, .8)); p.yz *= w*(1.+.10*sin(uZaman*31.+p.x*9.)); p.x = p.x*1.25-.10; vN = normalize(mat3(modelMatrix)*normalize(vec3(normal.x*.35, normal.yz))); vec4 q = modelMatrix*vec4(p, 1.); vP = q.xyz; gl_Position = projectionMatrix*viewMatrix*q; }`;
const ALEV_F = G.ORTAK+`varying vec3 vN, vP; varying float vK; uniform vec3 uRenk; void main(){ vec3 V = normalize(cameraPosition-vP); float n = clamp(abs(dot(normalize(vN), V)), 0., 1.), k = pow(n, 2.4)*smoothstep(0., .55, vK)*smoothstep(1., .80, vK); vec3 c = min(uRenk, vec3(1.6)); c = mix(c*c*2.2, vec3(2.6, 2.3, 1.9), pow(n, 7.)*smoothstep(.35, .85, vK)*.75); gl_FragColor = son(c, k*.80); }`;
const BUZ_V = `varying vec3 vN, vP; varying vec4 vR; attribute vec4 aRenk; void main(){ vR = aRenk; vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;
const BUZ_F = G.ORTAK+`varying vec3 vN, vP; varying vec4 vR; void main(){ vec3 V = normalize(cameraPosition-vP), N = normalize(vN); if (!gl_FrontFacing) N = -N; float nv = clamp(dot(N, V), 0., 1.), f = .06+.94*pow(1.-nv, 2.6); vec3 H = normalize(V+uGunes), R = cevre(reflect(-V, N), 1.);
  vec3 c = mix(vec3(.16, .52, .86), vec3(.62, .92, 1.), N.y*.5+.5)*(GOLGEE*uGokR*1.3+GE*max(dot(N, uGunes), 0.)*.55); c = mix(c, R*1.1+vec3(.10, .16, .20), clamp(f, 0., .85))+GE*pow(max(dot(N, H), 0.), 90.)*2.2; gl_FragColor = son(c, clamp(.40+f*.62, 0., .95)); }`;
const TOPLAR = { kristal: ['#fbf6ee', '#27409a', '#2aa3b0', '#d8503a', 0], opal: ['#ffe3c4', '#c2371c', '#f08a2a', '#7a1f3a', 0], okyanus: ['#c9f1f2', '#0c4f86', '#12a0a8', '#f2a24a', 0], zumrut: ['#eaf6dc', '#0f6a3c', '#46ad54', '#d9a23a', 0], gece: ['#1c2350', '#e6c46a', '#7fb4e8', '#f4ead0', 0], altintop: ['#ffc85a', '#8a4a12', '#c9771c', '#fff0c0', 1] };

export async function yukle(R) {
  try { window.__ciniY = 1; return await Promise.race([kur(R), new Promise((_, no) => setTimeout(() => no(new Error('süre')), 60000))]); }
  catch (e) { console.warn('Çini görünümü yüklenemedi, eski görünüm açılıyor: '+(e && e.stack || e)); return null; }
  finally { window.__ciniY = 0; }
}
async function kur(R) {
  const gunes = new T.Vector3(-.42, .62, -.74).normalize(), nes = Array.from({ length: 5 }, () => new T.Vector4(0, 0, .01, 99));
  const U = { uCevre: v(null), uIsik: v(null), uGolge: v(null), uGolgeM: v(new T.Matrix4()), uZaman: v(0), uPoz: v(1.08), uGunes: v(gunes), uNes: v(nes), uGizle: v(new T.Vector2(0, 0)), uGunR: v(C3(1, 1, 1)), uGokR: v(C3(1, 1, 1)), uPusR: v(C3(.6, .78, .92)), uFener: v(1), uSaha: v(new T.Vector3()), uKaleG: v(new T.Vector2(6.3, 6.3)), uKaleP: v(new T.Vector2()), uAgV: v(new T.Vector4(0, 0, 9, 1)), uIz: v(null), uHalka: v(0), uGokA: v(new T.Vector4(0, 0, 1, 0)), uKam: v(new T.Vector3()) };
  let sade = null; const hepsi = [], kip = m => { if (sade || m.userData.on) { delete m.defines.GOLGE; m.defines.DOGRUDAN = 1; } else { m.defines.GOLGE = 1; delete m.defines.DOGRUDAN; } m.needsUpdate = true; };
  const mal = (vs, fs, u = {}, d = {}, o = {}, on = false) => { const m = new T.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: { ...U, ...u }, defines: { ...d }, ...o }); m._fx = 1; m.toneMapped = false; m.userData.on = on; if (!on) hepsi.push(m); kip(m); return m; };

  // ---------- yükleme
  const ktx = new KTX2Loader().setTranscoderPath(new URL('./lib/', import.meta.url).href).detectSupport(R), gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), ani = Math.min(8, R.capabilities.getMaxAnisotropy());
  const kt = (a, an = 1) => ktx.loadAsync(`${Y}${a}.ktx2`).then(t => { t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = an; t.needsUpdate = true; return t; });
  const wp = (a, mip) => new T.TextureLoader().loadAsync(`${Y}${a}.webp`).then(t => { t.wrapS = T.RepeatWrapping; t.colorSpace = T.NoColorSpace; t.generateMipmaps = mip; t.minFilter = mip ? T.LinearMipmapLinearFilter : T.LinearFilter; return t; });
  const [dunya, oyuncu, karak, mil, isik, cini, cini_n, serit, serit_n, tas, tas_n, kaya, kaya_n, top, top_n, cim, cim_n, su_n, gok, cevre, esya] = await Promise.all([gl.loadAsync(Y+'dunya.glb'), gl.loadAsync(Y+'oyuncu.glb'), Promise.all(['pofuduk', 'bipbip', 'benekli', 'murekkep', 'kivilcim', 'yildo'].map(a => gl.loadAsync(`${Y}kar_${a}.glb`))), fetch(Y+'mil.json').then(r => r.json()), kt('isik'), kt('cini', 4), kt('cini_n', 4), kt('serit', ani), kt('serit_n', ani), kt('tas', ani), kt('tas_n', 4), kt('kaya', 2), kt('kaya_n', 2), kt('top', 4), kt('top_n', 4), kt('cim', ani), kt('cim_n', 4), kt('su_n', 2), wp('gok', false), wp('cevre', true), gl.loadAsync(Y+'esya.glb')]);
  isik.wrapS = isik.wrapT = T.ClampToEdgeWrapping; U.uCevre.value = cevre; U.uIsik.value = isik;

  // ---------- durgun dünya
  const dk = (d, n, k, df = {}, o = {}) => mal(G.DUNYA_V, G.DUNYA_F, { uDoku: v(d), uNor: v(n), uNk: v(k) }, df, o), zm = (d, n, k, df) => mal(G.ZEMIN_V, G.ZEMIN_F, { uDoku: v(d), uNor: v(n), uNk: v(k) }, df), UZ = { UZAK: 1 }, KA = { KALE: 1 };
  const MD = { tas: dk(tas, tas_n, .8, {}, cift), serit: dk(serit, serit_n, .7), cini: dk(cini, cini_n, .7, {}, cift), kaya: dk(kaya, kaya_n, 1, {}, cift), boya: mal(G.DUNYA_V, G.DUNYA_F, {}, { BOYA: 1 }, cift),
    uzak_tas: dk(tas, tas_n, .8, UZ, cift), uzak_serit: dk(serit, serit_n, .7, UZ), uzak_cini: dk(cini, cini_n, .7, UZ, cift), uzak_kaya: dk(kaya, kaya_n, 1, UZ, cift), uzak_boya: mal(G.DUNYA_V, G.DUNYA_F, {}, { BOYA: 1, UZAK: 1 }, cift),
    kale_tas: dk(tas, tas_n, .8, KA, cift), kale_serit: dk(serit, serit_n, .7, KA, cift), kale_cini: dk(cini, cini_n, .7, KA, cift), kale_boya: mal(G.DUNYA_V, G.DUNYA_F, {}, { BOYA: 1, KALE: 1 }, cift),
    cim: zm(cim, cim_n, .5, {}), teras: zm(tas, tas_n, .7, { TERAS: 1 }), bahce: zm(cim, cim_n, .6, { BAHCE: 1 }), su: mal(G.SU_V, G.SU_F, { uNor: v(su_n), uDoku: v(cini) }), selale: mal(G.SU_V, G.SU_F, { uNor: v(su_n), uDoku: v(cini) }, { SELALE: 1 }, { transparent: true, depthWrite: false, side: T.DoubleSide }) };
  const hazirla = g => { if (g.attributes.color) { g.setAttribute('aRenk', g.attributes.color); g.deleteAttribute('color'); } if (g.attributes._mat) { g.setAttribute('aMat', g.attributes._mat); g.deleteAttribute('_mat'); } return g; };
  const adG = new T.Group(), uzG = new T.Group(); uzG.userData.bg = 1; uzG.matrixAutoUpdate = false; const uzakTur = { yesil: [] };
  const kaleKat = [], kaleOn = [];   // saydam kale: kaleOn yalniz derinlik yazar, ustune renk bir kat gelir; arka yuzler ve ic parcalar ust uste binmez
  function yerlestir(kokS, tur) { kokS.updateMatrixWorld(true); const L = []; kokS.traverse(o => { if (o.isMesh) L.push(o); });
    for (const o of L) { let ad; for (const q of [o, o.parent]) { const a = (q.userData.name || q.name || '').replace(/\.?\d$/, ''); if (a in MD) { ad = a; break; } } if (!ad) throw new Error('malzeme yok: '+o.name); hazirla(o.geometry); const m = new T.Mesh(o.geometry, MD[ad]); m.name = ad; m.matrixAutoUpdate = false; m.matrix.copy(o.matrixWorld); m.renderOrder = { cim: 3, teras: 2, bahce: 2, selale: 30 }[ad] ?? 1; const uz = ad.startsWith('uzak_') || ad === 'selale'; if (uz) uzakTur[tur].push(m); if (ad.startsWith('kale_') || !uz) m.frustumCulled = !/^kale_/.test(ad); (uz ? uzG : adG).add(m); if (/^kale_/.test(ad)) kaleKat.push(m); } }
  yerlestir(dunya.scene, 'yesil');
  const gokM = mal(G.GOK_V, G.GOK_F, { uGok: v(gok), uNor: v(su_n), uTersIz: v(new T.Matrix4()) }, {}, { depthWrite: false, depthFunc: T.LessEqualDepth }), ucgen = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const gokMe = new T.Mesh(ucgen, gokM); gokMe.frustumCulled = false; gokMe.renderOrder = 20; gokMe.userData.bg = 1;

  // ---------- çim yaprakları (karo karo)
  let otPay = 1, HX = 33, HZ = 19; const K = new T.PerspectiveCamera(); K.matrixAutoUpdate = false;
  const otKat = [[3, 900, 0, 13.5, .0016, .024, 3.5], [4.5, 640, 10, 25, .0024, .060, 5], [7, 420, 20, 44, .0032, .15, 14]].map(([boy, n, yakin, uzak, kal, enk, gec]) => {
    const g = new T.InstancedBufferGeometry(), a = new Float32Array(n*9), MX = 90; for (let i = 0; i < n; i++) a.set([i, -1, 0, i, 1, 0, i, 0, 1], i*9); g.setAttribute('aOt', new T.BufferAttribute(a, 3)); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n*9), 3));
    const k = new T.InstancedBufferAttribute(new Float32Array(MX*3), 3).setUsage(T.DynamicDrawUsage); g.setAttribute('aKaro', k); const m = new T.Mesh(g, mal(G.OT_V, G.OT_F, { uKaro: v(new T.Vector2(boy, n)), uBoy: v(new T.Vector2(yakin, uzak)), uKalin: v(new T.Vector3(kal, enk, gec)) }, { TEK: 1 }, cift)); m.frustumCulled = false; m.renderOrder = 4; adG.add(m); return { boy, n, yakin, uzak, k, m, MX }; });
  const otFr = new T.Frustum(), otM4 = new T.Matrix4(), otKut = new T.Box3(), kp = new T.Vector3();
  function otDiz() { otFr.setFromProjectionMatrix(otM4.multiplyMatrices(K.projectionMatrix, K.matrixWorldInverse)); const px = kp.x, py = kp.y, pz = kp.z;
    for (const L of otKat) { let s = 0; const b = L.boy, i0 = Math.max(Math.floor((px-L.uzak)/b), Math.floor(-HX/b)), i1 = Math.min(Math.floor((px+L.uzak)/b), Math.floor(HX/b)), j0 = Math.max(Math.floor((pz-L.uzak)/b), Math.floor(-HZ/b)), j1 = Math.min(Math.floor((pz+L.uzak)/b), Math.floor(HZ/b));
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const x = i*b, z = j*b, dx = Math.max(x-px, 0, px-x-b), dz = Math.max(z-pz, 0, pz-z-b), en = Math.hypot(dx, dz, py), ex = Math.max(Math.abs(x-px), Math.abs(x+b-px)), ez = Math.max(Math.abs(z-pz), Math.abs(z+b-pz)); if (en > L.uzak || Math.hypot(ex, ez, py) < L.yakin) continue;
        otKut.min.set(x-.2, 0, z-.2); otKut.max.set(x+b+.2, .3, z+b+.2); if (!otFr.intersectsBox(otKut) || s >= L.MX) continue; L.k.setXYZ(s++, x, z, otPay); } L.m.geometry.instanceCount = s; L.m.visible = s > 0; L.m.geometry.setDrawRange(0, Math.ceil(L.n*otPay)*3); L.k.needsUpdate = true; } }

  // ---------- savrulan taç yaprakları
  { const n = 80, g = new T.InstancedBufferGeometry(), aP = new Float32Array(n*4), aT = new Float32Array(n*4), aC = new Float32Array(n*3), r = Math.random; g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -.6, 0, 1, -.6, 0, 1, .6, 0, -1, -.6, 0, 1, .6, 0, -1, .6, 0]), 3));
    for (let i = 0; i < n; i++) { aP.set([r()*44, r()*14, r()*40, r()], i*4); aT.set([0, 0, 0, -1], i*4); aC.set(i%2 ? [1, .55, .72] : [1, .28, .55], i*3); } for (const [k, a, s] of [['aP', aP, 4], ['aT', aT, 4], ['aC', aC, 3]]) g.setAttribute(k, new T.InstancedBufferAttribute(a, s)); g.instanceCount = n;
    const m = new T.Mesh(g, mal(G.PUL_V, G.PUL_F, { uAn: v(0) }, {}, cift)); m.frustumCulled = false; m.renderOrder = 6; adG.add(m); }

  // ---------- karakterler
  const derin = new T.ShaderMaterial({ vertexShader: G.DERIN_V, fragmentShader: G.DERIN_F, side: T.DoubleSide, colorWrite: false }); derin._fx = 1; const birim = new T.Matrix3();
  const KAR = {}, parcala = (sc, ad0) => { sc.updateMatrixWorld(true); sc.traverse(o => { if (!o.isMesh) return; let ad = o.name; if (!/^(g_)?[a-z]+(_|$|[A-Z0-9])/.test(ad) || ad === 'm') ad = o.parent.name; let gl = ''; if (ad.startsWith('g_')) { gl = 'g_'; ad = ad.slice(2); } const [id, pa] = ad0 ? [ad0, ad] : ad.split('_'), k = KAR[id] ??= { P: {}, mil: mil[id], ...EK[id] }; k.P[gl+pa] = { g: hazirla(o.geometry), m: o.matrixWorld.clone() }; }); };
  // karaktere özel hareketler (v54'tekilerle aynı hız ve anlam)
  const eksen = new T.Vector3(), EK = {
    pofuduk: { fk: .6, ex: (Q, z) => (c, m) => Q.govde.scale.setScalar(1+Math.sin(z.t*2.3+c.p.x)*.022) },
    bipbip: { fk: .35, ust: { pervL: 'kanatL', pervR: 'kanatR' }, ex: Q => (c, m, dt, b) => { Q.pervL.rotation.y += dt*(b ? 42 : 16); Q.pervR.rotation.y -= dt*(b ? 42 : 16); Q.anahtar.rotation.x += dt*(b ? 9 : 1.6); } },
    benekli: { fk: .7, ex: (Q, z) => (c, m, dt, b) => { const w = Math.sin(z.t*(b ? 16 : 6)+c.p.x)*(b ? .035 : .012); Q.sapka.scale.set(1-w, 1+w*1.6, 1-w); } },
    murekkep: { fk: .8, ex: (Q, z) => (c, m, dt, b, air) => { const t = z.t*(b ? 9 : 4.5); for (let i = 0; i < 6; i++) { const g = Q['kol'+i], l = Math.hypot(g.position.x, g.position.z); eksen.set(-g.position.z/l, 0, g.position.x/l); g.quaternion.setFromAxisAngle(eksen, -.10+Math.sin(t+i*1.3)*(air ? .40 : .17)); } } },
    kivilcim: { fk: 1.15, fs: .8, ex: () => (c, m, dt, b, air, x, y, z, a) => { if (b && !c.fake && ben.yay && Math.random() < .7) { const r = (p, q) => p+Math.random()*(q-p), fx = Math.cos(a), fz = Math.sin(a); ben.yay(x+fx*1.9, y+1.3, z+fz*1.9, fx*14+r(-2, 2), r(0, 2), fz*14+r(-2, 2), Math.random() < .5 ? C3(4, 1.8, .4) : C3(4, 3.2, 1.2), r(.5, .9), .3, 3, -2); } } },
    yildo: { fk: .7, fs: .6, ex: Q => (c, m, dt, b) => { Q.yildiz.rotation.x += dt*(b ? 11 : 1.1); } } };
  parcala(oyuncu.scene, 'pirpir'); for (const k of karak) parcala(k.scene, ''); const pp = KAR.pirpir.P, EP = {}; esya.scene.updateMatrixWorld(true); esya.scene.traverse(o => { if (o.isMesh) { const ad = (/^(buz|kale|mik|tac|halka|blok)$/.test(o.name) ? o : o.parent).name, g = hazirla(o.geometry); EP[ad] = { g, m: o.matrixWorld.clone() }; } });
  // tüy boyası: turuncunun üç tonu seçilen rengin üç tonuna gider
  const lin = h => { const c = C3(h); return [c.r, c.g, c.b]; }, KAYN = new T.Matrix3().set(...[0, 1, 2].flatMap(i => ['#ff7a0c', '#ff9a1c', '#ffe6b4'].map(h => lin(h)[i]))).invert();
  const boyaM = c => { const h = { h: 0, s: 0, l: 0 }; c.getHSL(h); if (Math.abs(h.h-.05) < .03 && h.s > .8) return birim; const b = C3(1, 1, 1), a1 = c.clone(), a2 = c.clone().lerp(b, .14), a3 = c.clone().lerp(b, .72); return new T.Matrix3().set(a1.r, a2.r, a3.r, a1.g, a2.g, a3.g, a1.b, a2.b, a3.b).multiply(KAYN); };
  function karakter(id, tilt, takim, boya, onizle) {
    const { P, mil, fk, fs, ust, ex } = KAR[id], uT = v(takim.clone()), uB = v(boya ? boyaM(boya) : birim), yap = d => { const m = mal(G.CANLI_V, G.CANLI_F, { uTakim: uT, uBoya: uB, uIsi: v(0), uSol: v(1) }, d, cift, onizle); m.userData.U = {}; return m; }, m = yap({}), mk = yap({ KANAT: 1 }), Q = {}, z = { t: 0 };
    const once = function () { const q = this.material; q.uniforms.uSol.value = q.opacity; q.depthWrite = true; };
    for (const ad in mil) if (P[ad]) { const g = new T.Group(), me = new T.Mesh(P[ad].g, /^kanat/.test(ad) ? mk : m), ko = mil[ad], tas = (h, p) => { h.matrixAutoUpdate = false; h.matrix.makeTranslation(-ko[0], -ko[1], -ko[2]).multiply(p.m); g.add(h); };
      g.position.set(...ko); tas(me, P[ad]); me.onBeforeRender = once; me.userData.noOl = 1; const go = P['g_'+ad]; if (go && !onizle && !/^(goz|agiz|kas|perv)/.test(ad)) { const gm = new T.Mesh(go.g, derin); tas(gm, go); gm.layers.set(1); } Q[ad] = g; }
    for (const ad in Q) { const u = ust?.[ad]; if (u) { Q[ad].position.sub(Q[u].position); Q[u].add(Q[ad]); } else tilt.add(Q[ad]); }
    const bos = () => { const g = new T.Group(); tilt.add(g); return g; }; if (Q.kasL) Q.kasL.visible = Q.kasR.visible = false;
    return { eyes: [], wings: [Q.kanatL || bos(), Q.kanatR || bos()], an: Q.anten || bos(), bodyG: Q.govde, face: null, ...(fk ? { fk } : {}), ...(fs ? { fs } : {}), ...(ex ? { ex: ex(Q, z) } : {}),
      canli(eo, md, dt) { z.t += dt; Q.goz.scale.y = eo; if (Q.agiz) Q.agiz.scale.y = 1+md.h*.6+md.u*.8-md.s*2.1; if (Q.kasL) { const a = md.a*.62-md.s*.58, g = Math.abs(a) > .06; Q.kasL.visible = Q.kasR.visible = g; if (g) { Q.kasL.rotation.x = a; Q.kasR.rotation.x = -a; } } } };
  }
  // ---------- eşyalar
  const canli = (u, df, on) => mal(G.CANLI_V, G.CANLI_F, { uTakim: v(C3(1, 1, 1)), uBoya: v(birim), uIsi: v(0), uSol: v(1), ...u }, df, cift, on), koyE = (ad, m) => { const e = new T.Mesh(EP[ad].g, m); e.matrixAutoUpdate = false; e.matrix.copy(EP[ad].m); e.userData.noOl = 1; return e; };
  const sar = (e, golge) => { const g = new T.Group(); g.userData.noOl = 1; g.add(e); if (golge) e.layers.enable(1); return g; }, gucler = []; let huzme = null;
  const blokG = new T.BufferGeometry(); { const A = EP.blok.g.attributes, n = A.position.count, p = new Float32Array(n*3), q = new T.Vector3(); for (let i = 0; i < n; i++) { q.fromBufferAttribute(A.position, i).applyMatrix4(EP.blok.m); q.toArray(p, i*3); } blokG.setAttribute('position', new T.BufferAttribute(p, 3)); blokG.setAttribute('normal', A.normal); blokG.setAttribute('aRenk', A.aRenk); blokG.setIndex(EP.blok.g.index); }   // sıkıştırılmış konum açılır
  const buzM = mal(BUZ_V, BUZ_F, {}, {}, { transparent: true, depthWrite: false });
  // kare başında görünen parçalar öne toplanır: gizli olanlar çizime girmez
  const gM = new T.Matrix4(); function gucDiz() { for (const [im, dz] of gucler) { let s = 0; const a = im.instanceMatrix.array; for (let i = 0; i < 6; i++) { gM.fromArray(a, i*16); if (Math.abs(gM.elements[5])+Math.abs(gM.elements[4])+Math.abs(gM.elements[6]) < .02) continue; if (dz) gM.multiply(dz); gM.toArray(a, s++*16); } im.count = s; im.instanceMatrix.needsUpdate = true; } }
  // ---------- top
  const topBoya = id => { const t = TOPLAR[id] || TOPLAR.kristal; return { uZem: v(C3(t[0])), uM1: v(C3(t[1])), uM2: v(C3(t[2])), uM3: v(C3(t[3])), uCam: v(new T.Vector2(t[4], 0)) }; };
  const gizS = {}; let topM = null; function topKur(kok, id) { const m = mal(G.CANLI_V, G.CANLI_F, { uTakim: v(C3(1, 1, 1)), uBoya: v(birim), uIsi: v(0), uSol: v(1), uDoku: v(top), uNor: v(top_n), ...topBoya(id) }, { TOP: 1 }, {}, !!id), me = new T.Mesh(pp.top.g, m); me.matrixAutoUpdate = false; me.matrix.copy(pp.top.m); if (!id) { me.layers.enable(1); topM = m; } kok.add(me); }

  // ---------- gölge haritası ve son işlem
  let GB = 1024, dusuk = false; const golgeRT = new T.WebGLRenderTarget(GB, GB, { depthTexture: new T.DepthTexture(GB, GB, T.UnsignedIntType) }); golgeRT.depthTexture.compareFunction = T.LessEqualCompare; golgeRT.depthTexture.minFilter = golgeRT.depthTexture.magFilter = T.LinearFilter; U.uGolge.value = golgeRT.depthTexture;
  const gK = new T.OrthographicCamera(-15, 15, 15, -15, 1, 80); gK.layers.set(1); const yarimM = new T.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
  let ana = null, b1, b2; const tamS = new T.Scene(), tamK = new T.Camera(), tam = new T.Mesh(ucgen); tam.frustumCulled = false; tamS.add(tam);
  const ek = (f, u) => { const m = new T.ShaderMaterial({ vertexShader: G.TAM_V, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false }); m._fx = 1; return m; }, parM = ek(G.PARLAK_F, { uT: v(null), uP: v(new T.Vector2()) }), buM = ek(G.BULAN_F, { uT: v(null), uP: v(new T.Vector2()) }), sonM = ek(G.SON_F, { ...U, uT: v(null), uB: v(null), uPar: v(.55) });
  const gec = (m, h) => { tam.material = m; R.setRenderTarget(h); R.render(tamS, tamK); }, bo = new T.Vector2();
  function hedef() { R.getDrawingBufferSize(bo); const W = bo.x|0, H = bo.y|0; const or = dusuk ? 2 : 4; if (ana && ana.width === W && ana.height === H && ana.samples === or) return; for (const t of [ana, b1, b2]) t?.dispose(); const o = { type: T.HalfFloatType, depthBuffer: false }; ana = new T.WebGLRenderTarget(W, H, { type: T.HalfFloatType, samples: or }); b1 = new T.WebGLRenderTarget(W>>2, H>>2, o); b2 = new T.WebGLRenderTarget(W>>2, H>>2, o); }

  // ---------- kare
  let kuruldu = false; const M4 = new T.Matrix4(), q0 = new T.Quaternion(), olc = { cizim: 0, ucgen: 0 };
  function ciz(o) {
    const { scene: S, camera: C, isle } = o; if (!kuruldu) { kuruldu = true; S.add(uzG); S.add(gokMe); (isle.parent ? isle : S).add(adG); }
    if (sade !== !!o.sade) { sade = !!o.sade; otPay = sade ? .5 : 1; hepsi.forEach(kip); if (sade) { for (const t of [ana, b1, b2]) t?.dispose(); ana = null; } }
    if (dusuk !== !!o.dusuk) { dusuk = !!o.dusuk; GB = dusuk ? 512 : 1024; golgeRT.setSize(GB, GB); } otPay = sade ? .5 : dusuk ? .7 : 1;   // telefon en dusuk cozunurlukte de zorlaniyorsa bir kademe daha hafif
    U.uZaman.value = o.saat; U.uIz.value = o.iz; U.uHalka.value = o.halka; U.uGokA.value.w = kis((o.yuksel||0)*.07, 0, 14);
    // taşıyıcı ada eğilirse ada değil kamera ters döner: işlenmiş ışık ve çim ada koordinatında kalır
    C.updateMatrixWorld(); gokM.uniforms.uTersIz.value.copy(C.matrixWorld).multiply(C.projectionMatrixInverse); U.uKam.value.setFromMatrixPosition(C.matrixWorld);
    q0.copy(isle.quaternion); isle.updateMatrixWorld(); M4.copy(isle.matrixWorld).invert(); isle.quaternion.identity(); isle.updateMatrix();
    K.projectionMatrix.copy(C.projectionMatrix); K.projectionMatrixInverse.copy(C.projectionMatrixInverse); K.near = C.near; K.far = C.far; K.fov = C.fov; K.aspect = C.aspect; K.matrix.multiplyMatrices(M4, C.matrixWorld); K.matrix.decompose(K.position, K.quaternion, K.scale); K.updateMatrixWorld(true); kp.copy(K.position);
    uzG.matrix.makeTranslation(0, (o.katIY-14)*.42-(o.yuksel||0)*.6, 0).premultiply(M4);
    // gölge atanlar
    for (let i = 0; i < 4; i++) { const c = o.cars[i]; if (c && c.m.g.visible) { const p = c.m.g.position; nes[i].set(p.x, p.z, 1.25*c.m.g.scale.x, Math.max(0, p.y)); } else nes[i].set(0, 0, .01, 99); }
    const bp = o.ballG.position; nes[4].set(bp.x, bp.z, .9, o.ballG.visible ? Math.max(0, bp.y-.95) : 99); if (topM) topM.uniforms.uIsi.value = o.isi || 0;
    // kaleler
    // kamera onune giren kale v54'teki gibi yari saydam (genis acida ucte bir, kalenin arkasindan bakinca onda bir)
    const gdt = kis(o.saat-(gizS.t ?? o.saat), 0, .1), gz2 = U.uGizle.value; gizS.t = o.saat; for (const g of o.goals) { const e = g.sx > 0 ? 'y' : 'x', h = 1-g.fm.opacity; gz2[e] += (h-gz2[e])*Math.min(1, gdt*9); if (h === 0 && gz2[e] < .01) gz2[e] = 0; }
    const say = gz2.x > 0 || gz2.y > 0; if (say !== gizS.say) { gizS.say = say; if (say && !kaleOn.length) for (const m of kaleKat) { const d = m.material.clone(); d.uniforms = m.material.uniforms; d.defines = m.material.defines; d.colorWrite = false; d.transparent = true; d.toneMapped = false; d._fx = 1; const k = new T.Mesh(m.geometry, d); k.matrixAutoUpdate = false; k.matrix.copy(m.matrix); k.frustumCulled = false; k.renderOrder = 26; k.castShadow = false; m.parent.add(k); kaleOn.push(k); }
      for (const m of kaleKat) { m.material.transparent = say; m.material.needsUpdate = true; m.renderOrder = say ? 27 : 1; } for (const k of kaleOn) { k.visible = say; k.material.needsUpdate = true; } }
    for (const g of o.goals) { const s = g.sx > 0 ? 1 : 0, e = s ? 'y' : 'x'; U.uKaleG.value[e] = o.GW*o.gwK[s]; U.uKaleP.value[e] = Math.max(o.gwK[s] > 1.02 ? (g.fm.emissiveIntensity-.25)*.5 : 0, (g.boom||0)*.7);
      const r = g.pm.uniforms; if (r.uRip.value < 4) { const h = r.uHit.value; U.uAgV.value.set((.5-h.x)*2*o.GW*g.sx*-1, h.y*5.8, r.uRip.value, g.sx); } g.g.visible = false; }
    if (duvarlar.length) { let a = false; for (const h of o.wallU.uHits.value) if (h.w < 1) a = true; for (const m of duvarlar) m.visible = a; }
    const gz = []; for (const x of [...o.gizli, ...o.islMeshes]) if (x && x.visible) { x.visible = false; gz.push(x); }
    otDiz(); gucDiz(); const ac = R.autoClear, tm = R.toneMapping; R.info.autoReset = false; R.info.reset();
    if (!sade) { hedef(); R.autoClear = false;
      const c0 = o.cars.find(c => c.human) || o.cars[0], P = c0 ? c0.m.g.position : bp, fx = (P.x+bp.x)/2, fz = (P.z+bp.z)/2, br = 30/GB; gK.position.set(Math.round(fx/br)*br, 0, Math.round(fz/br)*br).addScaledVector(gunes, 40); gK.lookAt(gK.position.x-gunes.x, gK.position.y-gunes.y, gK.position.z-gunes.z); gK.updateMatrixWorld();
      U.uGolgeM.value.copy(yarimM).multiply(gK.projectionMatrix).multiply(gK.matrixWorldInverse.copy(gK.matrixWorld).invert()); U.uGolge.value = null; S.overrideMaterial = derin; R.setRenderTarget(golgeRT); R.clear(); R.render(S, gK); S.overrideMaterial = null; U.uGolge.value = golgeRT.depthTexture;
      R.setRenderTarget(ana); R.clear(); R.render(S, K); const p = (t, m, h, x, y) => { m.uniforms.uT.value = t; m.uniforms.uP.value.set(x, y); gec(m, h); };
      p(ana.texture, parM, b1, 1/ana.width, 1/ana.height); p(b1.texture, buM, b2, .9/b1.width, 0); p(b2.texture, buM, b1, 0, .9/b1.height); p(b1.texture, buM, b2, 1.7/b1.width, 0); p(b2.texture, buM, b1, 0, 1.7/b1.height); sonM.uniforms.uT.value = ana.texture; sonM.uniforms.uB.value = b1.texture; gec(sonM, null);
    } else { R.setRenderTarget(null); R.autoClear = false; R.clear(); R.render(S, K); }
    R.autoClear = ac; R.toneMapping = tm; olc.cizim = R.info.render.calls; olc.ucgen = R.info.render.triangles; for (const x of gz) x.visible = true; isle.quaternion.copy(q0); isle.updateMatrixWorld(true);
  }

  // ---------- oyunun çağırdıkları
  const duvarlar = []; let duvarM = null, temaAd = '', adaAd = 'yesil'; const dokular = { gunbatimi: [gok, cevre] };
  const sirada = f => ben.macta && ben.macta() ? void setTimeout(sirada, 500, f) : f();   // geç gelen ada/gök maçın ortasında görünümü değiştirmez
  const adaYukle = st => uzakTur['?'+st] ??= uzakTur[st] ? Promise.resolve() : gl.loadAsync(`${Y}ada_${st}.glb`).then(g => { uzakTur[st] = []; yerlestir(g.scene, st); for (const m of uzakTur[st]) m.visible = false; sirada(() => ben.ada(adaAd)); }).catch(e => { delete uzakTur['?'+st]; throw e; });
  const onM = {}, onMal = m => onM[m.uuid] ??= (() => { const { GOLGE, DOGRUDAN, ...df } = m.defines; return mal(m.vertexShader, m.fragmentShader, m.uniforms, df, { side: m.side, transparent: m.transparent, depthWrite: m.depthWrite }, true); })();
  const ben = { ciz, karakter, olc, U, KAR, varMi: id => !!KAR[id],
    halka(renk, on) { return sar(koyE('halka', canli({ uTakim: v(renk.clone()) }, {}, on))); }, tac(g, on) { const s = sar(koyE('tac', canli({ uIsi: v(1.3) }, { ESYA: 1 }, on)), !on); s.scale.setScalar(1.12); g.add(s); }, blok() { return new T.Mesh(blokG, buzM); }, buzDuvar(m) { const a = 'col*(1.1+uH)'; if (m.fragmentShader.includes(a)) { m.fragmentShader = m.fragmentShader.replace(a, 'col*col*vec3(.30,.62,.92)*(.75+cr*.55+uH*.9)'); m.needsUpdate = true; } },
    dalga() { const m = mal(DALGA_V, DALGA_F, { uRenk: v(C3(1, 1, 1)), uSay: v(1) }, {}, { transparent: true, depthWrite: false, side: T.DoubleSide }); m.color = m.uniforms.uRenk.value; Object.defineProperty(m, 'opacity', { get: () => m.uniforms.uSay.value, set: x => { m.uniforms.uSay.value = x; } }); return m; },
    alev(renk) { const m = mal(ALEV_V, ALEV_F, { uRenk: v(renk.clone()) }, {}, { transparent: true, depthWrite: false, blending: T.AdditiveBlending }); m.color = m.uniforms.uRenk.value; return m; },
    guc(ims, hz) { for (const k in ims) { const im = ims[k]; im.geometry = EP[k].g; im.material = canli({ uIsi: v(1) }, { ESYA: 1 }); im.layers.enable(1); im.userData.noOl = 1; gucler.push([im, new T.Matrix4().makeRotationY(-Math.PI/2).scale(new T.Vector3(1.12, 1.12, 1.12)).multiply(EP[k].m)]); } hz.geometry = new T.CylinderGeometry(.62, .62, 7, 20, 1, true).translate(0, 3.5, 0); hz.material = mal(HUZME_V, HUZME_F, {}, {}, { transparent: true, depthWrite: false, blending: T.AdditiveBlending }); hz.renderOrder = 25; },
    // Dolap önizlemesi: tür dosyasından tek ada ayrılır
    adaOn(st) { const g = new T.Group(), ic = new T.Group(); ic.scale.setScalar(.088); g.add(ic); g.position.y = 2.3; adaYukle(st).then(() => { const P = new T.Vector3(), O = new T.Vector3(112, 5, -34); for (const m of uzakTur[st]) { const A = m.geometry.attributes.position, ix = m.geometry.index.array, y = []; for (let i = 0; i < ix.length; i += 3) { P.fromBufferAttribute(A, ix[i]).applyMatrix4(m.matrix); if (Math.hypot(P.x-O.x, P.z-O.z) < 27) y.push(ix[i], ix[i+1], ix[i+2]); } if (!y.length) continue; const q = new T.BufferGeometry(); for (const k in m.geometry.attributes) q.setAttribute(k, m.geometry.attributes[k]); q.setIndex(y); const e = new T.Mesh(q, onMal(m.material)); e.frustumCulled = false; e.matrixAutoUpdate = false; e.matrix.makeTranslation(-O.x, -O.y, -O.z).multiply(m.matrix); e.renderOrder = m.renderOrder; ic.add(e); } }).catch(() => {}); return g; },
    duvar(m) { duvarM = m; m.fragmentShader = m.fragmentShader.replace('float al=band*', 'float al=0.*band*').replace('al=max(al,top*.95);', ''); m.needsUpdate = true; },
    arena(g, hx, hz, gw) { HX = hx; HZ = hz; U.uSaha.value.set(hx-33, hz-19, gw-6.3); duvarlar.length = 0; for (const o of g.children) { o.visible = false; if (o.material === duvarM) duvarlar.push(o); } },
    top: topKur, topRenk(id) { if (!topM) return; const b = topBoya(id); for (const k in b) topM.uniforms[k].value = b[k].value; },
    ada(st) { adaAd = st; if (Array.isArray(uzakTur[st])) for (const k in uzakTur) { if (Array.isArray(uzakTur[k])) for (const m of uzakTur[k]) m.visible = k === st; } else adaYukle(st).catch(() => {}); },
    tema(id, goz) {
      const t = TEMA[id] || TEMA.gunbatimi, anah = id+goz; if (temaAd === anah) return; temaAd = anah; const k = goz ? (t.fen > 2 ? .85 : .50) : 1;
      const uy = (g, c) => { if (temaAd !== anah) return; gokM.uniforms.uGok.value = g; U.uCevre.value = c; U.uGunR.value.setRGB(...t.gun).multiplyScalar(k); U.uGokR.value.setRGB(...t.gol).multiplyScalar(goz ? k*1.1 : 1); U.uPusR.value.setRGB(...t.pus).multiplyScalar(k); U.uFener.value = goz ? t.fen*.7 : t.fen; U.uPoz.value = t.poz; U.uGokA.value.set(t.ek[0], t.ek[1], t.ek[2]*(goz ? .52 : 1), U.uGokA.value.w); };
      const d = dokular[id]; if (d) return uy(...d); Promise.all([wp('gok_'+id, false), wp('cevre_'+id, true)]).then(L => { dokular[id] = L; sirada(() => uy(...L)); }).catch(() => { if (temaAd === anah) uy(gok, cevre); });
    } };
  return ben;
}
