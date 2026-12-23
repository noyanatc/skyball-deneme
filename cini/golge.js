// SkyBall "Çini Ada" gölgelendiricileri. Durgun dünya: ışık Cycles'ta işlenmiş. Hareketliler: gerçek gölge haritası.
export const EMAX = 3;
const GER = `vec2 ger(vec2 p){ vec2 a = abs(p), s = sign(p); float gz = uSaha.z+smoothstep(27., 31., a.x)*max(0., (p.x < 0. ? uKaleG.x : uKaleG.y)-6.3-uSaha.z); a.x = a.x < 26. ? a.x*(1.+uSaha.x/26.) : a.x+uSaha.x; a.y = a.y < 6.3 ? a.y*(1.+gz/6.3) : a.y < 12. ? mix(6.3+gz, 12.+uSaha.y, (a.y-6.3)/5.7) : a.y+uSaha.y; return a*s; }`;
export const ORTAK = /* glsl */`
#define PI 3.14159265
precision highp sampler2DShadow;
uniform sampler2D uCevre, uIsik; uniform float uZaman, uPoz; uniform vec3 uGunes; uniform vec4 uNes[5]; uniform vec3 uGunR, uGokR, uPusR, uSaha; uniform vec2 uKaleG; uniform float uFener; uniform mat4 uGolgeM;
#ifdef GOLGE
uniform sampler2DShadow uGolge;
#endif
#define GE (vec3(1.655, 1.374, 1.026)*uGunR)
const vec3 GOLGEE = vec3(.27, .37, .55);          // gunes ve golgedeki isik (Blender olcumu)
vec3 cevre(vec3 d, float l){ vec3 c = textureLod(uCevre, vec2(atan(d.z, d.x)*.1591549+.5, asin(clamp(d.y, -1., 1.))*.3183099+.5), l).rgb; return c*c*4.; }
// buyuk saha (2v2): islenmis kucuk ada disa dogru gerilir; topla = tersi. uSaha: (HX-33, HZ-19, GW-6.3)
vec2 ger(vec2 p){ vec2 a = abs(p), s = sign(p); float gz = uSaha.z+smoothstep(27., 31., a.x)*max(0., (p.x < 0. ? uKaleG.x : uKaleG.y)-6.3-uSaha.z); a.x = a.x < 26. ? a.x*(1.+uSaha.x/26.) : a.x+uSaha.x; a.y = a.y < 6.3 ? a.y*(1.+gz/6.3) : a.y < 12. ? mix(6.3+gz, 12.+uSaha.y, (a.y-6.3)/5.7) : a.y+uSaha.y; return a*s; }
vec2 topla(vec2 p){ vec2 a = abs(p), s = sign(p), q = vec2(26., 12.)+uSaha.xy; a.x = a.x < q.x ? a.x*26./q.x : a.x-uSaha.x; float g = 6.3+uSaha.z+smoothstep(27., 31., a.x)*max(0., (p.x < 0. ? uKaleG.x : uKaleG.y)-6.3-uSaha.z); a.y = a.y < g ? a.y*6.3/g : a.y < q.y ? mix(6.3, 12., (a.y-g)/(q.y-g)) : a.y-uSaha.y; return a*s; }
vec3 zeminE(vec2 p){ p = topla(p); vec3 c = textureLod(uIsik, vec2(p.x/112.+.5, p.y/77.+.5), 0.).rgb; return c*c*3.; }
#ifndef KOSE
float golge(vec3 p, float yari){
#ifdef GOLGE
  vec3 q = (uGolgeM*vec4(p, 1.)).xyz; if (any(lessThan(q, vec3(0.))) || any(greaterThan(q, vec3(1.)))) return 1.; q.z -= .0022;
#ifdef TEK
  return textureLod(uGolge, q, 0.);
#else
  float s = 0.; for (int i = 0; i < 8; i++){ float a = float(i)*2.399963, r = sqrt((float(i)+.5)/8.)*yari; s += textureLod(uGolge, q+vec3(cos(a)*r, sin(a)*r, 0.), 0.); } return s*.125;
#endif
#else
  return 1.;
#endif
}
#endif
float temas(vec3 p){                                             // ayak altı koyuluğu; sade kipte asıl gölge budur
  float k = 1.; for (int i = 0; i < 5; i++){ vec4 n = uNes[i]; float h = max(n.w-p.y, 0.);
#ifdef GOLGE
    vec2 d = p.xz-n.xy; float g = .55;
#else
    vec2 d = p.xz-n.xy+uGunes.xz/uGunes.y*(h+n.z*.7); float g = .62;
#endif
    float r = n.z*(1.+h*.16); k *= 1.-g*exp(-dot(d, d)/(r*r)*1.5)/(1.+h*
#ifdef GOLGE
    1.6
#else
    .14
#endif
    ); } return k; }
vec3 neutral(vec3 c){ c *= uPoz; float x = min(c.r, min(c.g, c.b)), o = x < .08 ? x-6.25*x*x : .04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p < .76) return c; float d = .24, n = 1.-d*d/(p+d-.76); c *= n/p; return mix(c, vec3(n), 1.-1./(.15*(p-n)+1.)); }
vec3 srgb(vec3 c){ return mix(c*12.92, 1.055*pow(max(c, 0.), vec3(.41666))-.055, step(.0031308, c)); }
vec3 ton(vec3 c){ c = srgb(neutral(c)); float l = dot(c, vec3(.3, .59, .11)); c = mix(vec3(l), c, 1.07); c = mix(c, c*c*(3.-2.*c), .16); return c+vec3(.006, .002, -.004)*(1.-l); }
vec4 son(vec3 c, float a){
#ifdef DOGRUDAN
  return vec4(ton(c), a);
#else
  return vec4(min(c, 24.), a);
#endif
}
vec3 pus(vec3 c, float d){ float k = 1.-exp(-max(d-85., 0.)*.0011); return mix(c, uPusR, k); }
vec3 parla(vec3 N, vec3 V, float ro, vec3 F0, float gun, float ort){          // yansıma + güneş parıltısı
  float nv = clamp(dot(N, V), 0., 1.); vec3 F = F0+(max(vec3(1.-ro), F0)-F0)*pow(1.-nv, 5.); vec3 R = reflect(-V, N); vec3 e = cevre(R, ro*6.5);
  e = mix(vec3(.10, .20, .05), e, smoothstep(-.25, .10, R.y));
  vec3 H = normalize(V+uGunes); float a = max(ro*ro, .02), nh = clamp(dot(N, H), 0., 1.), nl = clamp(dot(N, uGunes), 0., 1.), d = nh*nh*(a*a-1.)+1.; return e*F*ort+GE*PI*nl*gun*F*min(a*a/(PI*d*d)*.25/max(.35, nl*nv+.2), 9.); }
#ifndef KOSE
vec3 dokuN(sampler2D t, vec2 uv, vec3 N, vec3 p, float k, out vec4 h){ h = texture2D(t, uv); vec2 q = (h.xy*2.-1.)*k; vec3 a = dFdx(p), b = dFdy(p); vec2 s = dFdx(uv), r = dFdy(uv); vec3 T = a*r.y-b*s.y, B = b*s.x-a*r.x; float m = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20)); return normalize(N+(T*q.x-B*q.y)*m*sign(s.x*r.y-s.y*r.x+1e-20)); }
#endif
`;
export const CIM = /* glsl */`
float sdr(vec2 p){ vec2 q = abs(p)-vec2(26., 12.)-uSaha.xy; return length(max(q, 0.))+min(max(q.x, q.y), 0.)-7.; }
float kirec(vec2 p, float w){ float r = length(p), d = min(min(abs(p.x), abs(r-6.)), min(abs(length(vec2(abs(p.x)-33.-uSaha.x, p.y))-9.), abs(sdr(p)+.7))); if (sdr(p) > -.6) d = abs(sdr(p)+.7); return 1.-smoothstep(.10-w, .10+w, d); }
float elps(vec2 p, float c, vec2 r, float w){ float d = length(vec2(p.x-c, p.y)/r)-1.; return 1.-smoothstep(-w, w, d*min(r.x, r.y)); }
vec3 cimRenk(vec2 p, float w){
  float s = abs(fract((p.x/4.714+.5)*.5)-.5)*2.*4.714; float k = smoothstep(-w, w, 4.714*.5-s); float r = length(p);
  if (r < 5.9){ float t = atan(-p.y, p.x), q = PI*.25, a = mod(t+q*.5, q)-q*.5, b = mod(t, q)-q*.5; vec2 A = r*vec2(cos(a), sin(a)), B = r*vec2(cos(b), sin(b));
    float m = max(max(elps(A, 3.9, vec2(1.35, .62), w), elps(B, 2.55, vec2(.85, .42), w)), max(1.-smoothstep(.28-w, .28+w, abs(r-1.25)), 1.-smoothstep(.6-w, .6+w, r))); k = mix(.22+.78*m, k, smoothstep(5.75-w, 5.75+w, r)); }
  return mix(vec3(.050, .245, .026), vec3(.188, .455, .040), k)*(1.+.09*sin(p.x*.83+2.*sin(p.y*.61))*sin(p.y*.97+1.7*sin(p.x*.47))); }
`;
// ---------- işlenmiş (bake) dünya
export const DUNYA_V = /* glsl */`
attribute vec4 aRenk; varying vec4 vR; varying vec2 vU; varying vec3 vN, vP; uniform vec3 uSaha; uniform vec2 uKaleG; uniform vec4 uAgV;
GERME
#ifdef BOYA
attribute vec4 aMat; varying vec4 vM;
#endif
void main(){ vR = aRenk; vN = normal;
#ifdef BOYA
  vM = aMat;
#else
  vU = uv;
#endif
  vec4 w = modelMatrix*vec4(position, 1.);
#ifdef KALE
  { float g = w.x < 0. ? uKaleG.x : uKaleG.y, a = abs(w.z); w.z = sign(w.z)*(a < 6.1 ? a*(g-.2)/6.1 : a+g-6.3);              // kale genisler (buyuk saha, DEV KALE): direkler kalinlasmaz
#ifdef BOYA
    if (aMat.y < .5 && abs(w.x) > 33.7 && w.x*uAgV.w > 0.){ float d = length(w.zy-uAgV.xy); w.x += sign(w.x)*sin(d*2.3-uAgV.z*15.)*exp(-d*.30)*exp(-uAgV.z*1.8)*.75*smoothstep(33.7, 35.5, abs(w.x)); }   // ag dalgalanir
#endif
    w.x += sign(w.x)*uSaha.x; }
#elif !defined(UZAK)
  w.xz = ger(w.xz);
#endif
  vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`.replace('GERME', GER);
