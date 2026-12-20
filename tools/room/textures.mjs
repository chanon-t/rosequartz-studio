import {execFileSync} from 'node:child_process'
import {T,sin,cos,PI,pow,sqrt,abs,tau,max,min,exp,rnd} from './kit.mjs'
const table=Array.from({length:65536},()=>rnd()-.5),f=x=>x-Math.floor(x),ease=x=>x*x*(3-2*x)
function tex(x,y,w,h){
 x*=w;y*=h
 let i=Math.floor(x),j=Math.floor(y),a=ease(f(x)),b=ease(f(y))
 const at=(u,v)=>table[(((u+w*20)%w)*337+((v+h*20)%h)*7919)&65535]
 return ((1-a)*at(i,j)+a*at(i+1,j))*(1-b)+((1-a)*at(i,j+1)+a*at(i+1,j+1))*b
}
function make(name,w,h,fn,q=90){
 let data=Buffer.alloc(w*h*3),i=0
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const c=fn(x/w,y/h,x,y)
  for(const v of typeof c==='number'?[c,c,c]:c)data[i++]=max(0,min(255,Math.round(v)))
 }
 execFileSync('convert',['-size',w+'x'+h,'-depth','8','rgb:-','-quality',String(q),name+'.webp'],{input:data,maxBuffer:1e7})
}
make('oak',1024,1024,(u,v)=>{
 let g=v+.026*tex(u,v,4,6)+.012*tex(u,v,3,12)+.002*tex(u,v,7,25)+.00065*tex(u,v,13,55)
 let n=tex(u,g,3,60),fine=tex(u,g,17,440)
 let l=230+26*n+18*tex(u,g,4,22)+17*tex(u,g,10,170)+25*fine+11*(rnd()-.5)
 l-=20*pow(.5+.5*sin(tau*(g*86+tex(u,g,4,45))),9)
 l-=52*pow(max(0,tex(u,g,88,520)*2),7)
 return [l,l-3,l-5]
})
make('linen',512,512,(u,v,x,y)=>214+13*cos(tau*128*u)*cos(tau*128*v)+11*sin(tau*(u*125-v*3))+26*tex(u,v,120,117)+22*(rnd()-.5)+15*tex(u,v,31,39),96)
make('stitch',512,512,(u,v)=>{
 let a=f(16*u)-.5,b=f(24*v+abs(a)*.95)
 return 156+60*pow(max(0,1-4*a*a),.32)+28*sin(b*PI)-22*pow(abs(cos(b*PI)),6)+11*cos(tau*4*b)+28*(rnd()-.5)
},95)
make('weave',512,512,(u,v)=>{
 const a=u*12,b=v*24
 return 148+53*pow(sin(PI*f(b)),.45)+41*sin(PI*f(a+.5*(Math.floor(b)%2)))+6*cos(b*8*PI)+27*(rnd()-.5)
})
make('rug',768,768,(u,v)=>{
 const x=u-.5,y=v-.5,a=Math.atan2(y,x),r=Math.hypot(x,y),dr=r*88+.055*tex(u,v,48,48)
 return 192+31*pow(sin(PI*f(dr)),.4)+13*sin(a*Math.round(925*r)+tau*abs(f(dr)-.5))+21*tex(u,v,138,138)+38*(rnd()-.5)
},94)
make('cork',512,512,(u,v)=>209+58*tex(u,v,124,124)+61*tex(u,v,256,256)+60*(rnd()-.5)+27*tex(u,v,34,31))
make('grille',256,256,(u,v)=>{
 let x=f(u*24+Math.floor(v*24)*.5)-.5,y=f(v*24)-.5
 return Math.hypot(x,y)<.31?57:196+49*sin(tau*y)+12*cos(tau*x)
})
make('paper',512,512,(u,v)=>236+13*(rnd()-.5)+8*tex(u,v,43,47)+7*tex(u,v,9,9))
make('leaf',128,256,(u,v)=>{
 const x=abs(u-.5)*2,r=f(v*8-x*.52)
 let l=173+24*tex(u,v,14,12)+37*pow(abs(2*r-1),12)+56*exp(-x*25)+55*x*x+12*rnd()
 return [l,l,l*.89]
})
make('coffee',256,256,(u,v)=>{
 let x=(u-.5)*2,y=(v-.5)*2,r=Math.hypot(x,y),a=Math.atan2(x,y)
 let streak=sin((r+.034*sin(5*a+r*12))*33),heart=pow(x*x+y*y-.255,3)-x*x*pow(-y,3)*.22
 if(heart<.007&&heart>-.012||r<.31)return [255,237+8*streak,201+19*streak]
 return [206+23*streak,133+28*streak,74+23*streak]
})
