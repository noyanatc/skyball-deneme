// SkyBall shared simulation: the same physics and bot brain for the server (authoritative online play)
// and for any headless test. No rendering, no DOM. Ported 1:1 from the browser build (v11).
// Events are reported through match.ev(type,data) so a renderer can play effects and sounds.
export const GAME_NAME='SkyBall';
// rules version: two phones play together only when this matches (48 = bigger pitch and goals, kick styles)
export const PROTO=49;
export let HX=33,HZ=19,GW=6.3;
export const CR=7,GD=5,GH=5.8,BR=.95,CRAD=1.45,CEIL=18,POST=0.42;
// 2v2 plays on the bigger field, as on the phone (only one match runs per page, so this is safe there)
export function setArena(big){HX=big?37:33;HZ=big?23:19;GW=big?7.8:6.3}
export const STEP=1/120,MATCH=150;
// powers: drive over Buz / Kale / Mıknatıs pieces at the old turbo spots, the pocket holds 2, pressing uses what the pocket makes:
// one piece = a short version, two of a kind = the long version, two different = a mix (bk Buz duvar, bm Buzlu çekim, km Kale mıknatısı)
export const PW_TYPES=['kale','buz','mik','kale2','buz2','mik2','bk','bm','km'];
export const PIECES=['kale','buz','mik'];
// seconds each power lasts (Buz: seconds frozen); a single hasty piece gives 60% of its own type
// feathers (tüy): a character's daily-task upgrades. Levels 0..5 each for shot power, Buz, Kale, Mıknatıs times and turbo refill.
// Online every player brings the same total (FE_TOTAL points spread like their own feathers), so feathers add variety, not an edge.
export const FE_KEYS=['sut','buz','kale','mik','turbo'],FE_RATE={sut:.025,buz:.08,kale:.08,mik:.08,turbo:.06},FE_TOTAL=10;
export function feClean(f){if(!Array.isArray(f)||f.length!==5)return null;const v=f.map(x=>Math.max(0,Math.min(5,x|0)));let t=v.reduce((a,b)=>a+b,0);while(t>FE_TOTAL){const i=v.indexOf(Math.max(...v));v[i]--;t--}return v}
export const feK=(c,k)=>1+((c&&c.fe)?c.fe[FE_KEYS.indexOf(k)]||0:0)*FE_RATE[k];
export const PW_DUR={kale:8,kale2:12,buz:2.2,buz2:2.6,mik:4,mik2:6.5,bk:7,bm:3,km:6};
// turbo now fills by itself and when you touch the ball (the spots carry power pieces instead)
// tuned on bot matches (22 Ara): bots boost 24% of the time as before (old pads 23%), ~8 powers a match, ~24% of goals come within 7 s of one
export const TURBO={regen:8,hit:10};
// seconds before a taken piece comes back (sooner on the trailing side's own half)
export const PIECE={t:60,tl:40};
export function pwCombo(pk){if(!pk||!pk.length)return null;if(pk.length===1)return pk[0];const a=pk[0],b=pk[1];if(a===b)return a+'2';const s=a+b;return s.includes('buz')&&s.includes('kale')?'bk':s.includes('buz')?'bm':'km'}
export const FEEL={ms:23,boost:33,acc:7.5,accB:5,rel:7.5,turnDec:3.5,rev:11,grip:10,air:2.6,trMin:10.5,trAdd:5.5};
export const ORB=[[-18.7,-12.1],[-18.7,12.1],[18.7,-12.1],[18.7,12.1],[0,-14.5],[0,14.5]];
export const DIFF=[{spd:.78,react:.22,noise:5,boost:.25,kick:.5,read:.5,err:.38},{spd:.93,react:.12,noise:2.6,boost:.6,kick:.85,read:.8,err:.15},{spd:1.06,react:.05,noise:1,boost:1,kick:1,read:1,err:.05}];
export const PERS=[
  {id:'hucum',name:'Hücumcu',def:-5,boost:1.35,lob:.15,jump:1,shadow:.1,carry:0,plans:['direkt','direkt','kanat']},
  {id:'duvar',name:'Duvar',def:7,boost:.85,lob:.2,jump:.9,shadow:.75,carry:0,plans:['direkt','kanat']},
  {id:'cambaz',name:'Cambaz',def:0,boost:1,lob:.6,jump:1.7,shadow:.3,carry:0,plans:['lob','lob','kanat','direkt']},
  {id:'sinsi',name:'Sinsi',def:2,boost:1,lob:.25,jump:1,shadow:.45,carry:1,plans:['surme','kanat','direkt']}];
const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t;
const wrapA=a=>{while(a>Math.PI)a-=6.283185307;while(a<-Math.PI)a+=6.283185307;return a};
const damp=(k,dt)=>1-Math.exp(-k*dt);
class V{constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z}set(x,y,z){this.x=x;this.y=y;this.z=z;return this}copy(o){this.x=o.x;this.y=o.y;this.z=o.z;return this}
  len(){return Math.hypot(this.x,this.y,this.z)}scale(k){this.x*=k;this.y*=k;this.z*=k;return this}}

// ---------- gök dengesi + rüzgâr bacaları (the signature mechanics; the browser build carries the same code)
// The island is a seesaw: it leans gently toward where the players and the ball are, and a ball on the grass rolls downhill.
// Two wind chimneys on the halfway line take turns: they glow for a moment, then blow for 3 s, sucking the ball in and lifting it,
// and a player who jumps inside one gets a sky jump.
export const SKY={tMax:.075,tRate:.9,vents:[],vR:3.2,vPull:5.5,cyc:9,on:3,warn:1.2,lift:56,jump:22};
// kick styles, the same rules as the game: 1 falso bends (c<0 left, c>0 right of the kick), 2 aşırtma chips high, 3 yerden sert drives low and hard
export function ksApply(b,ks,kx,kz,pow){if(!ks)return;
  if(ks.t===2){b.v.x=kx*pow*.62;b.v.z=kz*pow*.62;b.v.y=15+b.heat*1.5}
  else if(ks.t===3){b.v.x=kx*pow*1.12;b.v.z=kz*pow*1.12;b.v.y=1.5}
  else if(ks.t===1){const c=Math.max(-1,Math.min(1,+ks.c||0)),a=-.12*c,ca=Math.cos(a),sa=Math.sin(a);const dx=kx*ca-kz*sa,dz=kz*ca+kx*sa;b.v.x=dx*pow;b.v.z=dz*pow;b.spin=11*c}
  b.ksT=ks.t}