export const DUNYA_F = ORTAK+/* glsl */`
varying vec4 vR; varying vec2 vU; varying vec3 vN, vP; uniform vec2 uGizle, uKaleP;                          // kamera kalenin arkasındaysa kale saydamlasir: x sol, y sag kale
#ifdef BOYA
varying vec4 vM;
#else
uniform sampler2D uDoku, uNor; uniform float uNk;
#endif
#if defined(BOYA) && !defined(UZAK) && !defined(KALE)
float yaprak(vec3 p, vec3 n, float gun){ vec3 a = abs(n); vec2 q = a.x > max(a.y, a.z) ? p.zy : a.y > a.z ? p.xz : p.xy; float w = max(fwidth(p.x)+fwidth(p.y)+fwidth(p.z), .001), y = 0., ort = 0.;
  for (int i = 0; i < 2; i++){ float o = i == 0 ? 2.3 : 3.4; vec2 g = q*o+float(i)*vec2(.37, .61), k = floor(g), f = g-k-.5; vec3 h = fract(sin(vec3(dot(k, vec2(127.1, 311.7)), dot(k, vec2(269.5, 183.3)), dot(k, vec2(419.2, 371.9)))+float(i)*7.)*43758.5453); float t = h.x*6.283; f = mat2(cos(t), sin(t), -sin(t), cos(t))*(f+(h.yz-.5)*.22); float dd = length(vec2(f.x*1.05, f.y*(2.0+f.x))), m = smoothstep(.50, .24, dd), s = (h.z-.42)*.62+f.y*1.3*(.4+gun)-smoothstep(.10, .0, abs(f.y))*.08; y = mix(y-.10, s, m); }
  return 1.+y*(1.-smoothstep(.10, .34, w)); }
#endif
void main(){
#ifdef KALE
  float kaleA = 1.-(vP.x > 0. ? uGizle.y : uGizle.x); if (kaleA < .02) discard;   // one giren kale yari saydam; cini.js once derinligi, sonra tek kat rengi cizer
#endif
  vec3 V = cameraPosition-vP; float dist = length(V); V /= dist; vec3 N = normalize(vN);
#ifndef BOYA
  if (!gl_FrontFacing) N = -N;
#endif
  vec3 E = vR.rgb*vR.rgb*3.; float L = vR.a*vR.a*3., gun = smoothstep(.50, 1.0, L); vec3 E0 = E; E *= mix(uGokR, uGunR, gun);
#ifdef BOYA
  float ro = vM.x, me = vM.y; vec3 c = E;
#if !defined(UZAK) && !defined(KALE)
  if (ro > .66 && ro < .74 && me < .1 && max(c.g, c.r) > min(c.g, min(c.r, c.b))*1.35) c *= yaprak(vP, N, gun);
#endif
  vec3 F0 = mix(vec3(.04), clamp(E0/max(L, .06), 0., 1.), me); vec3 e = E0*vM.z*3.*uFener; float ko = me*.7;
#else
  vec4 h; vec3 G = N; N = dokuN(uNor, vU, N, vP, uNk, h); float ro = h.z, me = 0., ko = 0.; vec3 c = E*texture2D(uDoku, vU).rgb*(1.+gun*clamp((dot(N, uGunes)-dot(G, uGunes))*1.2, -.6, .8)); vec3 F0 = vec3(.04), e = vec3(0.);
#endif
  vec3 s = parla(N, V, ro, F0, gun, clamp(L*1.15, .12, 1.)); 
#ifdef KALE
  e += c*(vP.x < 0. ? uKaleP.x : uKaleP.y)*1.1;
#endif
  gl_FragColor = son(pus(c*(1.-ko)*(1.-me*.3)+s+e, dist), 1.);
#ifdef KALE
  gl_FragColor.a = kaleA;
#endif
}`;
// ---------- zemin: saha, teras, bahçe
export const ZEMIN_V = /* glsl */`varying vec3 vN, vP; uniform vec3 uSaha; uniform vec2 uKaleG;
GERME
void main(){ vN = normal; vec4 w = modelMatrix*vec4(position, 1.); w.xz = ger(w.xz); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`.replace('GERME', GER);
export const ZEMIN_F = ORTAK+CIM+/* glsl */`
varying vec3 vN, vP; uniform sampler2D uDoku, uNor; uniform float uNk; uniform sampler2D uIz; uniform float uHalka;
void main(){ vec3 V = cameraPosition-vP; float dist = length(V); V /= dist; vec3 N = normalize(vN), G = N; vec3 E = zeminE(vP.xz); float gun = smoothstep(.55, 1.05, dot(E, vec3(.3, .59, .11))); vec4 h;
#ifdef TERAS
  vec2 u = vP.xz*.16; N = dokuN(uNor, u, N, vP, uNk, h); vec3 al = texture2D(uDoku, u).rgb; float ro = h.z;
#else
  vec2 u = vP.xz*.34; N = dokuN(uNor, u, N, vP, uNk, h); vec3 t = texture2D(uDoku, u).rgb*texture2D(uDoku, vP.zx*.071).rgb, o = textureLod(uDoku, u, 9.).rgb; float y = clamp(dot(t, vec3(.33))/dot(o*o, vec3(.33)), .35, 2.); float ro = .75;
#ifdef BAHCE
  vec3 al = vec3(.105, .36, .045)*mix(.8, 1.2, h.x)*y;
#else
  float w = max(fwidth(vP.x)+fwidth(vP.z), .012)*.6; vec3 al = cimRenk(vP.xz, w)*mix(1., y, .75); float ic = smoothstep(33.2, 33., abs(vP.x)-uSaha.x); al = mix(al, vec3(.86, .85, .76)*mix(1., y, .25), kirec(vP.xz, w)*ic); float uz = smoothstep(14., 30., dist), tel = texture2D(uDoku, vP.xz*vec2(1.35, .42)).g*texture2D(uDoku, vP.zx*vec2(.83, .31)+.37).g/max(o.g*o.g, .001); al *= mix(.52, .97, smoothstep(9., 27., dist))*mix(1., clamp(tel, .45, 1.75), .55*uz*clamp(60./dist-.35, 0., 1.));
#endif
#endif
  float sh = golge(vP, .0028); E = mix(min(E, GOLGEE*(.4+.6*E.b/.64)), E, sh); gun *= sh; E *= 1.+gun*clamp((dot(N, uGunes)-dot(G, uGunes))*1.1, -.5, .6); E *= temas(vP)*mix(uGokR, uGunR, gun); vec3 ek = vec3(0.);
#if !defined(TERAS) && !defined(BAHCE)
  { vec2 hs = vec2(33., 19.)+uSaha.xy; ek = texture2D(uIz, vec2(vP.x/(hs.x+5.)*.5+.5, .5-vP.z/hs.y*.5)).rgb*.10; if (uHalka > 0.){ float pd = abs(length(vP.xz)-uHalka*40.); ek += vec3(.42, .36, .26)*smoothstep(1.2, 0., pd)*(1.-uHalka)*(1.-uHalka); } }
#endif
  gl_FragColor = son(ek+al*E+parla(N, V, ro, vec3(.03), gun*.6, .35), 1.); }`;
