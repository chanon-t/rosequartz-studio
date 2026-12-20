import * as T from 'three'
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { Frame } from '../engine/types.ts'
import { BroadcastOrb, CLOSE_SHOT, DESK_SHOT } from './BroadcastOrb.ts'
import orbLighting from './orbLighting.json'
import bundledScene from './lavender.json'

/** The custom baked Lavender Hour format (`lavender-v1` scene runtime). */
export interface LavenderData {
  textures: Record<string, string>
  data: string
  groups: { prop: string; map?: string; fx: string; count: number; length: number }[]
}

/** Where the room's baked data comes from: the bundled copy or a registry asset version. */
export interface RoomSource {
  /** Stable identity; a different key means different room data. */
  key: string
  label: string
  load(): Promise<LavenderData>
}

/** Bundled copy, used by the Playground and the offline export. */
export const BUNDLED_ROOM: RoomSource = { key: 'bundled:lavender', label: 'Lavender Hour', load: async () => bundledScene as LavenderData }

/** Basic shape check for room data received from the asset registry. */
export function isLavenderData(x: unknown): x is LavenderData {
  if (!x || typeof x !== 'object') return false
  const o = x as Partial<LavenderData>
  return typeof o.data === 'string' && !!o.textures && typeof o.textures === 'object' && Array.isArray(o.groups) &&
    o.groups.every((g) => g && typeof g.prop === 'string' && typeof g.fx === 'string' && Number.isInteger(g.count) && Number.isInteger(g.length))
}

const retired = new Set(['Monitor', 'Keyboard', 'Condenser', 'Workstation'])

async function inflate(data: string) {
  const raw = atob(data)
  const compressed = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) compressed[i] = raw.charCodeAt(i)
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).arrayBuffer()
}

const repeats: Record<string, [number,number]> = {
  linen:[3.4,3.4], oak:[1.13,1.86], stitch:[4.2,4.2], paper:[.83,.83],
  cork:[1,1], grille:[3,2.6], weave:[3.5,3.5],
}