export function spinStep(b,dt){if(!b.spin)return;const hs=Math.hypot(b.v.x,b.v.z);if(hs<5){b.spin=0;return}const ax=-b.v.z/hs*b.spin,az=b.v.x/hs*b.spin;b.v.x+=ax*dt;b.v.z+=az*dt;b.spin*=Math.exp(-.7*dt);if(Math.abs(b.spin)<.2)b.spin=0}
export function skyNew(){return {tx:0,tz:0,vt:0}}
// 0 idle, 1 about to blow, 2 blowing
export function skyVent(S,i){const t=(S.vt+(i?SKY.cyc/2:0))%SKY.cyc;return t<SKY.on?2:t>SKY.cyc-SKY.warn?1:0}
export function skyStep(S,cars,b,dt,hx,hz){S.vt+=dt;let sx=0,sz=0,w=0;for(const c of cars){sx+=c.p.x;sz+=c.p.z;w+=1}if(!b.hidden){sx+=b.p.x*.6;sz+=b.p.z*.6;w+=.6}
  const tx=w?Math.max(-1,Math.min(1,sx/w/(hx*.55)))*SKY.tMax:0,tz=w?Math.max(-1,Math.min(1,sz/w/(hz*.6)))*SKY.tMax*.6:0;const k=1-Math.exp(-dt*SKY.tRate);S.tx+=(tx-S.tx)*k;S.tz+=(tz-S.tz)*k}
export function skyBall(S,b,dt,br){if(b.hidden)return 0;let lifted=0;
  if(b.p.y<=br+.05){b.v.x+=30*Math.sin(S.tx)*dt;b.v.z+=30*Math.sin(S.tz)*dt}
  for(let i=0;i<SKY.vents.length;i++){if(skyVent(S,i)!==2)continue;const [vx,vz]=SKY.vents[i];const dx=vx-b.p.x,dz=vz-b.p.z,d=Math.hypot(dx,dz);
    if(d<SKY.vPull&&b.p.y<11){const f=(1-d/SKY.vPull);b.v.x+=dx/(d||1)*9*f*dt;b.v.z+=dz/(d||1)*9*f*dt;
      if(d<SKY.vR){b.v.y+=SKY.lift*dt;const k=Math.exp(-1.6*dt);b.v.x*=k;b.v.z*=k;lifted=1}}}
  return lifted}
