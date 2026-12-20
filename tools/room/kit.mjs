import {MeshoptSimplifier as simplify} from 'meshoptimizer'
await simplify.ready
import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import {writeOrbLighting} from './orbLighting.mjs'
import {gzipSync} from 'node:zlib'
export {T}
export const {sin,cos,PI,sqrt,abs,pow,exp,min,max}=Math, tau=2*PI
export const vec=(...a)=>new T.Vector3(...a)
export const rnd=T.MathUtils.seededRandom
rnd(2719)
let current='Room'
export function group(id){current=id}
let geom=new Map()
export function add(g,mat,pos=[0,0,0],rot=[0,0,0],scale=[1,1,1]){
 if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i))
 if(!g.attributes.normal)g.computeVertexNormals()
 g.scale(...scale)
 if(rot.isQuaternion)g.applyQuaternion(rot)
 else if(rot.length) g.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...rot)))
 g.translate(...pos)
 const [hex,map='none',fx='matte']=mat.split(':')
 let color=new T.Color('#'+hex)
 const n=g.attributes.position.count,c=new Float32Array(n*3)
 for(let i=0;i<n;i++)color.toArray(c,3*i)
 g.setAttribute('color',new T.BufferAttribute(c,3))
 const id=current+'|'+map+'|'+fx
 if(!geom.has(id))geom.set(id,[])
 geom.get(id).push(g)
 return g
}
export function patch(n,m,fn,uv=(s,t)=>[s,t],flip=false){
 const p=[],f=[],u=[]
 for(let j=0;j<=m;j++) for(let i=0;i<=n;i++){
   const s=i/n,t=j/m,a=i+(n+1)*j,b=a+n+1
   p.push(...fn(s,t,i,j));u.push(...uv(s,t))
   if(i<n&&j<m) f.push(...(flip?[a,b,a+1,b,b+1,a+1]:[a,a+1,b,b,a+1,b+1]))
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(p,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(u,2))
 g.setIndex(f);g.computeVertexNormals()
 return g
}
export function box(mat,x,y,z,w,h,d,r=0,rot=[0,0,0],step=.044,dir=0){
 const size=[w,h,d],half=size.map(t=>t/2)
 r=min(r,...half.map(t=>t*.96))
 const edges=half.map(l=>{
 const count=max(1,Math.ceil(2*(l-r)/step)),ar=Array.from({length:count+1},(_,i)=>(2*i/count-1)*(l-r))
 if(r) {ar.unshift(-l);ar.push(l)}
 return ar
 })
 const a=rnd()*1.55,b=rnd()*1.4
 const g=[]
 for(let k=0;k<3;k++)for(let sign of [-1,1]){
 const q=(k+1)%3,l=(k+2)%3
 let lines=patch(edges[q].length-1,edges[l].length-1,(s,t,i,j)=>{
 let p=[];p[k]=sign*half[k];p[q]=edges[q][i];p[l]=edges[l][j]
 const base=p.map((v,i)=>T.MathUtils.clamp(v,r-half[i],half[i]-r))
 const n=vec(...p).sub(vec(...base)).normalize()
 return vec(...base).addScaledVector(n,r).toArray()
 },(s,t)=>[s,t],sign<0)
 const {position:p,normal:N,uv}=lines.attributes
 for(let i=0;i<p.count;i++){
 const v=[p.getX(i),p.getY(i),p.getZ(i)]
 if(r){const normal=vec(...v.map((e,t)=>e-T.MathUtils.clamp(e,r-half[t],half[t]-r))).normalize()
 if(normal.lengthSq()>.9)N.setXYZ(i,...normal.toArray())}
 let u=dir===k?q:dir,vv=3-k-u
 uv.setXY(i,v[u]+a,v[vv]+b)
 }
 g.push(lines)
 }
 return add(mergeGeometries(g),mat,[x,y,z],rot)
}
export function oval(mat,x,y,z,w,h,d,rot=[0,0,0],n=24,m=16){
 return add(new T.SphereGeometry(1,n,m),mat,[x,y,z],rot,[w/2,h/2,d/2])
}
export function cyl(mat,x,y,z,r,h,rb=r,n=32,rot=[0,0,0],seg=1){
 return add(new T.CylinderGeometry(r,rb,h,n,seg),mat,[x,y,z],rot)
}
export function rod(mat,a,b,r,r2=r,n=12){
 const v=vec(...b).sub(vec(...a)),p=vec(...a).lerp(vec(...b),.5)
 return cyl(mat,...p.toArray(),r2,v.length(),r,n,new T.Quaternion().setFromUnitVectors(vec(0,1,0),v.normalize()),Math.ceil(v.length()/.06))
}
export function tube(mat,path,r,n=24,m=8,closed=false){
 return add(new T.TubeGeometry(new T.CatmullRomCurve3(path.map(p=>vec(...p)),closed),n,r,m,closed),mat)
}
export function hoop(mat,x,y,z,r,th,rot=[0,0,0],n=48){
 return add(new T.TorusGeometry(r,th,8,n),mat,[x,y,z],rot)
}
export function lathe(mat,x,y,z,pts,n=40,rot=[0,0,0]){
 return add(new T.LatheGeometry(pts.map(p=>new T.Vector2(...p)),n),mat,[x,y,z],rot)
}
export function shape(mat,x,y,z,path,h=.01,bev=.002,rot=[0,0,0]){
 const g=new T.ExtrudeGeometry(path,{depth:h,bevelEnabled:bev>0,bevelSegments:3,steps:1,bevelSize:bev,bevelThickness:bev,curveSegments:36})
 return add(g,mat,[x,y,z],rot)
}
export function star(mat,x,y,z,r,d=.005,q=.45,rot=[0,0,0]){
 let s=new T.Shape()
 for(let j=0;j<10;j++){let a=j*PI/5,h=r*(j%2?q:1);s[j?'lineTo':'moveTo'](sin(a)*h,cos(a)*h)}
 s.closePath()
 return shape(mat,x,y,z,s,d,r*.038,rot)
}
export function finish(){
 const orb=process.argv.includes('--orb-lighting')
 const groups=[],vv=[],ff=[];let count=0,tri=0
 for(let [id,s] of geom){
   const [prop,map,fx]=id.split('|')
   const g=mergeGeometries(s)
   // Everything is transformed before baking. Lights and shadows use the same coordinates as the viewer.
   if(!['Condenser','Writing desk','Workstation','Stardust','Monitor','Keyboard','Shell chair','Sky'].includes(prop))
      g.translate(0,0,-.61)
   if(prop==='Bookcase'||prop==='Luna')g.translate(-.097,0,0)
   if(prop==='Pinboard')g.scale(.78,.78,1).translate(.006,.439,0)
   if(prop==='Stardust')g.scale(.657,.657,.657).translate(.147-.253*.657,.694*(1-.657),.299-.335*.657)
   if(prop==='Monitor')g.translate(-.078,-.018,.048)
   if(prop==='Keyboard')g.translate(0,0,.022)
   if(prop==='Mochi')g.translate(.274,0,.11)
   const {position:p,normal:n,uv:u,color:c}=g.attributes
   const flat=new Float32Array(p.count*9)
   for(let i=0;i<p.count;i++){flat.set([p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i),c.getX(i),c.getY(i),c.getZ(i)],i*9)}
   vv.push(Buffer.from(flat.buffer))
   const removed=orb && ['Monitor','Keyboard','Condenser','Workstation'].includes(prop)
   if(!removed && !['emit','sheer','halo','sky','unlit','glass'].includes(fx)){
     ff.push(Buffer.from(Uint32Array.from(g.index.array,a=>a+count).buffer))
     tri+=g.index.count/3
   }
   groups.push({prop,map,fx,g,count:p.count,length:g.index.count,start:count})
   count+=p.count
 }
 console.log(groups.length,'draws',count,'vertices',tri,'triangles')
 fs.writeFileSync('raw',Buffer.concat([Buffer.from(new Uint32Array([count,tri]).buffer),...vv,...ff]))
 execFileSync('./light',orb?['--orb-lighting']:[],{stdio:'inherit'})
 const rgb=fs.readFileSync('lit')
 if(orb)return writeOrbLighting(groups,rgb)
 const data=[]
 let packedTris=0
 for(const batch of groups){
  const {g,fx,count,start,prop}=batch
  const {position:p,normal:n,uv,color:c}=g.attributes
  const arr=new Int16Array(3*count),v=new Int16Array(2*count),cl=new Uint8Array(3*count),nm=new Int8Array(3*count)
  for(let i=0;i<count;i++){
    for(let k=0;k<3;k++){
     const q=i*3+k
     arr[q]=Math.round(p.array[q]*(fx==='sky'?500:8000))
     nm[q]=Math.round(n.array[q]*127)
     let l=rgb[start*3+q]/255
     if(['emit','sky','unlit','halo'].includes(fx))l=Math.sqrt(c.array[q])
     cl[q]=Math.round(l*255)
    }
    v[i*2]=Math.round(uv.getX(i)*4096);v[i*2+1]=Math.round(uv.getY(i)*4096)
  }
  // Optimise after ray tracing, using vertex lighting and directions as
  // attributes so light falloff survives simplification on planar surfaces.
  let indices=Uint32Array.from(g.index.array)
  if(indices.length>540 && fx!=='sky' && fx!=='sheer'){
    const attrs=new Float32Array(count*6)
    for(let i=0;i<count;i++)for(let j=0;j<3;j++){
      attrs[i*6+j]=cl[i*3+j]/255
      attrs[i*6+j+3]=nm[i*3+j]/127
    }
    const detail=['Condenser','Stardust','Pinboard','Mochi','Keyboard','Luna'].includes(prop)
    const rate=detail?.59:.19
    const error=detail?.00057:.0028
    ;[indices]=simplify.simplifyWithAttributes(indices,p.array,3,attrs,6,[.038,.053,.035,.004,.004,.004],null,Math.floor(indices.length*rate/3)*3,error,['ErrorAbsolute'])
  }
  const [remap,size]=simplify.compactMesh(indices)
  batch.count=size
  batch.length=indices.length
  packedTris+=indices.length/3
  for(const src of [arr,v,cl,nm]){
    const stride=src.length/count,dst=new src.constructor(size*stride)
    for(let i=0;i<count;i++)if(remap[i]<size)for(let j=0;j<stride;j++)dst[remap[i]*stride+j]=src[i*stride+j]
    data.push(Buffer.from(dst.buffer))
  }
  data.push(Buffer.from(indices.buffer,indices.byteOffset,indices.byteLength))
 }
 const textures={}
 for(let {map} of groups)if(map!=='none'&&!textures[map])textures[map]=fs.readFileSync(map+'.webp').toString('base64')
 const file={textures,groups:groups.map(({g,...rest})=>rest),data:gzipSync(Buffer.concat(data),{level:6}).toString('base64')}
 fs.writeFileSync('../../src/room/lavender.json',JSON.stringify(file))
 console.log('packed',file.data.length,'triangles',packedTris)
}