function material(fx:string, map?: T.Texture) {
  const metal = fx==='gold', satin = fx==='silk'
  const m = new T.MeshBasicMaterial({
    vertexColors:true, side:T.DoubleSide, ...(map ? {map} : {}),
    transparent:fx==='sheer', opacity:fx==='sheer'?.41:1, depthWrite:fx!=='sheer',
  })
  if(metal||satin){
    m.customProgramCacheKey=()=>fx
    m.onBeforeCompile = shader=>{
      shader.vertexShader='varying vec3 vN; varying vec3 vEye;\n'+shader.vertexShader.replace(
        '#include <project_vertex>', '#include <project_vertex>\nvN=normalMatrix*normal; vEye=-mvPosition.xyz;')
      shader.fragmentShader='varying vec3 vN; varying vec3 vEye;\n'+shader.fragmentShader.replace(
        '#include <opaque_fragment>',`
          vec3 n0=normalize(vN), eye=normalize(vEye);
          float fres=pow(clamp(1.0-abs(dot(n0,eye)),0.,1.),3.);
          vec3 r=reflect(-eye,n0);
          float glint=pow(max(0.,dot(r,normalize(vec3(-.51,.85,.46)))),33.);
          float band=pow(max(0.,1.-abs(dot(r,normalize(vec3(.89,.1,.45))))),9.);
          outgoingLight += vec3(1.,.76,.59)*(${metal?'0.45':'0.067'}*(glint+band)+fres*${metal?'0.27':'0.06'});
          #include <opaque_fragment>`)
    }
  }
  return m
}
export class Lavender {
  readonly root = new T.Group()
  key = ''
  private readonly orb = new BroadcastOrb()
  private shot = DESK_SHOT
  private props = new Map<string,T.Group>()
  private maps = new Map<string,T.Texture>()
  private prop(name:string){
    let g=this.props.get(name)
    if(!g){
      g=new T.Group()
      g.name=name
      this.props.set(name,g)
      this.root.add(g)
    }
    return g
  }
  static async create(source: RoomSource = BUNDLED_ROOM){
    const scene = await source.load()
    const room = new Lavender()
    room.root.add(room.orb.root)
    room.key = source.key
    room.root.name='Lavender Hour'
    try{ await room.read(scene) }
    catch(err){room.dispose();throw err}
    return room
  }
  private async read(scene: LavenderData){
    const loader = new T.TextureLoader()
    const used = new Set(scene.groups.filter(g => !retired.has(g.prop)).map(g => g.map))
    const decoding = Object.entries(scene.textures).map(async ([id,src])=>{
      if (!used.has(id)) return
      const map = await loader.loadAsync('data:image/webp;base64,'+src)
      map.colorSpace = T.SRGBColorSpace
      map.wrapS=T.RepeatWrapping
      if(id!=='dusk')map.wrapT=T.RepeatWrapping
      map.anisotropy=2
      map.repeat.set(...(repeats[id] ?? [1,1] as const))
      this.maps.set(id,map)
    })
    // Only v1's exact packed mesh order can use these baked colour deltas.
    // Both the registry and portable build ship this same immutable scene.
    const [buf, lighting] = await Promise.all([
      inflate(scene.data),
      scene.data === bundledScene.data ? inflate(orbLighting.data) : null,
      ...decoding,
    ])
    if (lighting) {
      const delta = new Uint8Array(lighting)
      let cursor = 0
      for (const [offset, count] of orbLighting.ranges as [number, number][]) {
        const colors = new Uint8Array(buf, offset, count)
        // Differences are packed modulo 256, matching Uint8Array addition.
        for (let i = 0; i < count; i++) colors[i] = colors[i]! + delta[cursor++]!
      }
    }
    let pos=0
    function take(bytes:number){pos+=bytes;return buf.slice(pos-bytes,pos)}
    for(const {prop,map,fx,count:n,length} of scene.groups){
      if (retired.has(prop)) {
        pos += 16 * n + 4 * length
        continue
      }
      const g=new T.BufferGeometry()
      const points=new Int16Array(take(n*6))
      g.setAttribute('position',new T.BufferAttribute(Float32Array.from(points,x=>x/(fx==='sky'?500:8000)),3))
      g.setAttribute('uv',new T.BufferAttribute(Float32Array.from(new Int16Array(take(n*4)),x=>x/4096),2))
      g.setAttribute('color',new T.BufferAttribute(Float32Array.from(new Uint8Array(take(n*3)),x=>(x/255)**2),3))
      g.setAttribute('normal',new T.BufferAttribute(new Int8Array(take(n*3)),3,true))
      const indices=new Uint32Array(take(length*4))
      g.setIndex(new T.BufferAttribute(n<65536?new Uint16Array(indices):indices,1))
      const obj=new T.Mesh(g,material(fx,map ? this.maps.get(map) : undefined))
      obj.matrixAutoUpdate=false
      this.prop(prop).add(obj)
    }
    if(pos!==buf.byteLength)throw new Error('Room data size mismatch')
    // Local halos and contact shadows have soft borders without a postprocessing pass.
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=128
    const ctx=canvas.getContext('2d')!
    const grad=ctx.createRadialGradient(64,64,0,64,64,64)
    for(const [u,a] of [[0,1],[.14,.84],[.48,.29],[.76,.056],[1,0]] as const)grad.addColorStop(u,'rgba(255,255,255,'+a+')')
    ctx.fillStyle=grad;ctx.fillRect(0,0,128,128)
    const glow=new T.CanvasTexture(canvas)
    this.maps.set('glow',glow)
    const halo=(name:string,x:number,y:number,z:number,w:number,h:number,power:number)=>{
      const s=new T.Sprite(new T.SpriteMaterial({map:glow,color:0xffad4d,transparent:true,opacity:power,blending:T.AdditiveBlending,depthWrite:false}))
      s.position.set(x,y,z);s.scale.set(w,h,1)
      this.prop(name).add(s)
    }
    halo('Luna',.722,1.211,-2.452,.70,.70,.54)
    for(const y of [.644,.976,1.42,1.75,2.08])halo('Bookcase',.782,y-.048,-2.39,1.01,.20,.175)
    halo('Side wall',2.07,1.425,.828,.58,.58,.35)
    const contact=(x:number,y:number,z:number,w:number,d:number,alpha:number)=>{
      const o=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map:glow,color:0x371d37,transparent:true,opacity:alpha,depthWrite:false}))
      o.rotation.x=-Math.PI/2
      o.position.set(x,y,z)
      this.prop('Contacts').add(o)
    }
    this.prop('Sky').position.y=5.32
    this.prop('Sky').scale.y=.883
    this.prop('Sky').rotation.y=-.039
    contact(0,.002,.075,1.19,.96,.45)
    contact(.147,.695,.299,.166,.16,.51)
    contact(0,.002,.31,.64,.42,.39)
    for(const i of [-1,1]){
      contact(i*.068,.002,.381,.139,.332,.73)
      contact(i*.026,.695,.296,.169,.134,.64)
    }
  }
  frame(c:T.PerspectiveCamera,k:OrbitControls,mode:Frame){
    const wide=mode==='body',face=mode==='face'
    // Cancel residual orbit inertia when a preset is explicitly chosen.
    const damping = k.enableDamping
    k.enableDamping=false
    k.update()
    k.enableDamping=damping
    k.minDistance=wide?.53:.22
    k.maxDistance=10
    this.shot = face ? CLOSE_SHOT : DESK_SHOT
    if(wide){
      k.target.set(.092,.834,-.462)
      c.position.set(2.52,1.714,3.406)
      c.fov=35.8
      c.position.sub(k.target).multiplyScalar(Math.max(1,1.39/c.aspect)).add(k.target)
    }else{
      k.target.copy(this.shot.target)
      c.position.copy(this.shot.eye)
      c.fov=this.shot.fov
    }
    c.updateProjectionMatrix()
    c.lookAt(k.target)
    k.update()
    this.update(c, k.enabled, 0)
  }
  update(c:T.PerspectiveCamera, observer:boolean, dt:number){
    const {x,y,z}=c.position
    const show=(names:string[],visible:boolean)=>{for(const name of names)this.props.get(name)!.visible=visible}
    show(['Ceiling'],y<2.71)
    show(['Front wall'],z<1.625)
    show(['Side wall'],x<1.88)
    show(['Left wall','Side window'],x> -1.772)
    show(['Back wall','Bay window','Pinboard','Entry'],z> -2.565)
    show(['Window garden'],x> -1.772 && z> -2.565)
    show(['Bookcase','Luna'],z> -2.58 || x>1.42 || x<.22)
    show(['Shell chair'],z>-.34 || Math.abs(x)>.29 || y>1.04)
    this.orb.update(c, this.shot, observer, dt)
    show(['Sky'],z> -2.565 && x> -1.772 && y<2.71)
  }
  dispose(){
    this.root.removeFromParent()
    this.root.traverse(obj=>{
      if(obj instanceof T.Mesh)obj.geometry.dispose()
      if(obj instanceof T.Mesh||obj instanceof T.Sprite)obj.material.dispose()
    })
    for(const m of this.maps.values())m.dispose()
    this.props.clear();this.maps.clear()
  }
}