// ---------- çim yaprakları (örneklenmiş)
export const OT_V = '#define KOSE\n'+ORTAK+CIM+/* glsl */`
attribute vec3 aKaro, aOt; centroid varying vec3 vC, vG, vY; uniform vec2 uKaro, uBoy; uniform vec3 uKalin;                           // aKaro: karo kosesi + yaprak payi; aOt: (yaprak no, kenar, yukseklik); uKaro: (boy, yaprak sayisi)
float ras(float n){ return fract(sin(n)*43758.5453); }
void main(){ float n = aOt.x+dot(floor(aKaro.xy/uKaro.x+.5), vec2(37.31, 71.77)); vec2 g = vec2(ras(n*1.13), ras(n*1.71+3.7)); vec2 p = aKaro.xy+g*uKaro.x;
  float d = distance(vec3(p.x, 0., p.y), cameraPosition), sd = sdr(p); float yk = smoothstep(uBoy.x-.6, uBoy.x+.6, d)*(1.-smoothstep(uBoy.y-uKalin.z, uBoy.y, d))*step(sd, -.12)*step(aOt.x, aKaro.z*uKaro.y); float a = ras(n+8.1)*6.283; float H = mix(.11, .25, ras(n+5.3))*yk, W = clamp(d*uKalin.x, .015, uKalin.y)*yk;
  if (yk < .01){ gl_Position = vec4(2., 2., 2., 1.); return; }
  vec2 e = vec2(ras(n+1.3), ras(n+2.9))-.5; e = e*.22+vec2(.05, .03)*sin(uZaman*1.7+p.x*.35+p.y*.22+e.x*2.);
  for (int i = 0; i < 4; i++){ vec2 q = p-uNes[i].xy; float r = length(q); float b = (1.-smoothstep(.5, 1.7, r))*step(uNes[i].w, .5); e += q/max(r, .1)*b*.28; H *= 1.-.6*b; }
  vec3 P = vec3(p.x, 0., p.y); vec2 sg = normalize(vec2(-(cameraPosition.z-p.y), cameraPosition.x-p.x)); P.xz += mix(vec2(cos(a), sin(a)), sg, .6)*W*aOt.y; if (aOt.z > .5){ P.y = H; P.xz += e; }
  vec3 c = cimRenk(p, .05)*mix(.75, 1.28, ras(n+6.6)); c = mix(c, vec3(.90, .89, .80), kirec(p, .02)); c *= mix(.42, 1.36, aOt.z); vec3 E = zeminE(p); float ta = temas(vec3(p.x, 0., p.y)); vG = c*min(E, GOLGEE)*ta*uGokR; vY = vec3(p.x, .05, p.y); E *= ta;
  vec3 N = normalize(vec3(e.x*3.+cos(a)*.5, 1., e.y*3.+sin(a)*.5)), V = normalize(cameraPosition-P), Hh = normalize(V+uGunes); float gun = smoothstep(.55, 1.05, E.r); E *= (1.+gun*.45*(dot(N, uGunes)-.62))*mix(uGokR, uGunR, gun);
  vC = c*E+aOt.z*gun*pow(max(dot(N, Hh), 0.), 22.)*vec3(.30, .30, .16)*uGunR; gl_Position = projectionMatrix*viewMatrix*vec4(P, 1.); }`;