export function skyJump(S,c){for(let i=0;i<SKY.vents.length;i++){if(skyVent(S,i)!==2)continue;const [vx,vz]=SKY.vents[i];if(Math.hypot(vx-c.p.x,vz-c.p.z)<SKY.vR)return true}return false}
// BUGÜNÜN GÖĞÜ: each day the sky changes one thing about the ball (same list and numbers as the game page)
export const DAYS=[{id:'acik'},{id:'tuy',g:.7,air:.12},{id:'yan',wind:5},{id:'lastik',bnc:.84,wr:.93},{id:'agir',g:1.35,gd:.25},{id:'ates',heat:1.8},{id:'kure',orb:2}];
export const windAt=(D,t)=>D&&D.wind?D.wind*Math.sin(t*.21):0;
export class Match{
  // opts: {rnd:()=>number, ev:(type,data)=>void, diff:1}
  constructor(opts={}){
    this.rnd=opts.rnd||Math.random;this.ev=opts.ev||(()=>{});this.diff=opts.diff??1;this.day=opts.day||{};
    this.ball={p:new V(0,BR,0),v:new V(),heat:0,comet:false,cometT:0,hidden:false,last:-1,lc:null,kind:null,kx:null};
    this.sky=skyNew();this.cars=[];this.orbs=ORB.map(([x,z],i)=>({x,z,t:i%2?12:0,k:PIECES[i%3]}));this.t=0;this.score=[0,0];this.lp={x:0,z:0,t:0,ok:false};this.pb={p:new V(),v:new V()};
    this.nrm={x:0,z:0};
    // gök küresi power-ups (server authoritative): one orb at a time, Dev Kale widens the rival goal, Buz freezes, Mıknatıs pulls the ball
    this.pw={orb:null,next:15,gwK:[1,1],gwT:[0,0],mag:null,magT:0,wall:[0,0],home:null,homeT:0};this.goalT=[0,0];
  }
  gwX(x){return GW*this.pw.gwK[x>0?1:0]}
  R(a,b){return a+this.rnd()*(b-a)}
  addCar(team,{human=true,name='',char='pirpir',bot=null}={}){const x=team===0?-16:16;
    const c={id:this.cars.length,team,human,name,char,p:new V(x,0,0),v:new V(),a:team===0?0:Math.PI,y:0,vy:0,boost:34,kcd:0,hcd:0,pw:null,pk:[],ice:0,frz:0,frzT:2.2,pwGot:0,inp:{x:0,z:0,boost:false,kick:false,jump:false,pw:false},ai:{t:0},spd:1,boosting:false,jumps:0,tc:0,bot:!!bot};
    if(bot)this.makeBot(c,bot);this.cars.push(c);return c}
  makeBot(c,{diff=1,pers=null}={}){c.bot=true;c.human=false;c.botDiff=diff;const used=new Set(this.cars.filter(o=>o.bot&&o.ai.P).map(o=>o.ai.P.id));const free=PERS.filter(p=>!used.has(p.id));const L=free.length?free:PERS;
    c.ai={t:0,P:pers||L[(this.rnd()*L.length)|0],plan:'direkt',planT:0,errT:0,ek:null,ex:0,ez:0}}
  kickoff(){const n=this.cars.length/2;const P=(n<=1?[[-16,0],[16,0]]:[[-15,-4],[-24,7],[15,4],[24,-7]]).map(([x,z])=>[x*1.1,z*1.1]);
    this.cars.forEach((c,i)=>{const q=P[i]||[0,0];c.p.set(q[0],0,q[1]);c.v.set(0,0,0);c.a=c.team===0?0:Math.PI;c.y=0;c.vy=0;c.boost=Math.max(c.boost,34);c.kcd=0;c.inp.x=c.inp.z=0;c.inp.boost=c.inp.kick=c.inp.jump=false;c.jumps=0});
    const b=this.ball;b.p.set(0,BR,0);b.v.set(0,0,0);b.heat=0;b.comet=false;b.cometT=0;b.hidden=false;b.last=-1;b.lc=null;b.kind=null;b.kx=null;
    const W=this.pw;W.gwT[0]=W.gwT[1]=0;W.mag=null;W.magT=0;W.wall[0]=W.wall[1]=0;W.home=null;W.homeT=0;for(const c of this.cars){c.ice=0;c.frz=0;c.inp.pw=false}}
  // ---------- physics
  sdRR(x,z){const ax=Math.abs(x),az=Math.abs(z),qx=ax-(HX-CR),qz=az-(HZ-CR);let d;const n=this.nrm;
    if(qx>0&&qz>0){const l=Math.hypot(qx,qz);d=l-CR;n.x=qx/l;n.z=qz/l}else if(qx>qz){d=qx-CR;n.x=1;n.z=0}else{d=qz-CR;n.x=0;n.z=1}
    n.x*=x<0?-1:1;n.z*=z<0?-1:1;return d}
  arena(o,r,isBall,rest){const p=o.p,v=o.v;let hit=0;const n=this.nrm;
    const gw=this.gwX(p.x),inBox=Math.abs(p.x)>HX&&Math.abs(p.z)<gw;
    if(inBox){const sx=Math.sign(p.x),sz=Math.sign(p.z);
      if(Math.abs(p.x)>HX+GD-r){p.x=sx*(HX+GD-r);if(v.x*sx>0){hit=Math.abs(v.x);v.x*=-rest}}
      if(Math.abs(p.z)>gw-r){p.z=sz*(gw-r);if(v.z*sz>0){hit=Math.max(hit,Math.abs(v.z));v.z*=-rest}}
      if(isBall&&p.y>GH-r){p.y=GH-r;if(v.y>0)v.y*=-rest}
    }else{const d=this.sdRR(p.x,p.z);
      if(d>-r){const mouth=n.z===0&&Math.abs(p.z)<gw&&(!isBall||p.y<GH-r*.3);
        if(!mouth){p.x-=n.x*(d+r);p.z-=n.z*(d+r);const vn=v.x*n.x+v.z*n.z;if(vn>0){hit=vn;v.x-=(1+rest)*vn*n.x;v.z-=(1+rest)*vn*n.z}}}}
    for(const sx of[-1,1])for(const sz of[-1,1]){const dx=p.x-sx*HX,dz=p.z-sz*this.gwX(sx);const dd=Math.hypot(dx,dz);const mr=r+POST;
      if(dd<mr&&(!isBall||p.y<GH+r)){const nx=dx/dd,nz=dz/dd;p.x+=nx*(mr-dd);p.z+=nz*(mr-dd);const vn=v.x*nx+v.z*nz;if(vn<0){hit=Math.max(hit,-vn);v.x-=(1+rest)*vn*nx;v.z-=(1+rest)*vn*nz}}}
    if(isBall){for(const sx of[-1,1]){if(Math.abs(p.z)<this.gwX(sx)){const dx=p.x-sx*HX,dy=p.y-GH;const dd=Math.hypot(dx,dy),mr=r+POST;if(dd<mr){const nx=dx/dd,ny=dy/dd;p.x+=nx*(mr-dd);p.y+=ny*(mr-dd);const vn=v.x*nx+v.y*ny;if(vn<0){hit=Math.max(hit,-vn);v.x-=(1+rest)*vn*nx;v.y-=(1+rest)*vn*ny}}}}}
    return hit}
  heatAdd(h){const b=this.ball;if(b.comet)return;b.heat=Math.min(1,b.heat+h*(this.day.heat||1));if(b.heat>=1){b.comet=true;b.cometT=10;this.ev('comet',{})}}
  tryKick(c){const b=this.ball;if(c.kcd>0)return false;c.kcd=.6;c.vy=Math.max(c.vy,c.y<.05?8.5:3);
    const fx=Math.cos(c.a),fz=Math.sin(c.a);let dx=b.p.x-c.p.x,dz=b.p.z-c.p.z,d=Math.hypot(dx,dz)||.001;let hit=false;
    const KR=CRAD+BR+(c.human?3:2.5),KY=c.human?4.5:3.9;
    // a remote player saw the ball a little in the past: if they were in range of what they saw, the kick counts (direction from that view)
    if(!(d<KR&&Math.abs(b.p.y-(c.y+.9))<KY)&&c.lag>0&&this.bh){const tt=this.t-Math.min(.3,c.lag);let q=null;for(const h of this.bh)if(!q||Math.abs(h[0]-tt)<Math.abs(q[0]-tt))q=h;
      if(q){const qx=q[1]-c.p.x,qz=q[3]-c.p.z,qd=Math.hypot(qx,qz)||.001;if(qd<KR&&Math.abs(q[2]-(c.y+.9))<KY&&Math.hypot(q[1]-b.p.x,q[3]-b.p.z)<9){dx=qx;dz=qz;d=qd;c.lagHit=true}}}
    c.lag=0;
    if(d<KR&&(c.lagHit||Math.abs(b.p.y-(c.y+.9))<KY)&&!b.hidden){c.lagHit=false;
      let kx=dx/d*.55+fx*.45,kz=dz/d*.55+fz*.45;let kl=Math.hypot(kx,kz)||1;kx/=kl;kz/=kl;
      if(c.human){const gx=(c.team===0?HX:-HX)-b.p.x,gz=clamp(b.p.z*.25,-this.pw.gwK[c.team?0:1]*GW+1.4,this.pw.gwK[c.team?0:1]*GW-1.4)-b.p.z,gl=Math.hypot(gx,gz)||1;const dot=(kx*gx+kz*gz)/gl;if(dot>.45){const w=.3+.4*(dot-.45);kx=kx*(1-w)+gx/gl*w;kz=kz*(1-w)+gz/gl*w;kl=Math.hypot(kx,kz)||1;kx/=kl;kz/=kl}}
      const sp=Math.hypot(c.v.x,c.v.z);const pow=(27+sp*.45)*(b.comet?1.18:1)*feK(c,'sut');
      const lift=c.human?0:clamp(c.ai.lift||0,0,10);b.v.set(kx*pow*(1-lift*.025),6.5+b.heat*2+lift,kz*pow*(1-lift*.025));b.spin=0;b.ksT=0;ksApply(b,c.inp.ks,kx,kz,pow);
      b.last=c.team;b.lc=c;b.kind=c.y>.35?'hava':'sut';b.kx=c.p.x;this.heatAdd(.15);hit=true;c.tc++;c.boost=Math.min(100,c.boost+TURBO.hit);if(this.pw.mag===c)this.pw.mag=null;
      this.ev('kick',{c:c.id,x:b.p.x,y:b.p.y,z:b.p.z,air:c.y>.35})}
    else{c.lagHit=false;this.ev('whiff',{c:c.id})}
    c.inp.ks=null;for(const o of this.cars){if(o===c)continue;const ox=o.p.x-c.p.x,oz=o.p.z-c.p.z,od=Math.hypot(ox,oz);if(od<5.5&&od>.01){o.v.x+=ox/od*16;o.v.z+=oz/od*16;o.vy=6}}
    return hit}
  header(c){const b=this.ball;const gx=(c.team===0?HX+2:-HX-2)-b.p.x,gz=clamp(b.p.z*.2,-this.pw.gwK[c.team?0:1]*GW+1.4,this.pw.gwK[c.team?0:1]*GW-1.4)-b.p.z,gl=Math.hypot(gx,gz)||1;
    const hs=Math.hypot(b.v.x,b.v.z),sp=Math.max(24,hs*1.05);let hx=b.v.x/(hs||1),hz=b.v.z/(hs||1);
    const dot=hs>1?(hx*gx+hz*gz)/gl:0;const w=dot>-.2?.7:.62;hx=hx*(1-w)+gx/gl*w;hz=hz*(1-w)+gz/gl*w;const l=Math.hypot(hx,hz)||1;
    b.v.x=hx/l*sp;b.v.z=hz/l*sp;b.v.y=Math.max(b.v.y,4);b.spin=0;b.last=c.team;b.lc=c;this.heatAdd(.12);b.kind='kafa';
    this.ev('header',{c:c.id,x:b.p.x,y:b.p.y,z:b.p.z})}
  carStep(c,dt){if(c.frz>0){this.frozen(c,dt);return}
    const inp=c.inp,F=FEEL,b=this.ball;
    const sp=Math.hypot(c.v.x,c.v.z);const mag=Math.min(1,Math.hypot(inp.x,inp.z));let tgt=0,ca=1;
    if(mag>.12){const ta=Math.atan2(inp.z,inp.x);const da=wrapA(ta-c.a);const tr=(F.trMin+F.trAdd*(1-Math.min(1,sp/F.ms)))*(c.boosting?.78:1);c.a=wrapA(c.a+clamp(da,-tr*dt,tr*dt));
      ca=Math.cos(wrapA(ta-c.a));tgt=F.ms*c.spd*mag*(.35+.65*Math.max(0,ca))}
    c.bLk=c.boost<=0?1:c.boost>=35?0:c.bLk;c.boosting=inp.boost&&c.boost>0&&!c.bLk&&mag>.05; // an empty meter must refill a little before turbo comes back, so it never sputters
    if(c.boosting){tgt=Math.max(tgt,F.boost*c.spd*(.5+.5*Math.max(0,ca)));c.boost=Math.max(0,c.boost-36*dt)}else c.boost=Math.min(100,c.boost+TURBO.regen*feK(c,'turbo')*dt);
    const nfx=Math.cos(c.a),nfz=Math.sin(c.a);let vf=c.v.x*nfx+c.v.z*nfz,vl=-c.v.x*nfz+c.v.z*nfx;
    if(c.y>.05){vf+=(tgt-vf)*damp(F.air,dt)*(tgt>vf?1:.35)}
    else if(vf<tgt)vf+=(tgt-vf)*damp(c.boosting&&vf>F.ms*c.spd?F.accB:F.acc,dt);
    else vf+=(tgt-vf)*damp(mag<=.12?F.rel:ca<0?F.rev:F.turnDec,dt);
    vl*=Math.exp(-(c.y>.05?1.5:F.grip)*dt);if(vf<-12)vf=-12;
    c.v.x=nfx*vf-nfz*vl;c.v.z=nfz*vf+nfx*vl;c.p.x+=c.v.x*dt;c.p.z+=c.v.z*dt;
    if(inp.jump){inp.jump=false;
      if(c.jumps===0&&c.y<.6){const sj=skyJump(this.sky,c);c.vy=sj?SKY.jump:15;c.jumps=1;this.ev('jump',{c:c.id,air:false,sky:sj?1:0});
        if(c.human&&!b.hidden&&b.p.y>2.6){const dx=b.p.x-c.p.x,dz=b.p.z-c.p.z,d=Math.hypot(dx,dz)||.001;if(d<9){const k=Math.min(6,d*.9);c.v.x+=dx/d*k;c.v.z+=dz/d*k}}}
      else if(c.jumps<2){c.vy=Math.max(c.vy,0)*.3+12.5;c.jumps=2;this.ev('jump',{c:c.id,air:true})}}
    c.vy-=38*dt;c.y+=c.vy*dt;if(c.y<0){c.y=0;c.vy=0;if(c.jumps)c.jumps=0}
    if(c.human&&c.y>.25&&!b.hidden){const dx=b.p.x-c.p.x,dz=b.p.z-c.p.z,d=Math.hypot(dx,dz)||.001,dy=b.p.y-(c.y+.9);
      if(d<7.5&&dy>-2.5&&dy<5.5){const k=clamp(1-d/7.5,0,1),ta=Math.atan2(dz,dx);c.a=wrapA(c.a+clamp(wrapA(ta-c.a),-5*dt*k,5*dt*k));
        const ts=Math.max(8,Math.min(18,d*3)),tx=dx/d*ts,tz=dz/d*ts,f=1-Math.exp(-3.2*k*dt);c.v.x+=(tx-c.v.x)*f;c.v.z+=(tz-c.v.z)*f}}
    if(c.kcd>0)c.kcd-=dt;if(c.hcd>0)c.hcd-=dt;
    if(inp.kick){inp.kick=false;this.tryKick(c)}
    this.arena(c,CRAD,false,.3);
    if(c.frz<=0&&c.ice<=0&&c.y<2.5&&c.pk.length<2)for(const o of this.orbs){if(o.t>0)continue;if(Math.hypot(o.x-c.p.x,o.z-c.p.z)<2.3){const k=o.k;c.pk.push(k);c.pw=pwCombo(c.pk);c.pwGot=this.t;c.ai.pwAt=0;o.t=this.pieceT(o);o.k=this.pieceKind();this.ev('orb',{c:c.id,x:o.x,z:o.z,k,n:c.pk.length,i:this.orbs.indexOf(o)});break}}}
  ballStep(dt){const b=this.ball;if(b.hidden)return;if(skyBall(this.sky,b,dt,BR)&&!this.sky.up){this.sky.up=1;this.ev('vent',{x:b.p.x,z:b.p.z})}else if(b.p.y<4)this.sky.up=0;const D=this.day;b.v.y-=30*(D.g||1)*dt;spinStep(b,dt);b.p.x+=b.v.x*dt;b.p.y+=b.v.y*dt;b.p.z+=b.v.z*dt;
    const onG=b.p.y<=BR+.02;const k=Math.exp(-(onG?D.gd??.42:D.air??.06)*dt);b.v.x*=k;b.v.z*=k;if(D.wind)b.v.z+=windAt(D,this.t)*dt*(onG?.35:1);
    if(b.p.y<BR){b.p.y=BR;if(b.v.y<-3)b.v.y*=-(D.bnc||.6);else b.v.y=0}
    if(b.p.y>CEIL-BR){b.p.y=CEIL-BR;if(b.v.y>0)b.v.y*=-.5}
    const s=b.v.len();if(s>62)b.v.scale(62/s);
    const hit=this.arena(b,BR,true,D.wr||.78);if(hit>7)this.ev('wall',{x:b.p.x,y:b.p.y,z:b.p.z,h:hit})}
  collide(){const b=this.ball;
    if(!b.hidden)for(const c of this.cars){const cy=c.y+.9;const dx=b.p.x-c.p.x,dy=b.p.y-cy,dz=b.p.z-c.p.z;const d=Math.sqrt(dx*dx+dy*dy+dz*dz);const mr=CRAD+BR-.15;
      if(d<mr&&d>.001){const nx=dx/d,ny=dy/d,nz=dz/d;b.p.x+=nx*(mr-d);b.p.y+=ny*(mr-d);b.p.z+=nz*(mr-d);
        const rv=(b.v.x-c.v.x)*nx+(b.v.y-c.vy)*ny+(b.v.z-c.v.z)*nz;
        if(rv<0){const j=-(1+.55)*rv/(1+1/4);b.v.x+=nx*j;b.v.y+=ny*j;b.v.z+=nz*j;c.v.x-=nx*j/4*.6;c.v.z-=nz*j/4*.6;
          const cs=c.v.x*nx+c.v.z*nz;const bn=b.v.x*nx+b.v.z*nz;if(cs>0&&bn<cs*1.3){const add=cs*1.3-bn;b.v.x+=nx*add;b.v.z+=nz*add}
          if(b.p.y<BR+.4&&-rv>10)b.v.y+=-rv*.18;
          b.last=c.team;b.lc=c;b.kind='dokun';b.kx=c.p.x;this.heatAdd(Math.min(.09,-rv*.004));c.tc++;if(-rv>3)c.boost=Math.min(100,c.boost+TURBO.hit*.5);
          if(-rv>4)this.ev('hit',{c:c.id,x:b.p.x,y:b.p.y,z:b.p.z,s:-rv});
          if(c.human&&c.y>.35&&!(c.hcd>0)){c.hcd=.5;this.header(c)}}}}
    const cs=this.cars;for(let i=0;i<cs.length;i++)for(let j=i+1;j<cs.length;j++){const a=cs[i],e=cs[j];const dx=e.p.x-a.p.x,dz=e.p.z-a.p.z;const d=Math.hypot(dx,dz),mr=CRAD*2-.2;
      if(d<mr&&d>.001){const nx=dx/d,nz=dz/d;const pen=(mr-d)/2;a.p.x-=nx*pen;a.p.z-=nz*pen;e.p.x+=nx*pen;e.p.z+=nz*pen;
        const rv=(e.v.x-a.v.x)*nx+(e.v.z-a.v.z)*nz;if(rv<0){const jj=-(1+.7)*rv/2;a.v.x-=nx*jj;a.v.z-=nz*jj;e.v.x+=nx*jj;e.v.z+=nz*jj;if(-rv>14){a.vy=e.vy=7;this.ev('bump',{x:(a.p.x+e.p.x)/2,z:(a.p.z+e.p.z)/2})}}}}}
  // one fixed step; returns goal team (0/1) or -1
  step(dt=STEP,{bots=true,lockKick=false}={}){const b=this.ball;
    if(bots)for(const c of this.cars)if(c.bot)this.aiThink(c,dt,lockKick);
    for(const c of this.cars)if(c.inp.pw){c.inp.pw=false;this.usePw(c)}
    skyStep(this.sky,this.cars,b,dt,HX,HZ);
    for(const c of this.cars)if(c.bot&&!b.hidden&&b.p.y>4&&c.y<.1&&Math.hypot(b.p.x-c.p.x,b.p.z-c.p.z)<5&&skyJump(this.sky,c))c.inp.jump=true;
    for(const c of this.cars)this.carStep(c,dt);this.ballStep(dt);this.collide();this.pwStep(dt);
    for(const o of this.orbs)if(o.t>0)o.t-=dt;
    if(!b.comet)b.heat=Math.max(0,b.heat-.035*dt);else{b.cometT-=dt;if(b.cometT<=0){b.comet=false;b.heat=.35}}
    this.t+=dt;
    if(!b.hidden){const H=this.bh||(this.bh=[]);H.push([this.t,b.p.x,b.p.y,b.p.z]);if(H.length>48)H.shift()}else if(this.bh)this.bh.length=0;
    if(!b.hidden&&Math.abs(b.p.x)>HX+BR*.8&&Math.abs(b.p.z)<this.gwX(b.p.x)){const team=b.p.x>0?0:1;const pts=b.comet?2:1;this.score[team]+=pts;this.goalT[team]=this.t;b.hidden=true;
      this.ev('goal',{team,pts,x:b.p.x,y:b.p.y,z:b.p.z,by:b.lc?b.lc.id:-1,kind:b.lc&&b.lc.team===team?b.kind:null});return team}
    return -1}
  // ---------- bot brain
  predictLand(){const lp=this.lp,pb=this.pb,b=this.ball;lp.ok=false;if(b.hidden)return;pb.p.copy(b.p);pb.v.copy(b.v);const h=1/60;
    const D=this.day,gg=30*(D.g||1),wz=windAt(D,this.t);for(let i=1;i<=200;i++){pb.v.y-=gg*h;pb.v.z+=wz*h;pb.p.x+=pb.v.x*h;pb.p.y+=pb.v.y*h;pb.p.z+=pb.v.z*h;const k=Math.exp(-(D.air??.06)*h);pb.v.x*=k;pb.v.z*=k;
      if(pb.p.y>CEIL-BR){pb.p.y=CEIL-BR;if(pb.v.y>0)pb.v.y*=-.5}
      this.arena(pb,BR,true,.78);if(pb.p.y<=BR&&pb.v.y<0){lp.x=pb.p.x;lp.z=pb.p.z;lp.t=i*h;lp.ok=true;return}}}
  aiThink(c,dt,lockKick){const R=(a,b)=>this.R(a,b),ball=this.ball,cars=this.cars,lp=this.lp,gameT=this.t;
    const D=this.moodD(c,DIFF[c.botDiff??this.diff]);const P=c.ai.P||PERS[0];c.spd=D.spd;
    c.ai.t-=dt;if(c.ai.t>0)return;const iv=D.react*R(.7,1.3);c.ai.t=iv;
    const dir=c.team===0?1:-1,ox=-dir*HX,tx=dir*HX;
    if(gameT>c.ai.planT){c.ai.planT=gameT+R(3,7);c.ai.plan=P.plans[(this.rnd()*P.plans.length)|0];c.ai.aim=null}
    if(gameT>c.ai.errT&&this.rnd()<D.err*iv){const r=this.rnd();c.ai.ek=r<.45?'oku':r<.75?'dur':'erken';c.ai.errT=gameT+R(.35,.8);const a=R(0,6.28),m=R(3,6.5);c.ai.ex=Math.cos(a)*m;c.ai.ez=Math.sin(a)*m}
    const err=gameT<c.ai.errT?c.ai.ek:null;
    const bx=ball.p.x,bz=ball.p.z;const dist=Math.hypot(bx-c.p.x,bz-c.p.z);
    const lt=clamp(dist/24,.05,.85)*D.read;let px=clamp(bx+ball.v.x*lt,-HX+1,HX-1),pz=clamp(bz+ball.v.z*lt,-HZ+1,HZ-1);
    if(ball.p.y>3.2&&!ball.hidden){this.predictLand();if(lp.ok){const w=D.read*clamp((ball.p.y-3.2)/3,0,1);px=lerp(px,clamp(lp.x,-HX+1,HX-1),w);pz=lerp(pz,clamp(lp.z,-HZ+1,HZ-1),w)}}
    if(err==='oku'){px=clamp(px+c.ai.ex,-HX+1,HX-1);pz=clamp(pz+c.ai.ez,-HZ+1,HZ-1)}
    let role='atk';const mate=cars.find(o=>o.team===c.team&&o!==c),foes=cars.filter(o=>o.team!==c.team);
    if(mate){const sc=Math.hypot(px-c.p.x,pz-c.p.z)-(px-c.p.x)*dir*.5,sm=Math.hypot(px-mate.p.x,pz-mate.p.z)-(px-mate.p.x)*dir*.5;if(sc>sm+1.5-P.def*.3)role='def'}
    else if(foes.length){const fd=Math.min(...foes.map(o=>Math.hypot(px-o.p.x,pz-o.p.z))),md=Math.hypot(px-c.p.x,pz-c.p.z);const deep=(px-ox)*dir;
      if(fd+5<md&&deep<30&&deep>7&&(c.p.x-px)*dir>-2&&this.rnd()<P.shadow+.25-.2*Math.max(0,c.mood||0))role='shadow'}
    let gx=c.p.x,gz=c.p.z,kick=false,boost=false,thr=1;
    const vx=ball.v.x*dir;if(vx<-5){const tg=(ox+dir*1.5-bx)/ball.v.x;const zg=bz+ball.v.z*tg;
      if(tg>0&&tg<2.3&&Math.abs(zg)<this.gwX(ox)+2.2){const ix=ox+dir*3.2,iz=clamp(zg,-this.gwX(ox),this.gwX(ox));const mine=Math.hypot(ix-c.p.x,iz-c.p.z),theirs=mate?Math.hypot(ix-mate.p.x,iz-mate.p.z):1e9;
        if(mine<=theirs&&(c.p.x-bx)*dir<2.5&&this.rnd()<D.read+.15+(P.id==='duvar'?.15:0)){role='save';gx=ix;gz=iz;boost=c.boost>5;if(Math.hypot(bx-c.p.x,bz-c.p.z)<CRAD+BR+2.4)kick=true}}}
    if(role==='save'){}
    else if(role==='shadow'){const k=.42;gx=ox+(px-ox)*k;gz=pz*k*.8;const dd=Math.hypot(gx-c.p.x,gz-c.p.z);if(dd<2)thr=.2;if(dd>12&&c.boost>30)boost=this.rnd()<D.boost;
      if(Math.hypot(bx-c.p.x,bz-c.p.z)<CRAD+BR+2.2&&this.rnd()<D.kick)kick=true}
    else if(role==='def'){gx=ox+dir*(8+Math.max(0,P.def)*.4);gz=clamp(pz*.45,-GW,GW);if((px-ox)*dir<15+P.def)role='atk';else{const dd=Math.hypot(gx-c.p.x,gz-c.p.z);if(dd<2.5)thr=0;if(dd>14&&c.boost>40)boost=this.rnd()<D.boost*P.boost}}
    if(role==='atk'){const plan=c.ai.plan;
      if(c.ai.aim==null||this.rnd()<.05)c.ai.aim=plan==='kanat'?(this.rnd()<.5?-1:1)*R(2.2,GW-1.4):R(-1,1)*D.noise;
      const tgw=this.gwX(tx),aimZ=clamp(-pz*.12+c.ai.aim*tgw/GW,-tgw+1.4,tgw-1.4);let ax=tx-px,az=aimZ-pz;const al=Math.hypot(ax,az)||1;ax/=al;az/=al;
      const tbx=px-c.p.x,tbz=pz-c.p.z,tb=Math.hypot(tbx,tbz)||1;const align=(tbx*ax+tbz*az)/tb;
      const ahead=(c.p.x-px)*dir>-.5,toGoal=(tx-px)*dir;const carry=plan==='surme'&&toGoal>16&&P.carry;
      if(align>.5||tb<3.4){gx=px+ax*2.5;gz=pz+az*2.5;
        if(tb<CRAD+BR+2.2&&align>.25&&this.rnd()<D.kick&&!carry)kick=true;
        if(carry&&tb<7)thr=.72;
        if(tb>7&&align>.8&&c.boost>12&&this.rnd()<D.boost*P.boost)boost=true}
      else if(ahead){const side=(c.p.z-pz)>=0?1:-1;gx=px-dir*6;gz=clamp(pz+side*5,-HZ+2,HZ-2);if(Math.hypot(gx-c.p.x,gz-c.p.z)>9&&c.boost>30&&this.rnd()<D.boost*.7*P.boost)boost=true}
      else{gx=px-ax*(CRAD+BR+.8);gz=pz-az*(CRAD+BR+.8);if(tb>12&&c.boost>25&&this.rnd()<D.boost*.6*P.boost)boost=true}
      if((px-ox)*dir<13&&tb<CRAD+BR+2.3&&this.rnd()<D.kick)kick=true;
      c.ai.lift=(plan==='lob'||this.rnd()<P.lob)&&toGoal>9?R(3,9):R(0,1.5)}
    else c.ai.lift=R(1,4);
    if(err==='dur'){thr=.15;kick=false;boost=false}
    if(err==='erken'&&Math.hypot(bx-c.p.x,bz-c.p.z)<CRAD+BR+6)kick=true;
    let sx=gx-c.p.x,sz=gz-c.p.z;const sl=Math.hypot(sx,sz);if(sl>.001){sx/=sl;sz/=sl}
    let jump=false;{const by=ball.p.y,hd=Math.hypot(bx-c.p.x,bz-c.p.z);
      if(by>3.4&&by<11&&hd<CRAD+BR+3.4&&this.rnd()<D.kick*.8*Math.min(1.2,P.jump)){if(c.jumps===0&&c.y<.05)jump=true;else if(c.jumps===1&&c.vy<4&&by-(c.y+.9)>2)jump=true}
      if(P.jump>1.3&&by>5.5&&by<10&&hd<9&&ball.v.y>-2&&c.jumps===0&&this.rnd()<.25*D.kick)jump=true}
    if(lockKick){kick=false;boost=false;jump=false}
    if(c.pw&&!lockKick)this.pwBot(c,D,dir,Math.max(0,c.mood||0));
    c.inp.x=sx*thr;c.inp.z=sz*thr;c.inp.boost=boost;if(kick&&c.kcd<=0){c.inp.kick=true;c.inp.ks=this.aiKs(c,(D.kick||.5)*.7)}if(jump)c.inp.jump=true}
  aiKs(c,skill){const b=this.ball,dir=c.team===0?1:-1,gx=dir*HX,bx=b.p.x,bz=b.p.z,dist=Math.abs(gx-bx);if(dist>34||this.rnd()>skill)return null;const r=this.rnd();
    const keeper=this.cars.some(o=>o.team!==c.team&&Math.abs(o.p.x-gx)<8&&Math.abs(o.p.z)<GW+2);
    if(keeper&&dist>13&&dist<30&&r<.3)return {t:2};
    if(Math.abs(bz)>GW+1&&dist<28&&r<.4){let kx=gx-bx,kz=-bz;const l=Math.hypot(kx,kz)||1;kx/=l;return {t:1,c:-Math.sign(kx*bz)*(.5+.4*this.rnd())}}
    if(dist<20&&r<.25)return {t:3};return null}
  // ---------- living match: a bot that trails or has not scored for a while gets sharper, a bot that leads eases off (abilities only)
  mood(c){const foe=this.cars.find(o=>o.team!==c.team);if(!foe||foe.bot)return 0;const d=c.botDiff??this.diff;const lead=this.score[foe.team]-this.score[c.team],a=clamp(lead/3,-1,1);
    if(a<0)return a*.8;const H=[38,52,70][d],hun=clamp((this.t-this.goalT[c.team]-H)/30,0,1);const m=Math.max(a,hun*.85);return d===2?Math.min(m,.5):m}
  moodD(c,D0){const m=this.mood(c);c.mood=m;if(!m)return D0;const sh=Math.max(0,m),ea=Math.max(0,-m);const d=c.ai.Dm||(c.ai.Dm={});
    d.spd=D0.spd*(1+.06*sh-.04*ea);d.err=D0.err*(1-.55*sh)*(1+.35*ea);d.react=D0.react*(1-.3*sh)*(1+.15*ea);d.kick=Math.min(1,D0.kick+.15*sh-.08*ea);
    d.boost=Math.min(1,D0.boost+.3*sh);d.read=Math.min(1,D0.read+.15*sh-.05*ea);d.noise=D0.noise*(1-.35*sh+.2*ea);return d}
  // ---------- gök küresi power-ups
  pwSpawn(){const lead=this.score[0]-this.score[1],lose=lead>0?1:lead<0?0:-1,b=this.ball;let best=null,bd=-1;
    for(let k=0;k<16;k++){let x=this.R(-HX*.55,HX*.55);const z=this.R(-HZ*.6,HZ*.6);if(lose>=0&&this.rnd()<.65)x=(lose===0?-1:1)*this.R(3,HX*.55);
      let m=Math.hypot(x-b.p.x,z-b.p.z)+1;for(const c of this.cars)m=Math.min(m,Math.hypot(x-c.p.x,z-c.p.z));if(m>bd){bd=m;best=[x,z]}if(m>6.5)break}
    this.pw.orb={x:best[0],y:1.75,z:best[1],t:14,a:0};this.ev('pwSpawn',{x:best[0],z:best[1]})}
  nearFoe(c){let o=null,od=1e9;for(const q of this.cars){if(q.team===c.team||q.frz>0||q.ice>0)continue;const d=Math.hypot(q.p.x-c.p.x,q.p.z-c.p.z);if(d<od){od=d;o=q}}return o}
  usePw(c){const t=c.pw,W=this.pw;if(!t||c.frz>0)return false;const h=c.pk.length<2;c.pk=[];c.pw=null;let tg=-1;const fz=(o,s)=>{if(o){o.ice=.6;o.frzT=s;tg=o.id}};
    const d=PW_DUR[t]*(h?.6:1),kB=feK(c,'buz'),kK=feK(c,'kale'),kM=feK(c,'mik');
    if(t==='kale'||t==='kale2'){const s=c.team===0?1:0;W.gwT[s]=d*kK}
    else if(t==='buz')fz(this.nearFoe(c),d*kB);
    else if(t==='buz2'){for(const q of this.cars)if(q.team!==c.team&&q.frz<=0&&q.ice<=0)fz(q,d*kB)}
    else if(t==='mik'||t==='mik2'){W.mag=c;W.magT=d*kM}
    else if(t==='bk')W.wall[c.team]=d*Math.sqrt(kB*kK);
    else if(t==='bm'){W.mag=c;W.magT=d*kM;fz(this.nearFoe(c),1.5*kB)}
    else if(t==='km'){W.home={team:c.team,id:c.id};W.homeT=d*Math.sqrt(kK*kM)}
    this.ev('pwUse',{c:c.id,t,tg,h:h?1:0});return true}
  frozen(c,dt){c.frz-=dt*(c.bot?1+.3*(c.botDiff??this.diff):1);const i=c.inp;if(!c.bot&&(i.kick||i.jump))c.frz-=.25;i.kick=i.jump=false;
    const k=Math.exp(-4*dt);c.v.x*=k;c.v.z*=k;c.boosting=false;c.vy-=38*dt;c.y+=c.vy*dt;if(c.y<0){c.y=0;c.vy=0;c.jumps=0}
    if(c.kcd>0)c.kcd-=dt;this.arena(c,CRAD,false,.3);if(c.frz<=0){c.frz=0;c.vy=6;this.ev('thaw',{c:c.id})}}
  pwStep(dt){const W=this.pw,b=this.ball;
    for(let s=0;s<2;s++){if(W.gwT[s]>0)W.gwT[s]=Math.max(0,W.gwT[s]-dt);const tk=W.gwT[s]>0?1.5:1;W.gwK[s]+=(tk-W.gwK[s])*Math.min(1,dt*4)}
    for(const c of this.cars)if(c.ice>0){c.ice-=dt;if(c.ice<=0){c.ice=0;c.frz=c.frzT||2.2;c.frzT=2.2;c.v.x*=.2;c.v.z*=.2;this.ev('freeze',{c:c.id})}}
    if(W.mag){const c=W.mag;W.magT-=dt;if(W.magT<=0||c.frz>0)W.mag=null;
      else if(!b.hidden){const fx=Math.cos(c.a),fz=Math.sin(c.a),tx=c.p.x+fx*3.3,tz=c.p.z+fz*3.3,ty=Math.max(BR,c.y+1.1);const dx=tx-b.p.x,dy=ty-b.p.y,dz=tz-b.p.z,d=Math.hypot(dx,dy,dz);
        if(d<14&&d>.2){const k=.35+.65*(1-d/14),a=46*k;b.v.x+=dx/d*a*dt;b.v.y+=dy/d*a*.5*dt;b.v.z+=dz/d*a*dt;const m=Math.exp(-2.2*k*dt);b.v.x=(b.v.x-c.v.x)*m+c.v.x;b.v.z=(b.v.z-c.v.z)*m+c.v.z}}}
    // Buz duvar: an ice wall stands in that side's goal mouth and sends the ball back
    for(let s=0;s<2;s++){if(W.wall[s]<=0)continue;W.wall[s]=Math.max(0,W.wall[s]-dt);const sx=s?1:-1;
      if(!b.hidden&&b.p.x*sx>HX-BR&&b.v.x*sx>0&&Math.abs(b.p.z)<this.gwX(b.p.x)+BR&&b.p.y<GH+BR){b.p.x=sx*(HX-BR);b.v.x=-b.v.x*.75;b.v.z*=.85;this.ev('wallHit',{s,x:b.p.x,y:b.p.y,z:b.p.z})}}
    // Kale mıknatısı: a ball heading for the rival goal bends towards its middle
    if(W.home){W.homeT-=dt;if(W.homeT<=0)W.home=null;else if(!b.hidden){const dir=W.home.team===0?1:-1,gx=dir*HX,ax=(gx-b.p.x)*dir;
      if(b.v.x*dir>4&&ax>0&&ax<HX*1.5){const tt=ax/(b.v.x*dir),f=Math.min(1,3.5*dt)*(1-ax/(HX*1.5)*.4);b.v.z+=(-b.p.z/tt-b.v.z)*f;if(b.p.y>GH*.75)b.v.y+=((GH*.5-b.p.y)/tt-b.v.y)*f*.6}}}}
  // a fresh match in the same room (rematch): powers, pockets and pieces start over
  pwReset(){this.pw={orb:null,next:15,gwK:[1,1],gwT:[0,0],mag:null,magT:0,wall:[0,0],home:null,homeT:0};for(const c of this.cars){c.pk=[];c.pw=null;c.ice=0;c.frz=0}this.orbs.forEach((o,i)=>{o.t=i%2?12:0;o.k=this.pieceKind()})}
  pieceKind(){return PIECES[(this.rnd()*3)|0]}
  // the side that trails gets pieces back sooner on its own half
  pieceT(o){const lead=this.score[0]-this.score[1];const lose=lead>0?1:lead<0?0:-1;let t=PIECE.t;if(lose>=0&&o.x*(lose===0?-1:1)>1)t=PIECE.tl;return t/(this.day.orb||1)}
  // bots wait a little for a second piece, then fire with simple, readable reasons
  pwBot(c,D,dir,mood){const at=c.ai,b=this.ball;if(!at.pwAt)at.pwAt=this.t+(D.react*7+.35)*this.R(.8,1.3)*(1-.35*mood);if(this.t<at.pwAt)return;
    const bx=b.p.x,bz=b.p.z,bd=Math.hypot(bx-c.p.x,bz-c.p.z),held=this.t-(c.pwGot||0),one=c.pk.length<2;if(one&&held<18)return;let go=false;const t=c.pw;
    const foeNear=()=>{const o=this.nearFoe(c);if(!o)return false;const ob=Math.hypot(bx-o.p.x,bz-o.p.z);return (ob<bd+1&&ob<12)||(bx*dir<-8&&ob<16)};
    if(t==='kale'||t==='kale2'||t==='km')go=(bx*dir>-6&&bd<18&&b.v.x*dir>-3)||held>9;
    else if(t==='buz'||t==='buz2')go=foeNear()||held>9;
    else if(t==='bm')go=(bd<10&&foeNear())||held>9;
    else if(t==='bk')go=(bx*dir<-HX*.35&&b.v.x*dir<-6)||held>12;
    else go=(bd<8&&b.p.y<5)||held>10;
    if(go){if(this.rnd()<.15*(1-D.read)){at.pwAt=this.t+1;return}this.usePw(c);at.pwAt=0}}
  // compact snapshot for the network (numbers rounded to keep packets small)
  snap(){const b=this.ball,W=this.pw,r2=v=>Math.round(v*100)/100;
    return {b:[r2(b.p.x),r2(b.p.y),r2(b.p.z),r2(b.v.x),r2(b.v.y),r2(b.v.z),r2(b.heat),b.comet?1:0,b.hidden?1:0],
      c:this.cars.map(c=>[r2(c.p.x),r2(c.p.z),r2(c.y),r2(c.a),r2(c.v.x),r2(c.v.z),Math.round(c.boost),c.boosting?1:0,c.jumps,c.kcd>0?1:0,c.pw?PW_TYPES.indexOf(c.pw)+1:0,r2(c.ice),r2(c.frz),c.pk.map(k=>PIECES.indexOf(k)+1).join('')|0]),
      o:this.orbs.map(o=>o.t>0?0:PIECES.indexOf(o.k)+1),
      // power state: orb x,z,life (life -1 when there is none), goal widen factors and timers per side (0 = goal at x<0), magnet holder id and time left, fire-ball time left
      k2:[Math.round(this.sky.tx*1e4)/1e4,Math.round(this.sky.tz*1e4)/1e4,r2(this.sky.vt)],p:[W.orb?r2(W.orb.x):0,W.orb?r2(W.orb.z):0,W.orb?r2(W.orb.t):-1,r2(W.gwK[0]),r2(W.gwK[1]),r2(W.gwT[0]),r2(W.gwT[1]),W.mag?W.mag.id:-1,r2(W.magT),r2(b.cometT),r2(W.wall[0]),r2(W.wall[1]),W.home?W.home.team:-1,r2(W.homeT)]}}
}
