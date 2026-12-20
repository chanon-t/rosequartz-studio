import {T,group,add,box,oval,lathe,cyl,rod,star,shape,hoop,tube,patch,vec,sin,cos,PI,abs,sqrt,tau,pow,exp,rnd,max,min,finish} from './kit.mjs'
const sq=x=>x*x,sp=(x,n)=>Math.sign(x)*pow(abs(x),n),A=PI/2
const oak='e4b88e:oak',dark='b38464:oak',light='ffdeb6:oak',brass='edb574:none:gold',ivory='fff1df',white='fff9f3',wine='77516b',rubber='3d3444',ink='362739',lilac='c9accd',bulb='fff0b3:none:emit'
const panel=(mat,x,y,z,w,h,d,dir=0,step=.035)=>box(mat,x,y,z,w,h,d,.003,[],step,dir)
function photo(x,y,z,w,h,t=0,rot=0){
 const g=patch(1,1,(s,k)=>[(s-.5)*w,(k-.5)*h,0],(s,k)=>[t+s*.24,.29+k*.41])
 add(g,'ffffff:dusk:unlit',[x,y,z],[0,0,rot])
}
group('Floor')
box('815847',.26,-.014,.1,4.36,.024,4.60,0,[],.24)
for(let i=0;i<23;i++){
 const z=-2.1+i*.2
 for(let x=-1.92,j=0;x<2.438;j++){
 let l=min(2.44-x,j?1.68:.48+.41*(i%4))
 box(['d79e76','e3aa80','dca579','d6a077','d49e78','e2ad85'][Math.floor(rnd()*6)]+':oak',x+l/2,-.018,z,l,.036,.2,.0007,[],.034)
 x+=l
 }
}
group('Rug')
const rug=patch(104,84,(u,v)=>[(u-.5)*2.17,.0105+.0008*sin(194*Math.hypot(u-.5,v-.5)),(.5-v)*1.74])
const idx=rug.index.array,ids=[]
for(let i=0;i<idx.length;i+=3)if([0,1,2].every(j=>Math.hypot(rug.attributes.uv.getX(idx[i+j])-.5,rug.attributes.uv.getY(idx[i+j])-.5)<.502))ids.push(...idx.slice(i,i+3))
rug.setIndex(ids)
add(rug,'ffe2d4:rug',[.69,0,-.879])
tube('e2b7aa:linen',Array.from({length:80},(_,i)=>[.69+1.077*sin(tau*i/80),.009,-.879+.86*cos(tau*i/80)]),.012,140,8,true)
const wall='a88fa8:paper',trim='e9ccd0:paper'
group('Back wall')
function back(x0,x1,y0,y1){panel(wall,(x0+x1)*.5,(y0+y1)*.5,-2.242,x1-x0,y1-y0,.084)}
back(-1.92,-.405,0,.78);back(-1.92,-.405,2.34,2.76);back(-.405,2.44,0,2.76)
panel(dark,.26,.054,-2.177,4.36,.108,.046)
panel(trim,.26,2.702,-2.175,4.36,.09,.05)
group('Left wall')
function side(z0,z1,y0,y1){panel('b29dbb:paper',-1.958,(y0+y1)*.5,(z0+z1)*.5,.076,y1-y0,z1-z0)}
side(-2.2,.44,0,.78);side(-2.2,.44,2.34,2.76);side(.44,2.4,0,2.76)
panel(dark,-1.9,.054,.1,.04,.108,4.6,2)
panel(trim,-1.89,2.702,.10,.06,.09,4.6,2)
for(const [name,x,z,w,a] of [['Bay window',-1.16,-2.191,1.52,0],['Side window',-1.907,-.88,2.64,A]]){
 group(name)
 const at=(u,y,h)=>[x+cos(a)*u+sin(a)*h,y,z+cos(a)*h-sin(a)*u]
 const bar=(m,u,y,h,l,b,t)=>box(m,...at(u,y,h),l,b,t,.003,[0,a,0])
 const trim='51455a:none:silk'
 for(let u of [-.5,.5])bar(trim,u*w,1.56,0,.055,1.59,.06)
 for(let y of [.78,2.34])bar(trim,0,y,0,w,.05,.07)
 bar(trim,0,1.969,0,w,.026,.043)
 const n=Math.round(w/.69)
 for(let i=1;i<n;i++)bar(trim,(i/n-.5)*w,1.574,0,.033,1.55,.061)
 bar(oak,0,.777,.041,w+.05,.046,.19)
 bar(light,0,.731,.05,w,.064,.088)
 rod(brass,at(-w/2,2.405,.097),at(w/2+.19,2.405,.097),.011)
 for(const [u,b,sg] of [[-w*.5+.10,.29,1],[w*.5-.022,.385,-1]]){
  for(let layer=0;layer<2;layer++){
   const g=patch(54,62,(s,t)=>{
    const q=sin(PI*t),g=tau*(4.5*s+.063*sin(t*4+s*7))
    const f=layer?.81:1.24,hang=.07+.10*layer
    const h=.113+layer*.058+(.035+.024*q)*sin(g)+.017*cos(7*t+5*s)
    return at(u+sg*((s-.5)*b*f+.035*sin(4*t)+(.5-layer)*.189+.041*(1-t)*s),hang+(2.396-hang)*t+.014*(1-t)*sin(g+.74),h)
   },(s,t)=>[s*.48,t*2.3])
   add(g,layer?'dac0d5:linen':'fff7ed:linen:sheer')
  }
  for(let i=0;i<7;i++)hoop(brass,...at(u+(i-3)*.052,2.397,.1),.024,.003,[0,A+a,0],14)
 }
}
group('Sky')
// Parallax comes from the apartment, sill, window frames, sheers and skyline at different depths.
add(patch(120,4,(s,t)=>[31*sin((s-.5)*3.83-.74),1.2+(t-.5)*37,-31*cos((s-.5)*3.83-.74)],(s,t)=>[s*1.43-.04,t]),'e5e7ff:dusk:sky')
group('Entry')
const door=1.896
box('c69670:oak',door,1.028,-2.159,.827,2.056,.065,.007,[],.032,1)
for(let s of [-1,1]){
 panel(oak,door+.451*s,1.066,-2.146,.066,2.132,.105,1)
 panel(light,door+.415*s,1.033,-2.10,.014,2.071,.026,1)
}
panel(oak,door,2.098,-2.146,.916,.068,.103)
cyl(brass,1.60,1.003,-2.107,.043,.035,.043,26,[A,0,0])
tube(brass,[[1.60,1.003,-2.089],[1.60,1.003,-2.05],[1.628,1.003,-2.04],[1.72,1.003,-2.04]],.013)
oval(brass,2.16,1.71,-2.083,.045,.045,.055)
tube('eccea8:linen',[[2.00,1.39,-2.016],[2.11,1.63,-2.06],[2.16,1.717,-2.069],[2.19,1.60,-2.03],[2.25,1.40,-2.02]],.011)
add(patch(52,25,(u,t)=>[2.13+(.14+.031*t+.012*sin(t*5))*cos(tau*u)+.04*(t-1),1.033+.39*t+.018*sin(5*tau*u)*t*t,-2.048+(.058+.02*cos(7*tau*u+t))*sin(tau*u)],(s,t)=>[s,t*.45]),'f9dbb1:linen')
group('Side wall')
panel('c1a9b7:paper',2.48,1.38,.1,.08,2.76,4.60,2)
panel(dark,2.42,.054,.1,.04,.108,4.6,2)
panel(trim,2.41,2.70,.10,.06,.09,4.6,2)
group('Front wall')
panel(wall,.26,1.38,2.443,4.36,2.76,.086)
panel(dark,.26,.054,2.38,4.36,.108,.04)
panel(trim,.26,2.7,2.37,4.36,.09,.06)
group('Ceiling')
panel('f7dfe1:paper',.26,2.792,.1,4.36,.074,4.6)
cyl(brass,.48,2.727,.27,.32,.047)
cyl('fff1d8:none:emit',.48,2.696,.27,.31,.037)
function blossom(x,y,z,r){
 for(let j=0;j<5;j++){let a=tau*j/5
 oval('fff5e2',x+r*.52*cos(a),y+r*.52*sin(a),z,r*.76,r*.5,r*.4,[0,0,a],8,6)}
 oval('eab251',x,y,z+.003,r*.47,r*.47,r*.4,[],8,6)
}
function plant(x,y,z,size=1,trail=false){
 const r=size*.102
 lathe('fff0df:none:silk',x,y,z,[[0,0],[.67*r,0],[.7*r,r*.03],[.96*r,r*.81],[r,r*1.22],[.99*r,r*1.29],[.9*r,r*1.29],[.89*r,1.16*r],[0,1.16*r]])
 cyl('4f3544',x,y+1.213*r,z,.90*r,.011)
 hoop('e5b397',x,y+r*.14,z,.72*r,.004,[A,0,0])
 const greens=['8aad64','7e9d56','aaca66','668840','577545','84aa57','658c48']
 function leaf(a,b,width,angle){
  const h=vec(...b).sub(vec(...a)),u=h.clone().normalize()
  let l=u.clone().cross(vec(0,0,1)).normalize().applyAxisAngle(u,angle),n=l.clone().cross(u)
  const g=patch(6,9,(s,t)=>{
    let w=(s-.5)*2,q=sin(t*PI)
    return vec(...a).addScaledVector(h,t).addScaledVector(l,width*(1.22-.6*t)*pow(q,.7)*w).addScaledVector(n,width*q*(.53+.34*abs(w))).toArray()
  })
  add(g,greens[Math.floor(rnd()*greens.length)]+':leaf')
 }
 for(let i=0;i<26;i++){
  let angle=i*2.4,l=1.24*r*(.48+rnd()*.7),h=(i/26)*r*1.95
  let start=[x,y+1.225*r,z],stem=[x+l*.62*sin(angle),y+1.52*r+h,z+l*.62*cos(angle)]
  rod('739251',start,stem,.0021*size,.0018*size,5)
  leaf(stem,[x+1.47*l*sin(angle),stem[1]+.89*r*(i/13-1),z+1.47*l*cos(angle)],r*(.40+.28*rnd()),rnd()*2-1)
 }
 if(trail)for(let k=0;k<3;k++){
  let points=Array.from({length:10},(_,i)=>[x+r*(.1+.42*k+.29*sin(i*.93+k)),y+(1.46-i*.61*(1-.21*k))*r,z+r*min(1.62,i*1.33)])
  tube('76873a',points,.0025)
  points.slice(1).forEach(([u,v,w],i)=>leaf([u,v,w],[u+(i%2?1:-1)*r*.64,v-r*.89,w+r*.36],r*.47,sin(i*3.8)*.73))
 }
}
group('Window garden')
plant(-.76,.802,-2.097,.83)
plant(-1.806,.802,-.31,.99,true)
function budVase(x,y,z){
 lathe('f9e6dd:none:silk',x,y,z,[[0,0],[.04,0],[.055,.04],[.053,.073],[.024,.118],[.023,.14],[.026,.151],[.018,.151],[.016,.133]])
 for(let i=0;i<14;i++){
 let a=rnd()*tau,d=rnd()*.124,h=.252+rnd()*.095
 let pt=f=>[x+d*sin(a)*f,y+.12+(h-.12)*f,z+d*.6*cos(a)*f]
 rod('849557',pt(0),pt(1),.0016,.0011,5)
 for(let j=0;j<6;j++)oval(['ac8cdb','a179cc','7e5d9f'][i%3],...pt(.74+j*.055),.012,.021,.011,[0,0,-d*3*sin(a)],6,4)
 }
}
group('Bookcase')
let sx=.891
panel(dark,sx,1.05,-2.146,.849,2.083,.045,1)
for(let x of [.467,1.315])panel(oak,x,1.053,-1.977,.041,2.106,.388,1,.019)
for(let y of [.092,.34,.644,.976,1.42,1.75,2.08]){
 panel(oak,sx,y,-1.978,.836,.036,.39,0,.016)
 if(y>.4)box('ffdfa3:none:emit',sx,y-.021,-1.832,.753,.006,.015,.002)
}
panel(dark,sx,.047,-2.004,.806,.094,.27)
for(let i=0;i<2;i++){
 let x=.69+i*.397
 box(i?'ead0c8:linen':'cca377:oak',x,.218,-1.974,.383,.21,.34,.006)
 box(i?'ffe4d1':'edc299:oak',x,.296,-1.972,.39,.048,.35,.004)
 box(brass,x,.224,-1.799,.087,.034,.006,.003)
 box(ivory,x,.224,-1.794,.066,.021,.004)
}
const tones=['db9a98','9983ac','675676','6b82a2','f5cc9f','e3b0c9','ffdfce','b597ac','99747b']
function books(x,y,z,n,h,w=.042){
 for(let i=0;i<n;i++){
 const H=h*(.73+rnd()*.27),W=w*(.65+rnd()*.54),Z=z+rnd()*.03
 const col=tones[Math.floor(rnd()*tones.length)]
 box(col+':linen',x+W*.5,y+H/2,Z,W,H,.167,.004)
 box('fbdfc7:paper',x+W*.5,y+H/2,Z-.006,W-.007,H-.005,.157,.001)
 for(let q of [.145,.19,.78])box(i%2?brass:'f1dac1',x+W*.5,y+H*q,Z+.084,W*.76,.003,.002)
 if(i%2)box('fae7c8',x+W*.5,y+.61*H,Z+.084,W*.43,H*.21,.002,.001)
 x+=W+.002
 }
}
books(.533,1.768,-1.96,9,.273)
books(.813,1.438,-1.968,9,.257,.049)
books(.918,.663,-1.958,7,.252,.046)
box('e4b382:weave',.702,.776,-1.978,.329,.221,.301,.021)
box(dark,.702,.810,-1.823,.117,.038,.007,.003)
box('48323a',.702,.810,-1.819,.103,.027,.006,.002)
box('d5a67a:weave',.701,.886,-1.976,.341,.03,.311,.008)
for(let i=0;i<2;i++){
 box('efdace:linen',.705+i*.389,.488,-1.981,.35,.238,.321,.015)
 box('fff0dd:linen',.705+i*.389,.589,-1.981,.36,.046,.342,.01)
 box(brass,.705+i*.389,.513,-1.817,.078,.034,.005)
 box(white,.705+i*.389,.513,-1.812,.056,.019,.004)
}
cyl('fff1dd',1.113,1.84,-1.96,.112,.14)
cyl('ffd8bc',1.113,1.922,-1.96,.115,.032)
plant(.743,2.098,-1.974,1.14,true)
budVase(.558,1,-1.95)
group('Luna')
function moon(x,y,z){
 cyl(light,x,y+.026,z,.102,.055,.115)
 cyl(brass,x,y+.053,z,.096,.008)
 const s=new T.Shape()
 s.moveTo(.073,.147)
 s.bezierCurveTo(-.082,.228,-.208,.077,-.167,-.061)
 s.bezierCurveTo(-.13,-.169,-.017,-.202,.088,-.134)
 s.bezierCurveTo(-.098,-.134,-.116,.087,.073,.147)
 shape('ffe196:none:emit',x,y+.212,z-.028,s,.042,.006)
 rod(brass,[x+.048,y+.357,z],[x+.048,y+.275,z],.00164)
 star('fff1bc:none:emit',x+.048,y+.237,z,.062,.014,.51)
}
moon(.843,.996,-1.934)
group('Pinboard')
box('d4a47b:cork',.199,1.359,-2.162,.44,.489,.034,.008)
for(let s of [-1,1]){
 panel(oak,.199+s*.223,1.359,-2.14,.024,.526,.031,1)
 panel(oak,.199,1.359+s*.255,-2.14,.435,.024,.031)
}
for(let [u,v,a,c] of [[.112,1.485,.083,'f8c3b1'],[.297,1.442,-.103,'ffd8db'],[.151,1.257,.096,null],[.31,1.223,-.113,null]]){
 box(c||'ffefed',u,v,-2.128,c?.135:.115,c?.119:.135,.004,.001,[0,0,a],.014)
 if(!c)photo(u,v+.006,-2.125,.099,.099,u*1.75,a)
 oval(c?'fff1dd':brass,u,v+.051,-2.119,.019,.019,.015)
}
// Quilted bedding with seams, compressed corners, ripples and a knitted throw
group('Bed')
const bx=-1.120
box(oak,-1.776,.381,-1.08,.271,.732,2.128,.016,[],.045,2)
box(dark,bx,.176,-1.078,1.10,.318,2.068,.024)
box(light,bx,.33,-1.08,1.144,.046,2.12,.014)
box(oak,bx,.43,-2.035,1.15,.718,.056,.014)
for(let i=0;i<2;i++){
 const x=bx+(i-.5)*.547,z=-1.056+(i-.5)*1.017
 panel(oak,x,.185,-.038,.537,.264,.047)
 panel(oak,bx+.56,.185,z,.036,.267,1.006,2)
 box(rubber,x,.271,-.012,.116,.014,.009,.004)
 box(rubber,bx+.579,.27,z,.008,.014,.123,.004)
}
function pillow(mat,x,y,z,w,h,d,rot,e=.55,fold=.005,welt=null,n=64){
 function f(a,b){
  let u=sp(cos(a)*cos(b),e),v=sp(sin(b),e),t=sp(sin(a)*cos(b),e)
  let q=fold*(sin(15*u+3*t)+.65*sin(25*t+u*4)+.42*sin(40*u-t*11))*(.44+abs(u)*abs(t))
  return [w*u/2+q*abs(u),h*v/2+q*(v+.61),d*t/2+q*abs(t)]
 }
 add(patch(n,32,(u,v)=>f(u*tau,(v-.5)*PI),(s,t)=>[s*(w+d)*1.85,t*(d+h)],true),mat,[x,y,z],rot)
 if(welt){
  const line=Array.from({length:n},(_,i)=>vec(...f(i*tau/n,0)).applyEuler(new T.Euler(...rot)).add(vec(x,y,z)).toArray())
  tube(welt,line,.003,n,6,true)
 }
}
box('f1d7d6:linen',bx,.408,-1.049,1.098,.142,2,.056)
pillow('ffe7e7:linen',bx,.482,-1,1.19,.208,2.048,[0,0,0],.28,.003,null,112)
for(let s of [-1,1])pillow('fff3ec:linen',bx+s*.225,.727,-1.796,.602,.216,.455,[1.02,s*.16,.15*s],.55,.004,null)
pillow('cd93c9:linen',bx-.203,.701,-1.539,.44,.16,.392,[1.17,-.16,-.11],.6,.004,'eac3dc')
pillow('f2c6cc:linen',bx+.287,.685,-1.531,.41,.18,.352,[1.07,.22,.19],.61,.004,white)
function plaid(s,t){
 let w=2*s-1,k=abs(w),a=(k-.60)/.40*A,r=min(1,k/.6),g=.011*sin(t*36+sin(w*8))+.003*sin(t*87-w*4)
 let x=k<.6?r*.527:.527+(.096+g)*sin(min(A,2*a))
 let y=.623+.007*sin(19*w)+.014*sin(t*8+w)+g
 if(k>.6)y-=.099*(1-cos(min(A,a*2)))+.234*max(0,2*a/A-1)
 return [bx+Math.sign(w)*x,y,-.10-.612*t+.025*sin(5*w+3*t)]
}
add(patch(97,66,plaid,(s,t)=>[s*1.79,t*.61]),'996c9e:stitch')
for(let t of [.012,.031,.969,.988])tube('d8acd3:linen',Array.from({length:64},(_,i)=>{
 const [x,y,z]=plaid(i/63,t)
 return [x+.0015*Math.sign(x-bx),y+.0019,z]
}),.0016,96,6)
for(let s of [0,1])for(let i=0;i<=54;i++){
 const [x,y,z]=plaid(s,i/54)
 tube('9c749e:linen',[[x,y,z],[x+.004,y-.026,z+.003],[x+.013*rnd(),y-rnd()*.024-.064,z-.004]],.0031,6,5)
}
// Embroidered sleeping cat
group('Mochi')
{
 const x=bx+.16,y=.673,z=-1.252,m='49384f:linen'
 oval(m,x,y,z,.312,.206,.224)
 for(let s of [-1,1]){
  cyl(m,x+s*.098,y+.088,z+.018,.005,.127,.069,16,[.15,0,-s*.33])
  cyl('b97188:linen',x+s*.104,y+.1,z+.054,.002,.061,.036,12,[.35,0,-s*.33])
  tube('ffd7c6',[[x+s*.027,y+.006,z+.108],[x+s*.054,y+.017,z+.106],[x+s*.077,y+.006,z+.096]],.0026,10,5)
  oval('e8a0b2',x+s*.074,y-.012,z+.098,.036,.010,.01)
  tube('ffe2c7',[[x,y-.012,z+.112],[x+.013*s,y-.021,z+.111],[x+s*.024,y-.016,z+.109]],.0019,8,6)
  for(let a of [-1,1])rod('ffc2c0',[x+s*.10,y-.008,z+.083],[x+s*.16,y-.01+a*.019,z+.054],.0016)
 }
 oval('ee9b9a',x,y-.006,z+.112,.016,.012,.009)
}
group('Writing desk')
const top=.694
// Continuous radius edge on the desktop. UVs follow the grain across the roundover.
function slab(mat,x,y,z,w,h,d,r){
 let edges=[]
 for(let i=0;i<4;i++)for(let j=0;j<=8;j++){
   let a=A*(i+j/8)
   edges.push([Math.sign(cos(A*(i+.5)))*(w/2-r)+r*cos(a),Math.sign(sin(A*(i+.5)))*(d/2-r)+r*sin(a)])
   if(j===8){
    const l=i%2?d:w,end=edges.at(-1),n=Math.ceil((l-2*r)/.021)
    for(let k=1;k<n;k++)edges.push([end[0]-sin(a)*k*(l-2*r)/n,end[1]+cos(a)*k*(l-2*r)/n])
   }
 }
 for(let q of [1,-1])add(patch(edges.length,32,(s,t,i)=>[edges[i%edges.length][0]*t,q*h/2,edges[i%edges.length][1]*t],(s,t)=>{let [u,v]=edges[Math.round(s*edges.length)%edges.length];return [u*t,v*t]},q===-1),mat,[x,y,z])
 add(patch(edges.length,4,(s,t,i)=>{let [u,v]=edges[i%edges.length],f=sin(t*PI)*min(h*.15,.006);return [u*(1+f),h*(t-.5),v*(1+f)]},(s,t)=>[s*(w+d)*2,t*h],true),mat,[x,y,z])
}
slab('f0c199:oak',0,top-.022,.571,1.438,.044,.663,.081)
for(let s of [-1,1]){
 for(let n of [-1,1]){
 let x=.643*s,z=.571+n*.244
 box(oak,x,.34,z,.064,.646,.064,.008,[],.035,1)
 box(brass,x,.023,z,.065,.042,.065,.005)
 }
 box(dark,s*.644,.18,.57,.045,.05,.471,.005,[],.036,2)
 box(oak,s*.644,.612,.57,.045,.09,.47,.005,[],.035,2)
 box(oak,0,.622,.57+s*.242,1.273,.066,.043,.004)
}
group('Workstation')
for(let s of [-1,1])for(let j of [-1,1])cyl(rubber,-.494+.077*s,.027,.609+.134*j,.016,.055)
box('f6e1d4:none:silk',-.494,.25,.609,.202,.415,.39,.014)
box('cda597:grille',-.494,.252,.805,.183,.392,.01,.004)
box(ivory,-.494,.432,.813,.18,.036,.009,.003)
oval('b5c6ff:none:emit',-.432,.433,.818,.011,.011,.005)
for(let i=0;i<3;i++)box(rubber,-.564+i*.029,.432,.819,.019,.008,.002,.001)
for(let i=0;i<12;i++)box('957674',-.392,.137,.49+i*.012,.002,.085,.004,.001)
group('Monitor')
slab('edd2c1:none:silk',0,.721,.685,.226,.015,.169,.024)
box('fce2d5:none:silk',0,.826,.704,.068,.216,.044,.006,[-.12,0,0])
cyl(brass,0,.889,.696,.044,.058,.044,32,[A,0,0])
box('f8e8dd:none:silk',0,.899,.651,.493,.288,.039,.013)
box('493e51',0,.90,.631,.476,.265,.005,.002)
add(patch(1,1,(u,v)=>[.232-.464*u,.778+v*.248,.628],(u,v)=>[.34+.53*u,.23+v*.52]),'edddff:dusk:unlit')
for(let i=-1;i<=1;i++)box('ae9089',.129*i,1.013,.671,.124,.009,.003,.001)
box(ink,0,1.062,.646,.064,.034,.043,.009)
cyl('695267:none:silk',0,1.062,.622,.012,.008,.012,18,[A,0,0])
cyl('232132',0,1.062,.617,.008,.004,.008,18,[A,0,0])
oval('8ffde0:none:emit',.021,1.064,.624,.004,.004,.003)
for(let i=0;i<2;i++)tube(i?ivory:'b59698',[[0,.884,.734],[.018,.815,.768],[.06,.733,.811],[.064,.714,.879],[.054,.544,.89],[-.12,.487,.77],[-.49,.37,.701]].map(([x,y,z])=>[x-i*.009,y,z]),.0045)
group('Keyboard')
const key='fff3ec:none:silk'
box('be8998',0,top+.009,.48,.336,.018,.114,.007)
box('efbec7',0,top+.018,.48,.337,.015,.113,.006)
for(let row=0;row<5;row++)for(let i=0;i<16;i++){
 if(row===0&&i>3&&i<11)continue
 let space=row===0&&i===3
 let x=(i+(space?3.5:0)-7.5)*.0203,z=.438+row*.021
 box((i===15||row===4||space)?'f2b7c5':key,x,.724,z,space?.16:.0187,.012,.0187,.003)
 if(!space)box('b48892',x,.7303,z+.003,.003,.0006,.002)
}
slab('af7c94:linen',.323,.697,.493,.188,.006,.215,.023)
oval('ffdfdb:none:silk',.32,.711,.479,.062,.049,.109)
oval(white,.32,.725,.493,.057,.026,.089)
oval(wine,.32,.739,.511,.006,.007,.021)
group('Stardust')
{
 const x=.253,z=.335
 cyl('936750:cork',x,top+.006,z,.063,.011)
 cyl('deb38f:cork',x,top+.012,z,.061,.006)
 const cup='985773:none:silk'
 lathe(cup,x,.709,z,[[0,0],[.029,0],[.036,.003],[.040,.01],[.045,.035],[.047,.09],[.0465,.098],[.045,.10],[.042,.099],[.042,.094],[.04,.032],[0,.02]],48)
 hoop(brass,x,.808,z,.045,.0016,[A,0,0])
 tube(cup,[[x+.04,.789,z],[x+.079,.788,z],[x+.077,.745,z],[x+.04,.73,z]],.007)
 star('ffdfaf:none:silk',x,.755,z+.045,.024,.0014,.49)
 const disk=new T.CircleGeometry(.042,56)
 add(disk,'ffffff:coffee',[x,.796,z],[-A,0,0])
}
group('Condenser')
{
 const x=-.152,y=.876,z=.196,pivot=[-.582,.749,.368],joint=[-.431,.833,.322],tip=[x-.055,y-.048,z]
 const champ='ffd499:none:gold',caseM='f8e4d1:none:silk'
 cyl(brass,pivot[0],top+.009,pivot[2],.04,.018)
 cyl(caseM,pivot[0],.731,pivot[2],.02,.055)
 for(let [a,b] of [[pivot,joint],[joint,tip]]){
   for(let s of [-1,1]){
    const offset=p=>[p[0],p[1]+s*.008,p[2]]
    rod(caseM,offset(a),offset(b),.0075,.0075,12)
    rod(brass,[a[0],a[1]+s*.009,a[2]+.007],[b[0],b[1]+s*.009,b[2]+.007],.002)
   }
 }
 for(let p of [pivot,joint,tip]){
  cyl(brass,...p,.021,.027,.021,24,[A,0,0])
  cyl(caseM,...p,.014,.031,.014,20,[A,0,0])
  cyl(champ,...p,.007,.037,.007,20,[A,0,0])
 }
 tube('b48070',[[x-.013,y-.074,z],[x-.044,y-.101,z],[x-.085,y-.072,z],joint,[-.594,.76,.361],[-.634,.71,.528],[-.62,.69,.913],[-.59,.31,.92],[-.54,.284,.716]],.0036,46)
 const at=(u,h,f)=>[x+(u*.974+h*.225)*.81,y+(h*.974-u*.225)*.81,z+f*.81]
 const rot=[0,0,-.227]
 lathe(champ,x,y,z,[[0,-.081],[.022,-.081],[.024,-.075],[.028,.009],[.026,.015],[0,.015]].map(p=>p.map(q=>q*.81)),40,rot)
 lathe('f9dcad:grille:silk',x,y,z,[[.026,.01],[.027,.024],[.027,.068],[.025,.085],[.019,.093],[.011,.096],[.0001,.097]].map(p=>p.map(q=>q*.81)),48,rot)
 for(let sign of [-1,1])rod(champ,at(0,.014,.027*sign),at(0,.087,.024*sign),.0015)
 for(let [h,r,d] of [[.014,.029,.008],[-.069,.025,.004],[-.081,.02,.009],[.018,.028,.002]])cyl(brass,...at(0,h,0),r*.81,d*.81,r*.81,44,rot)
 for(let h of [-.052,-.006]){
   tube(champ,Array.from({length:44},(_,i)=>at(cos(i/22*PI)*.051,h,sin(i/22*PI)*.051)),.0019,44,6,true)
 }
 for(let i=0;i<8;i++){
   const a=i*PI/4
   for(let s of [-1,1])rod(s>0?brass:'ffe2be',at(cos(a)*.051,-.052,sin(a)*.051),at(cos(a+s*PI/4)*.051,-.006,sin(a+s*PI/4)*.051),.0011,.0011,6)
   rod(champ,at(cos(a)*.027,-.034,sin(a)*.027),at(cos(a)*.051,-.03,sin(a)*.051),.002)
 }
 rod(champ,tip,at(-.047,-.03,0),.006)
 oval(wine,...at(0,-.022,.027),.007,.007,.002)
}
group('Shell chair')
const velvet='b78197:linen:silk',piping='ffdeb3:none:silk',rosewood='9d657d:linen'
cyl(ink,0,.336,0,.117,.061,.093,32)
cyl(brass,0,.207,0,.026,.25,.026,24)
cyl('ead2c6',0,.152,0,.038,.12,.041)
for(let i=0;i<5;i++){
 let a=tau*i/5+.24,x=.26*sin(a),z=.26*cos(a)
 tube('ebc1ae:none:silk',[[0,.127,0],[x*.42,.11,z*.42],[x,.079,z],[x,.056,z]],.016,12,9)
 rod(brass,[x,.056,z],[x,.033,z],.011)
 for(let s of [-1,1]){
  cyl(rubber,x+s*.013,.035,z,.029,.019,.029,20,[0,0,A])
  cyl('d7afa1',x+s*.023,.035,z,.02,.004,.02,20,[0,0,A])
 }
}
pillow(velvet,0,.395,.019,.485,.119,.427,[0,0,0],.53,.001,piping)
for(let s of [-1,1]){
 pillow(velvet,s*.239,.511,.022,.079,.226,.399,[.18,0,-s*.105],.65,.001,piping)
 tube(piping,[[s*.255,.475,.216],[s*.26,.569,.16],[s*.264,.61,.018],[s*.267,.632,-.101]],.003)
 rod(brass,[s*.242,.392,.12],[s*.254,.535,.16],.012)
}
// Shell wraps around her back. Keep the centre clear for her ponytail.
function arch(s,t,back=0){
 const a=tau*s,l=sp(cos(a),.68)*t,h=sp(sin(a),.71)*t
 return [(.26+.035*h)*l,.681+.272*h,-.236-.055*h+.114*l*l-back-.034*(t*t)]
}
for(let j of [0,1])add(patch(84,24,(s,t)=>arch(s,t,j*.053),(s,t)=>{let a=arch(s,t);return [a[0],a[1]]},j===0),j?rosewood:velvet)
add(patch(84,7,(s,t)=>arch(s,1+.032*sin(t*PI),t*.053),(s,t)=>[s*1.6,t*.06]),rosewood)
for(let r of [0,.042])tube(piping,Array.from({length:96},(_,i)=>arch(i/96,1.006,r)),.0042,96,7,true)
group('Side wall')
for(let i=0;i<3;i++){
 const z=-.981+i*.573
 box(oak,2.186,1.096,z,.467,2.191,.568,.008,[],.041,1)
 panel('f3ccab:oak',1.927,1.10,z,.05,2.116,.551,1)
 for(let s of [-1,1])panel(oak,1.9,1.10,z+.242*s,.014,2.046,.018,1)
 rod(brass,[1.865,.878,z+.174],[1.865,1.126,z+.174],.009)
 for(let v of [.888,1.116])rod(brass,[1.865,v,z+.174],[1.915,v,z+.174],.007)
}
box(light,2.172,2.2,-.407,.555,.054,1.756,.01,[],.036,2)
box(oak,2.181,.426,1.36,.46,.85,1.097,.008,[],.036,2)
box(light,2.171,.861,1.36,.508,.049,1.166,.013,[],.036,2)
for(let i=0;i<3;i++){
 panel('f2c6a4:oak',1.936,.187+.247*i,1.36,.035,.236,1.069,2)
 for(let s of [-1,1])oval(brass,1.909,.19+.247*i,1.36+s*.353,.04,.04,.04)
}
plant(2.144,.889,1.075,1.26,true)
budVase(2.14,.89,1.767)
rod(brass,[2.43,1.55,1.438],[2.22,1.55,1.438],.012)
oval('ffda9f:none:emit',2.207,1.425,1.438,.203,.224,.203)
cyl(brass,2.207,1.536,1.438,.053,.043,.049)
group('Front wall')
for(let i=0;i<3;i++){
 let x=.823+i*.49
 box(oak,x,1.43,2.371,.421,.593,.041,.007)
 box(white,x,1.43,2.349,.395,.567,.009)
 add(patch(1,1,(s,t)=>[x+.16-s*.32,1.18+t*.50,2.342],(s,t)=>[.07+i*.32+.197*s,.277+t*.484]),'e0c8d6:dusk:unlit')
}
plant(-1.4,.028,1.95,3.07)
finish()