export const OT_F = ORTAK+/* glsl */`centroid varying vec3 vC, vG, vY; void main(){ gl_FragColor = son(max(mix(vG, vC, golge(vY, .002)), vec3(.004, .012, .002)), 1.); }`;
// ---------- hareketliler: Pırpır ve top
export const CANLI_V = /* glsl */`
varying vec3 vN, vP; varying vec2 vU; varying vec4 vR, vM;
#ifndef TOP
attribute vec4 aRenk, aMat;
#endif
void main(){ vU = uv;
#ifndef TOP
  vR = aRenk; vM = aMat;
#endif
  mat4 M = modelMatrix;
#ifdef USE_INSTANCING
  M = modelMatrix*instanceMatrix;
#endif
  vN = mat3(M)*(normal/vec3(dot(M[0], M[0]), dot(M[1], M[1]), dot(M[2], M[2]))); vec4 w = M*vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;
export const CANLI_F = ORTAK+/* glsl */`
varying vec3 vN, vP; varying vec2 vU; varying vec4 vR, vM; uniform vec3 uTakim; uniform mat3 uBoya; uniform float uIsi, uSol;
#ifdef TOP
uniform sampler2D uDoku, uNor; uniform vec3 uZem, uM1, uM2, uM3; uniform vec2 uCam;
#endif
void main(){ if (uSol < .99 && fract(52.98292*fract(dot(floor(gl_FragCoord.xy), vec2(.0671106, .0058372)))) > uSol) discard; vec3 V = normalize(cameraPosition-vP), N = normalize(vN); if (!gl_FrontFacing) N = -N;
#ifdef TOP
  vec4 h; N = dokuN(uNor, vU, N, vP, .9, h); vec3 t = texture2D(uDoku, vU).rgb; float ro = h.z, me = h.w, ao = 1., em = 0., yum = 0., yu = 0.;             // cini topun boyalari: zemin sir, kobalt, firuze, mercan ayri ayri degisir
  float zem = smoothstep(.22, .62, min(t.r, min(t.g, t.b))), kir = smoothstep(.02, .20, t.r-max(t.g, t.b)*1.15), fir = smoothstep(.02, .14, t.g-t.r*1.3)*(1.-smoothstep(.0, .22, t.b-t.g)); float li = dot(t, vec3(.33));
  vec3 al = mix(mix(uM1, uM2, fir), uM3, kir)*clamp(li*4.5, .45, 1.35); al = mix(al, uZem*clamp(li*1.35, .7, 1.1), zem); al = mix(al, t, uCam.y*0.); me = max(me, uCam.x); if (uCam.x > .5) ro = max(ro, .16);
#else
  vec3 al = vR.rgb*vR.rgb; float ao = vR.a, ro = vM.x, me = vM.y, em = vM.z*2.6, yum = 0., yu = 0.; if (vM.w > .8) al = uTakim; else if (vM.w > .3){ al = clamp(uBoya*al, 0., 1.); yum = 1.; em = 0.; } else if (vM.w > .1) yu = 1.;
#endif
  vec2 z = vP.xz-uGunes.xz/uGunes.y*max(vP.y, 0.); float vis = smoothstep(.55, 1.05, dot(zeminE(clamp(z, vec2(-54., -36.), vec2(54., 36.))), vec3(.3, .59, .11)));
  float nl = dot(N, uGunes), sh = golge(vP+N*.05, .0016)*vis; float ya = .22*yum+.42*yu, d = clamp((nl+ya)/(1.+ya), 0., 1.); sh = mix(sh, vis, yu*.45);
  vec3 gok = mix(vec3(.50, .58, .70), vec3(.56, .50, .42), yum)*(1.+.18*yu), yer = mix(vec3(.20, .30, .10), vec3(.46, .30, .10), yum)*(.45+.55*vis); vec3 A = mix(yer, gok, N.y*.5+.5)*mix(1., ao*ao, .9)*mix(uGokR, uGunR, .25);
  A *= mix(.55, 1., smoothstep(-.1, .7, vP.y+N.y*.4)); vec3 E = A+GE*d*sh*mix(1., ao, .35);
  vec3 F0 = mix(vec3(.04), al, me)*mix(vec3(1.), vec3(.8, .45, .2), yum); float nv = clamp(dot(N, V), 0., 1.); vec3 c = al*(1.-me)*E*mix(vec3(1.), vec3(.70, .80, .80), yum)+al*yum*uGunR*(.04+.12*pow(1.-abs(nl), 3.)*vis*vec3(1., .5, .2));
#ifdef KANAT
  c += mix(al, vec3(1.), .16)*GE*vis*(.20+.34*clamp(-nl+.25, 0., 1.));                                   // ince tüy ışığı geçirir
#endif
  c += parla(N, V, ro, F0, sh, ao)*mix(vec3(1.), vec3(.75, .42, .18), yum)+pow(1.-nv, 3.5)*(.10+.26*yum)*mix(mix(vec3(.75, .88, 1.), vec3(1., .66, .30), yum), vec3(1., .74, .36), vis*max(nl, 0.))*(.35+.65*max(N.y, 0.))*ao*mix(uGokR, uGunR, .5);
#ifdef TOP
  c += pow(1.-nv, 2.)*vec3(1., .42, .10)*uIsi*2.2;
#endif
#ifdef ESYA
  c += al*.22*uIsi;                                                                                        // güç parçası uzaktan da seçilsin
#endif
  gl_FragColor = son(c+al*em, 1.); }`;
export const DERIN_V = `void main(){ vec4 p = vec4(position, 1.);
#ifdef USE_INSTANCING
  p = instanceMatrix*p;
#endif
  gl_Position = projectionMatrix*viewMatrix*modelMatrix*p; }`;
export const DERIN_F = `void main(){ gl_FragColor = vec4(1.); }`;
// ---------- su
export const SU_V = /* glsl */`varying vec2 vU; varying vec3 vP, vN; uniform vec3 uSaha; uniform vec2 uKaleG;
GERME
void main(){ vU = uv; vN = normal; vec4 w = modelMatrix*vec4(position, 1.);
#ifndef SELALE
  w.xz = ger(w.xz);
#endif
  vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`.replace('GERME', GER);
export const SU_F = ORTAK+/* glsl */`
varying vec2 vU; varying vec3 vP, vN; uniform sampler2D uNor, uDoku;
void main(){ vec3 V = cameraPosition-vP; float dist = length(V); V /= dist;
#ifdef SELALE
  float t = uZaman; vec2 u = vec2(vU.x/1.5, vU.y/.6); float eg = sin(u.y*7.-t*2.)*.012; float a = texture2D(uNor, vec2(u.x*2.6+eg, u.y*.42-t*.30)).x, b = texture2D(uNor, vec2(u.x*5.3+.3-eg, u.y*.75-t*.47)).y; float k = smoothstep(.36, .64, a*.5+b*.5), x = abs(u.x*2.-1.);
  float al = smoothstep(1., .80, x+(a-.5)*.45)*(1.-smoothstep(.50, 1., u.y+(b-.5)*.4)); vec3 c = mix(vec3(.24, .54, .68), vec3(.80, .93, .98), k); c = mix(c, vec3(1.05), smoothstep(.09, .0, u.y)*.6);
  gl_FragColor = son(pus(c*mix(uGokR, uGunR, .6), dist), al*mix(.50, .88, k));
#else
  float t = uZaman; vec2 a = texture2D(uNor, vP.xz*.085+vec2(t*.021, t*.014), 1.5).xy+texture2D(uNor, vP.zx*.13-vec2(t*.018, -t*.024), 1.5).xy-1.; a *= 1.5*clamp(40./dist, .30, 1.); vec3 N = normalize(vec3(a.x*.6, 1., a.y*.6)); float nv = clamp(dot(N, V), 0., 1.), f = .025+.975*pow(1.-nv, 5.);
  float en = clamp(abs(vU.y)/.4592, 0., 1.), kn = min(en, 1.-en)*2.87, gun = smoothstep(.45, .9, zeminE(vP.xz*vec2(1.012, 1.02)).r), isk = mix(.50, 1.15, gun); vec3 rk = mix(uGokR, uGunR, .5*gun);
  vec2 dip = vP.xz-V.xz/max(V.y, .3)*.45+a*.35; vec3 cn = texture2D(uDoku, dip*.30, 1.).rgb; float der = smoothstep(.05, .95, kn);
  vec2 w = vP.xz*.24+a*.6; float k1 = texture2D(uNor, w*.62+t*vec2(.019, .011), 1.).x, k2 = texture2D(uNor, w.yx*.55-t*vec2(.014, .018), 1.).y, ag = pow(1.-min(abs(k1-k2)*3.6, 1.), 5.);
  vec3 su = mix(vec3(.16, .92, .84), vec3(.012, .47, .60), der); su = mix(su, su*cn*1.9, mix(.62, .22, der)); vec3 c = su*isk*rk*(.90+.35*(k1+k2-1.)); c += ag*mix(.10, .42, gun)*vec3(.62, 1., .92)*rk*clamp(70./dist, .5, 1.);
  float kop = smoothstep(.13+.16*(k1-.5), .02, kn); c = mix(c, vec3(.90, 1., .98)*isk*rk*.95, kop*.70); vec3 R = reflect(-V, N), H = normalize(V+uGunes); R.y = abs(R.y); c = mix(c, min(cevre(R, 2.), 1.4), clamp(f, .02, .34));
  float pr = texture2D(uNor, vP.xz*.9+t*vec2(.05, .03)).x*texture2D(uNor, vP.zx*1.1-t*vec2(.04, .05)).y; c += GE*gun*(pow(max(dot(N, H), 0.), 180.)*5.+smoothstep(.40, .52, pr)*pow(max(dot(N, H), 0.), 10.)*1.6); gl_FragColor = son(c, 1.);
#endif
}`;
// ---------- gökyüzü (tam ekran üçgen, en son çizilir)
export const GOK_V = /* glsl */`varying vec3 vD; uniform mat4 uTersIz; uniform vec3 uKam; void main(){ gl_Position = vec4(position.xy, 1., 1.); vec4 q = uTersIz*vec4(position.xy, 1., 1.); vD = q.xyz/q.w-uKam; }`;
export const GOK_F = ORTAK+/* glsl */`
varying vec3 vD; uniform sampler2D uGok, uNor; uniform vec4 uGokA; float ras3(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719)))*43758.5453); }         // uGokA: yildiz, kutup isigi, parlaklik, yukselme
void main(){ vec3 d = normalize(vD); float el = asin(d.y)*57.29578, a = atan(d.z, d.x)*.1591549+.5; vec2 u = vec2(a, clamp((el+50.+uGokA.w)/112., .002, .998)); vec3 c = textureGrad(uGok, u, vec2(0.), vec2(0.)).rgb; c = c*c*4.;
  if (el < -.6){ vec2 p = d.xz/-d.y; float k = texture2D(uNor, p*.35+uZaman*.012).x*texture2D(uNor, p.yx*.23-uZaman*.009).y; vec3 H = normalize(uGunes-d); c += smoothstep(.36, .60, k)*vec3(.20, .24, .24)*smoothstep(-.6, -5., el)*smoothstep(-48., -12., el)*step(c.r, .5); }
  if (uGokA.x > 0. && el > 0.){ vec3 q = d*95., b = floor(q); vec3 o = vec3(ras3(b), ras3(b+7.1), ras3(b+13.7)); float r = length(fract(q)-.2-.6*o), n = ras3(b+3.3); float bos = 1.-smoothstep(.05, .22, dot(c, vec3(.33)));
    c += step(.80, n)*smoothstep(.10+.10*fract(n*37.), .0, r)*(.6+.4*sin(uZaman*(1.+n*3.)+n*50.))*bos*smoothstep(2., 14., el)*mix(vec3(1.4, 1.2, .9), vec3(.9, 1.15, 1.6), fract(n*91.))*uGokA.x*1.5; }
  if (uGokA.y > 0. && el > 4.){ float s = 0.; vec2 p = d.xz/(d.y+.22); for (int i = 0; i < 3; i++){ float f = float(i); float y = p.x*(1.1+f*.35)+sin(p.y*1.3+uZaman*.10+f*2.1)*.55+sin(p.y*3.1-uZaman*.07+f)*.16; s += exp(-abs(fract(y*.42+f*.31)-.5)*13.)*(.55+.45*sin(p.y*9.+uZaman*.5+f*4.)); }
    float bos = 1.-smoothstep(.10, .50, dot(c, vec3(.33))); c += mix(vec3(.05, .85, .48), vec3(.42, .22, .95), smoothstep(18., 48., el))*s*smoothstep(4., 16., el)*smoothstep(78., 40., el)*bos*.55*uGokA.y; }
  gl_FragColor = son(c*uGokA.z, 1.); }`;
// ---------- taç yaprakları / kutlama
export const PUL_V = '#define KOSE\n'+ORTAK+/* glsl */`
attribute vec4 aP, aT; attribute vec3 aC; varying vec3 vC; uniform float uAn;                                             // aP: başlangıç+tohum, aT: hız+doğuş anı (<0: hep savrulan)
void main(){ float s = aP.w; vec3 p; float b = .075, t; if (aT.w < 0.){ t = uZaman*.6+s*40.; p = aP.xyz+vec3(t*1.7, -t*.55, sin(t*.9+s*9.)*1.2); vec3 B = vec3(44., 14., 40.); vec3 o = cameraPosition+vec3(0., -1., 0.); p = o+mod(p-o+B*.5, B)-B*.5; b *= smoothstep(5., 9., distance(p, cameraPosition)); }
  else { t = uAn-aT.w; p = aP.xyz+aT.xyz*(1.-exp(-t*1.6))/1.6+vec3(sin(t*3.+s*20.)*.4, -1.5*t*t*.5, cos(t*2.6+s*30.)*.4); b = .20*(1.-smoothstep(1.8, 3., t))*step(0., t); }
  float a = t*3.+s*50., c = cos(a), z = sin(a); vec3 q = vec3(position.x*c, position.y*sin(t*2.3+s*7.), position.x*z+position.y*.5)*b; p += q; if (p.y < .02) b = 0.; vC = aC*(.8+.5*abs(c))*mix(uGokR, uGunR, .6); gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.); if (b == 0.) gl_Position = vec4(2., 2., 2., 1.); }`;
export const PUL_F = ORTAK+/* glsl */`varying vec3 vC; void main(){ gl_FragColor = son(vC, 1.); }`;
// ---------- son işlem
export const TAM_V = `varying vec2 vU; void main(){ vU = position.xy*.5+.5; gl_Position = vec4(position.xy, 0., 1.); }`;
export const PARLAK_F = /* glsl */`varying vec2 vU; uniform sampler2D uT; uniform vec2 uP; void main(){ vec3 c = vec3(0.); for (int i = 0; i < 4; i++){ vec3 q = min(texture2D(uT, vU+(vec2(i&1, i>>1)-.5)*2.*uP).rgb, 3.); float l = max(q.r, max(q.g, q.b)); c += q*smoothstep(.95, 1.8, l); } gl_FragColor = vec4(c*.25, 1.); }`;
export const BULAN_F = /* glsl */`varying vec2 vU; uniform sampler2D uT; uniform vec2 uP; void main(){ vec3 c = texture2D(uT, vU).rgb*.1964; c += (texture2D(uT, vU+uP*1.411).rgb+texture2D(uT, vU-uP*1.411).rgb)*.2969; c += (texture2D(uT, vU+uP*3.294).rgb+texture2D(uT, vU-uP*3.294).rgb)*.0945; c += (texture2D(uT, vU+uP*5.6).rgb+texture2D(uT, vU-uP*5.6).rgb)*.0104; gl_FragColor = vec4(c, 1.); }`;
export const SON_F = ORTAK+/* glsl */`varying vec2 vU; uniform sampler2D uT, uB; uniform float uPar; void main(){ vec3 c = texture2D(uT, vU).rgb+texture2D(uB, vU).rgb*uPar; vec2 q = vU-.5; c *= 1.-dot(q, q)*.20; c = ton(c); float n = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); gl_FragColor = vec4(c+(n-.5)/255., 1.); }`;
