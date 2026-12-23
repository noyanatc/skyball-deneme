// SkyBall "Çini Ada" gölgelendiricileri. Durgun dünya: ışık Cycles'ta işlenmiş. Hareketliler: gerçek gölge haritası.
export const EMAX = 3;
export const ORTAK = /* glsl */`
#define PI 3.14159265
precision highp sampler2DShadow;
uniform sampler2D uCevre, uIsik; uniform float uZaman, uPoz; uniform vec3 uGunes; uniform vec4 uNes[3]; uniform mat4 uGolgeM;
#ifdef GOLGE
uniform sampler2DShadow uGolge;
#endif
const vec3 GE = vec3(1.655, 1.374, 1.026), GOLGEE = vec3(.27, .37, .55);          // gunes ve golgedeki isik (Blender olcumu)
vec3 cevre(vec3 d, float l){ vec3 c = textureLod(uCevre, vec2(atan(d.z, d.x)*.1591549+.5, asin(clamp(d.y, -1., 1.))*.3183099+.5), l).rgb; return c*c*4.; }
vec3 zeminE(vec2 p){ vec3 c = textureLod(uIsik, vec2(p.x/112.+.5, p.y/77.+.5), 0.).rgb; return c*c*3.; }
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
  float k = 1.; for (int i = 0; i < 3; i++){ vec4 n = uNes[i]; float h = max(n.w-p.y, 0.);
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
vec3 pus(vec3 c, float d){ float k = 1.-exp(-max(d-85., 0.)*.0011); return mix(c, vec3(.60, .78, .92), k); }
vec3 parla(vec3 N, vec3 V, float ro, vec3 F0, float gun, float ort){          // yansıma + güneş parıltısı
  float nv = clamp(dot(N, V), 0., 1.); vec3 F = F0+(max(vec3(1.-ro), F0)-F0)*pow(1.-nv, 5.); vec3 R = reflect(-V, N); vec3 e = cevre(R, ro*6.5);
  e = mix(vec3(.10, .20, .05), e, smoothstep(-.25, .10, R.y));
  vec3 H = normalize(V+uGunes); float a = max(ro*ro, .02), nh = clamp(dot(N, H), 0., 1.), nl = clamp(dot(N, uGunes), 0., 1.), d = nh*nh*(a*a-1.)+1.; return e*F*ort+GE*PI*nl*gun*F*min(a*a/(PI*d*d)*.25/max(.35, nl*nv+.2), 9.); }
#ifndef KOSE
vec3 dokuN(sampler2D t, vec2 uv, vec3 N, vec3 p, float k, out vec4 h){ h = texture2D(t, uv); vec2 q = (h.xy*2.-1.)*k; vec3 a = dFdx(p), b = dFdy(p); vec2 s = dFdx(uv), r = dFdy(uv); vec3 T = a*r.y-b*s.y, B = b*s.x-a*r.x; float m = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20)); return normalize(N+(T*q.x-B*q.y)*m*sign(s.x*r.y-s.y*r.x+1e-20)); }
#endif
`;
export const CIM = /* glsl */`
float sdr(vec2 p){ vec2 q = abs(p)-vec2(26., 12.); return length(max(q, 0.))+min(max(q.x, q.y), 0.)-7.; }
float kirec(vec2 p, float w){ float r = length(p), d = min(min(abs(p.x), abs(r-6.)), min(abs(length(vec2(abs(p.x)-33., p.y))-9.), abs(sdr(p)+.7))); if (sdr(p) > -.6) d = abs(sdr(p)+.7); return 1.-smoothstep(.10-w, .10+w, d); }
float elps(vec2 p, float c, vec2 r, float w){ float d = length(vec2(p.x-c, p.y)/r)-1.; return 1.-smoothstep(-w, w, d*min(r.x, r.y)); }
vec3 cimRenk(vec2 p, float w){
  float s = abs(fract((p.x/4.714+.5)*.5)-.5)*2.*4.714; float k = smoothstep(-w, w, 4.714*.5-s); float r = length(p);
  if (r < 5.9){ float t = atan(-p.y, p.x), q = PI*.25, a = mod(t+q*.5, q)-q*.5, b = mod(t, q)-q*.5; vec2 A = r*vec2(cos(a), sin(a)), B = r*vec2(cos(b), sin(b));
    float m = max(max(elps(A, 3.9, vec2(1.35, .62), w), elps(B, 2.55, vec2(.85, .42), w)), max(1.-smoothstep(.28-w, .28+w, abs(r-1.25)), 1.-smoothstep(.6-w, .6+w, r))); k = mix(.22+.78*m, k, smoothstep(5.75-w, 5.75+w, r)); }
  return mix(vec3(.050, .245, .026), vec3(.188, .455, .040), k)*(1.+.09*sin(p.x*.83+2.*sin(p.y*.61))*sin(p.y*.97+1.7*sin(p.x*.47))); }
`;
// ---------- işlenmiş (bake) dünya
export const DUNYA_V = /* glsl */`
attribute vec4 aRenk; varying vec4 vR; varying vec2 vU; varying vec3 vN, vP;
#ifdef BOYA
attribute vec4 aMat; varying vec4 vM;
#endif
void main(){ vR = aRenk; vN = normal;
#ifdef BOYA
  vM = aMat;
#else
  vU = uv;
#endif
  vec4 w = modelMatrix*vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;
export const DUNYA_F = ORTAK+/* glsl */`
varying vec4 vR; varying vec2 vU; varying vec3 vN, vP; uniform vec2 uGizle;                          // kamera kalenin arkasındaysa kale erir
#ifdef BOYA
varying vec4 vM;
#else
uniform sampler2D uDoku, uNor; uniform float uNk;
#endif
void main(){ if (uGizle.y > .01 && vP.x*uGizle.x > 32.4 && vP.x*uGizle.x < 38.6 && vP.y > .42 && abs(vP.z) < 7.6 && fract(52.98292*fract(dot(floor(gl_FragCoord.xy), vec2(.0671106, .0058372)))) < uGizle.y) discard;
  vec3 V = cameraPosition-vP; float dist = length(V); V /= dist; vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N; vec3 E = vR.rgb*vR.rgb*3.; float L = vR.a*vR.a*3., gun = smoothstep(.50, 1.0, L);
#ifdef BOYA
  float ro = vM.x, me = vM.y; vec3 c = E; vec3 F0 = mix(vec3(.04), clamp(E/max(L, .06), 0., 1.), me); vec3 e = c*vM.z*3.; float ko = me*.7;
#else
  vec4 h; vec3 G = N; N = dokuN(uNor, vU, N, vP, uNk, h); float ro = h.z, me = 0., ko = 0.; vec3 c = E*texture2D(uDoku, vU).rgb*(1.+gun*clamp((dot(N, uGunes)-dot(G, uGunes))*1.2, -.6, .8)); vec3 F0 = vec3(.04), e = vec3(0.);
#endif
  vec3 s = parla(N, V, ro, F0, gun, clamp(L*1.15, .12, 1.)); gl_FragColor = son(pus(c*(1.-ko)*(1.-me*.3)+s+e, dist), 1.); }`;
// ---------- zemin: saha, teras, bahçe
export const ZEMIN_V = /* glsl */`varying vec3 vN, vP; void main(){ vN = normal; vec4 w = modelMatrix*vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;
export const ZEMIN_F = ORTAK+CIM+/* glsl */`
varying vec3 vN, vP; uniform sampler2D uDoku, uNor; uniform float uNk;
void main(){ vec3 V = cameraPosition-vP; float dist = length(V); V /= dist; vec3 N = normalize(vN), G = N; vec3 E = zeminE(vP.xz); float gun = smoothstep(.55, 1.05, dot(E, vec3(.3, .59, .11))); vec4 h;
#ifdef TERAS
  vec2 u = vP.xz*.16; N = dokuN(uNor, u, N, vP, uNk, h); vec3 al = texture2D(uDoku, u).rgb; float ro = h.z;
#else
  vec2 u = vP.xz*.34; N = dokuN(uNor, u, N, vP, uNk, h); vec3 t = texture2D(uDoku, u).rgb*texture2D(uDoku, vP.zx*.071).rgb, o = textureLod(uDoku, u, 9.).rgb; float y = clamp(dot(t, vec3(.33))/dot(o*o, vec3(.33)), .35, 2.); float ro = .75;
#ifdef BAHCE
  vec3 al = vec3(.105, .36, .045)*mix(.8, 1.2, h.x)*y;
#else
  float w = max(fwidth(vP.x)+fwidth(vP.z), .012)*.6; vec3 al = cimRenk(vP.xz, w)*mix(1., y, .75); float ic = smoothstep(33.2, 33., abs(vP.x)); al = mix(al, vec3(.86, .85, .76)*mix(1., y, .25), kirec(vP.xz, w)*ic); al *= mix(.52, .90, smoothstep(9., 25., dist));
#endif
#endif
  float sh = golge(vP, .0028); E = mix(min(E, GOLGEE*(.4+.6*E.b/.64)), E, sh); gun *= sh; E *= 1.+gun*clamp((dot(N, uGunes)-dot(G, uGunes))*1.1, -.5, .6); E *= temas(vP);
  gl_FragColor = son(al*E+parla(N, V, ro, vec3(.03), gun*.6, .35), 1.); }`;
// ---------- çim yaprakları (örneklenmiş)
export const OT_V = '#define KOSE\n'+ORTAK+CIM+/* glsl */`
attribute vec4 aYer; attribute vec3 aYap; centroid varying vec3 vC, vG, vY; uniform vec4 uOrta; uniform vec2 uBoy;                      // aYap: (yaprak no, kenar -1/0/1, yükseklik 0/1)
float ras(float n){ return fract(sin(n)*43758.5453); }
void main(){ float B = uOrta.z; vec2 k = aYer.xy*B; k += floor((uOrta.xy-k)/B+.5)*B; float n = aYap.x*17.13+aYer.z*91.7; vec2 g = vec2(ras(n), ras(n+3.7)); vec2 p = k+(g-.5)*uOrta.w;
  float d = distance(vec3(p.x, 0., p.y), cameraPosition), sd = sdr(p); float yk = (1.-smoothstep(uBoy.x, uBoy.y, d))*step(sd, -.12); float a = ras(n+8.1)*6.283; float H = mix(.11, .25, ras(n+5.3))*yk, W = mix(.015, .046, smoothstep(5., 24., d))*yk;
  vec2 e = vec2(ras(n+1.3), ras(n+2.9))-.5; e = e*.22+vec2(.05, .03)*sin(uZaman*1.7+p.x*.35+p.y*.22+e.x*2.);
  for (int i = 0; i < 2; i++){ vec2 q = p-uNes[i].xy; float r = length(q); float b = (1.-smoothstep(.5, 1.7, r))*step(uNes[i].w, .5); e += q/max(r, .1)*b*.28; H *= 1.-.6*b; }
  vec3 P = vec3(p.x, 0., p.y); P.xz += vec2(cos(a), sin(a))*W*aYap.y; if (aYap.z > .5){ P.y = H; P.xz += e; }
  vec3 c = cimRenk(p, .05)*mix(.75, 1.28, ras(n+6.6)); c = mix(c, vec3(.90, .89, .80), kirec(p, .02)); c *= mix(.42, 1.36, aYap.z); vec3 E = zeminE(p); float ta = temas(vec3(p.x, 0., p.y)); vG = c*min(E, GOLGEE)*ta; vY = vec3(p.x, .05, p.y); E *= ta;
  vec3 N = normalize(vec3(e.x*3.+cos(a)*.5, 1., e.y*3.+sin(a)*.5)), V = normalize(cameraPosition-P), Hh = normalize(V+uGunes); float gun = smoothstep(.55, 1.05, E.r); E *= 1.+gun*.45*(dot(N, uGunes)-.62);
  vC = c*E+aYap.z*gun*pow(max(dot(N, Hh), 0.), 22.)*vec3(.30, .30, .16); gl_Position = projectionMatrix*viewMatrix*vec4(P, 1.); }`;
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
  vN = mat3(modelMatrix)*(normal/vec3(dot(modelMatrix[0], modelMatrix[0]), dot(modelMatrix[1], modelMatrix[1]), dot(modelMatrix[2], modelMatrix[2]))); vec4 w = modelMatrix*vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;
export const CANLI_F = ORTAK+/* glsl */`
varying vec3 vN, vP; varying vec2 vU; varying vec4 vR, vM; uniform vec3 uTakim; uniform mat3 uBoya; uniform float uIsi;
#ifdef TOP
uniform sampler2D uDoku, uNor;
#endif
void main(){ vec3 V = normalize(cameraPosition-vP), N = normalize(vN); if (!gl_FrontFacing) N = -N;
#ifdef TOP
  vec4 h; N = dokuN(uNor, vU, N, vP, .9, h); vec3 al = texture2D(uDoku, vU).rgb; float ro = h.z, me = h.w, ao = 1., em = 0., yum = 0.;
#else
  vec3 al = vR.rgb*vR.rgb; float ao = vR.a, ro = vM.x, me = vM.y, em = vM.z*2.6, yum = 0.; if (vM.w > .8) al = uTakim; else if (vM.w > .3){ al = clamp(uBoya*al, 0., 1.); yum = 1.; em = 0.; }
#endif
  vec2 z = vP.xz-uGunes.xz/uGunes.y*max(vP.y, 0.); float vis = smoothstep(.55, 1.05, dot(zeminE(clamp(z, vec2(-54., -36.), vec2(54., 36.))), vec3(.3, .59, .11)));
  float nl = dot(N, uGunes), sh = golge(vP+N*.05, .0016)*vis; float d = clamp((nl+.22*yum)/(1.+.22*yum), 0., 1.);
  vec3 gok = mix(vec3(.50, .58, .70), vec3(.56, .50, .42), yum), yer = mix(vec3(.20, .30, .10), vec3(.46, .30, .10), yum)*(.45+.55*vis); vec3 A = mix(yer, gok, N.y*.5+.5)*mix(1., ao*ao, .9);
  A *= mix(.55, 1., smoothstep(-.1, .7, vP.y+N.y*.4)); vec3 E = A+GE*d*sh*mix(1., ao, .35);
  vec3 F0 = mix(vec3(.04), al, me)*mix(vec3(1.), vec3(.8, .45, .2), yum); float nv = clamp(dot(N, V), 0., 1.); vec3 c = al*(1.-me)*E*mix(vec3(1.), vec3(.70, .80, .80), yum)+al*yum*(.04+.12*pow(1.-abs(nl), 3.)*vis*vec3(1., .5, .2));
#ifdef KANAT
  c += mix(al, vec3(1.), .16)*GE*vis*(.20+.34*clamp(-nl+.25, 0., 1.));                                   // ince tüy ışığı geçirir
#endif
  c += parla(N, V, ro, F0, sh, ao)*mix(vec3(1.), vec3(.75, .42, .18), yum)+pow(1.-nv, 3.5)*(.10+.26*yum)*mix(mix(vec3(.75, .88, 1.), vec3(1., .66, .30), yum), vec3(1., .74, .36), vis*max(nl, 0.))*(.35+.65*max(N.y, 0.))*ao;
#ifdef TOP
  c += pow(1.-nv, 2.)*vec3(1., .42, .10)*uIsi*2.2;
#endif
  gl_FragColor = son(c+al*em, 1.); }`;
export const DERIN_V = `void main(){ gl_Position = projectionMatrix*viewMatrix*modelMatrix*vec4(position, 1.); }`;
export const DERIN_F = `void main(){ gl_FragColor = vec4(1.); }`;
// ---------- su
export const SU_V = /* glsl */`varying vec2 vU; varying vec3 vP, vN; void main(){ vU = uv; vN = normal; vec4 w = modelMatrix*vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;
export const SU_F = ORTAK+/* glsl */`
varying vec2 vU; varying vec3 vP, vN; uniform sampler2D uNor, uDoku;
void main(){ vec3 V = cameraPosition-vP; float dist = length(V); V /= dist;
#ifdef SELALE
  float t = uZaman; vec2 u = vec2(vU.x/1.5, vU.y/.6); float eg = sin(u.y*7.-t*2.)*.012; float a = texture2D(uNor, vec2(u.x*2.6+eg, u.y*.42-t*.30)).x, b = texture2D(uNor, vec2(u.x*5.3+.3-eg, u.y*.75-t*.47)).y; float k = smoothstep(.36, .64, a*.5+b*.5), x = abs(u.x*2.-1.);
  float al = smoothstep(1., .80, x+(a-.5)*.45)*(1.-smoothstep(.50, 1., u.y+(b-.5)*.4)); vec3 c = mix(vec3(.24, .54, .68), vec3(.80, .93, .98), k); c = mix(c, vec3(1.05), smoothstep(.09, .0, u.y)*.6);
  gl_FragColor = son(pus(c, dist), al*mix(.50, .88, k));
#else
  vec2 a = (texture2D(uNor, vP.xz*.23+vec2(uZaman*.05, uZaman*.03)).xy+texture2D(uNor, vP.zx*.37-vec2(uZaman*.04, -uZaman*.055)).xy-1.); a *= clamp(26./dist, .12, 1.); vec3 N = normalize(vec3(a.x*.38, 1., a.y*.38)); float nv = clamp(dot(N, V), 0., 1.), f = .03+.97*pow(1.-nv, 5.);
  vec2 dip = vP.xz-V.xz/max(V.y, .25)*.7+a*.35; vec3 cn = texture2D(uDoku, dip*.42).rgb; float gun = smoothstep(.45, .9, zeminE(vP.xz*vec2(1.012, 1.02)).r); vec3 E = GOLGEE+GE*.6*gun; float kk = pow(clamp(1.-abs(a.x+a.y)*1.6, 0., 1.), 5.);
  vec3 c = mix(vec3(.02, .58, .58), cn*vec3(.16, .95, .92), .34)*(E*.95+.12)+kk*gun*vec3(.10, .22, .20)*clamp(20./dist, 0., 1.); vec3 R = reflect(-V, N); vec3 H = normalize(V+uGunes); c = mix(c, min(cevre(R, 1.), 1.2), min(f, .17))+GE*gun*pow(max(dot(N, H), 0.), 420.)*9.; gl_FragColor = son(c, 1.);
#endif
}`;
// ---------- gökyüzü (tam ekran üçgen, en son çizilir)
export const GOK_V = /* glsl */`varying vec3 vD; uniform mat4 uTersIz; void main(){ gl_Position = vec4(position.xy, 1., 1.); vec4 q = uTersIz*vec4(position.xy, 1., 1.); vD = q.xyz/q.w-cameraPosition; }`;
export const GOK_F = ORTAK+/* glsl */`
varying vec3 vD; uniform sampler2D uGok, uNor; void main(){ vec3 d = normalize(vD); float el = asin(d.y)*57.29578, a = atan(d.z, d.x)*.1591549+.5; vec2 u = vec2(a, clamp((el+50.)/112., .002, .998)); vec3 c = textureGrad(uGok, u, vec2(0.), vec2(0.)).rgb; c = c*c*4.;
  if (el < -.6){ vec2 p = d.xz/-d.y; float k = texture2D(uNor, p*.35+uZaman*.012).x*texture2D(uNor, p.yx*.23-uZaman*.009).y; vec3 H = normalize(uGunes-d); c += smoothstep(.36, .60, k)*vec3(.20, .24, .24)*smoothstep(-.6, -5., el)*smoothstep(-48., -12., el)*step(c.r, .5); }
  gl_FragColor = son(c, 1.); }`;
// ---------- taç yaprakları / kutlama
export const PUL_V = '#define KOSE\n'+ORTAK+/* glsl */`
attribute vec4 aP, aT; attribute vec3 aC; varying vec3 vC; uniform float uAn;                                             // aP: başlangıç+tohum, aT: hız+doğuş anı (<0: hep savrulan)
void main(){ float s = aP.w; vec3 p; float b = .075, t; if (aT.w < 0.){ t = uZaman*.6+s*40.; p = aP.xyz+vec3(t*1.7, -t*.55, sin(t*.9+s*9.)*1.2); vec3 B = vec3(44., 14., 40.); vec3 o = cameraPosition+vec3(0., -1., 0.); p = o+mod(p-o+B*.5, B)-B*.5; b *= smoothstep(5., 9., distance(p, cameraPosition)); }
  else { t = uAn-aT.w; p = aP.xyz+aT.xyz*(1.-exp(-t*1.6))/1.6+vec3(sin(t*3.+s*20.)*.4, -1.5*t*t*.5, cos(t*2.6+s*30.)*.4); b = .20*(1.-smoothstep(1.8, 3., t))*step(0., t); }
  float a = t*3.+s*50., c = cos(a), z = sin(a); vec3 q = vec3(position.x*c, position.y*sin(t*2.3+s*7.), position.x*z+position.y*.5)*b; p += q; if (p.y < .02) b = 0.; vC = aC*(.8+.5*abs(c)); gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.); if (b == 0.) gl_Position = vec4(2., 2., 2., 1.); }`;
export const PUL_F = ORTAK+/* glsl */`varying vec3 vC; void main(){ gl_FragColor = son(vC, 1.); }`;
// ---------- son işlem
export const TAM_V = `varying vec2 vU; void main(){ vU = position.xy*.5+.5; gl_Position = vec4(position.xy, 0., 1.); }`;
export const PARLAK_F = /* glsl */`varying vec2 vU; uniform sampler2D uT; uniform vec2 uP; void main(){ vec3 c = vec3(0.); for (int i = 0; i < 4; i++){ vec3 q = min(texture2D(uT, vU+(vec2(i&1, i>>1)-.5)*2.*uP).rgb, 8.); float l = max(q.r, max(q.g, q.b)); c += q*smoothstep(.95, 1.8, l); } gl_FragColor = vec4(c*.25, 1.); }`;
export const BULAN_F = /* glsl */`varying vec2 vU; uniform sampler2D uT; uniform vec2 uP; void main(){ vec3 c = texture2D(uT, vU).rgb*.1964; c += (texture2D(uT, vU+uP*1.411).rgb+texture2D(uT, vU-uP*1.411).rgb)*.2969; c += (texture2D(uT, vU+uP*3.294).rgb+texture2D(uT, vU-uP*3.294).rgb)*.0945; c += (texture2D(uT, vU+uP*5.6).rgb+texture2D(uT, vU-uP*5.6).rgb)*.0104; gl_FragColor = vec4(c, 1.); }`;
export const SON_F = ORTAK+/* glsl */`varying vec2 vU; uniform sampler2D uT, uB; uniform float uPar; void main(){ vec3 c = texture2D(uT, vU).rgb+texture2D(uB, vU).rgb*uPar; vec2 q = vU-.5; c *= 1.-dot(q, q)*.20; c = ton(c); float n = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); gl_FragColor = vec4(c+(n-.5)/255., 1.); }`;
