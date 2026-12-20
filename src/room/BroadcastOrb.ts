import * as T from 'three'

/** Shot presets in metres. Room observes the Desk setup from outside. */
export const DESK_SHOT = {
  eye: new T.Vector3(0, 1.061, 1.021),
  target: new T.Vector3(0, .926, .095),
  fov: 48.1,
}
export const CLOSE_SHOT = {
  eye: new T.Vector3(0, 1.095, .589),
  target: new T.Vector3(0, 1.087, .095),
  fov: 40,
}

const RADIUS = .068
const FACE = new T.Vector3(0, 1.07, .095)

// Two turned profiles, in millimetres along the optical axis. The glass faces
// the host. A tiny luminous tally on the side identifies the active camera.
function turned(profile: [number, number][]) {
  const points = profile.map(([r, z]) => new T.Vector2(r * .001, z * .001))
  return new T.LatheGeometry(points, 64).rotateX(Math.PI / 2)
}

function surface(body: string) {
  // The room has baked lighting. Keep the pearl and glass reflections in that
  // same space, independent of the brightness/angle controls for the avatar.
  return new T.ShaderMaterial({
    vertexShader: `
      varying vec3 vLocal, vNormal, vView;
      void main() {
        vLocal = position / ${RADIUS.toFixed(3)};
        vNormal = mat3(modelMatrix) * normal;
        vec4 world = modelMatrix * vec4(position, 1.);
        vView = cameraPosition - world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      varying vec3 vLocal, vNormal, vView;
      void main() {
        vec3 n = normalize(vNormal);
        vec3 eye = normalize(vView);
        vec3 ref = reflect(-eye, n);
        float rim = pow(1. - clamp(dot(n,eye),0.,1.), 3.);
        float key = max(dot(n,normalize(vec3(.42,.86,.34))),0.);
        float gleam = pow(max(0.,dot(ref,normalize(vec3(.44,.8,.24)))),38.);
        vec3 color;
        ${body}
        gl_FragColor = vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  })
}

function shell() {
  const profile: [number, number][] = [[0, -68], [9, -67.4], [17, -65.84]]
  for (let i = 0; i <= 36; i++) {
    const angle = T.MathUtils.lerp(-1.2, 1.02, i / 36)
    profile.push([68 * Math.cos(angle), 68 * Math.sin(angle)])
  }
  profile.push([34.4, 58.5], [32.5, 58.8], [31, 58], [30, 55], [0, 55])
  return new T.Mesh(turned(profile), surface(`
    float skylight = max(-n.x, 0.);
    color = mix(vec3(.30,.19,.35), vec3(.75,.60,.81), smoothstep(-.9,.78,n.y));
    color += vec3(.39,.27,.17)*key + vec3(.12,.14,.26)*skylight;
    color += vec3(.6,.5,.47)*gleam + vec3(.23,.13,.31)*rim;
    // A hairline joint between the ceramic halves with a bevel catching light.
    float seam = vLocal.y + .025;
    float aa = max(fwidth(seam), .001);
    float line = 1. - smoothstep(.006,.006+aa,abs(seam));
    color *= 1. - line * .62 * min(1., .022/aa);
    color += .16 * (1.-smoothstep(.002,.002+aa,abs(seam-.014))) * min(1., .012/aa);
    // Inlaid light around the lens shoulder, visible from the side as well.
    float edge = abs(vLocal.z - .806);
    float width = max(fwidth(vLocal.z), .001);
    color *= 1. - .43*(1.-smoothstep(.032,.032+width,edge));
    color += vec3(.44,.22,.86)*(1.-smoothstep(.012,.012+width,edge));
    // A smoked status inset keeps the camera readable in the wide Room shot,
    // where the optics face away from the observer. A four-point tally echoes
    // the little star on the cup. The housing stays spherical.
    vec2 p = vLocal.zy + vec2(.085,.025);
    float d = length(p);
    float feather = max(fwidth(d),.003);
    if (vLocal.x < -.82) {
      float frame = 1.-smoothstep(.323,.323+feather,d);
      vec3 inset = mix(vec3(.04,.018,.075), vec3(.18,.105,.23), smoothstep(-.16,.25,p.y));
      inset += vec3(.13,.07,.22)*exp(-12.*d);
      inset += vec3(.55,.26,.79)*(1.-smoothstep(.012,.012+feather,abs(d-.272)));
      vec2 a = sqrt(abs(p)*vec2(1.25,1.));
      inset += vec3(.91,.65,1.)*(1.-smoothstep(.34,.36+feather,a.x+a.y));
      color = mix(color, inset, frame);
    }
  `))
}

function optic() {
  return new T.Mesh(turned([
    [31.6, 54], [32, 57], [31.8, 58.4], [30.9, 59.3],
    [28.8, 59.3], [27.5, 58.8], [26, 57], [24, 56],
    [22, 56.2], [18, 57.2], [12, 58.2], [6, 58.8], [0, 59],
  ]), surface(`
    float r = length(vLocal.xy) * (68./32.);
    float aa = max(fwidth(r),.001);
    float ring = 1. - smoothstep(.025,.025+aa,abs(r-.905));
    float iris = exp(-80.*pow(abs(r-.46),2.));
    color = vec3(.012,.008,.034) + iris * vec3(.06,.025,.13);
    color += vec3(.07,.035,.09) * smoothstep(.57,.78,r);
    color += vec3(.22,.10,.44) * exp(-14.*abs(r-.90));
    color += vec3(.65,.34,1.) * ring * min(1., .08/aa);
    color += vec3(.27,.16,.21)*smoothstep(.945,.99,r);
    // Cool window reflections on curved glass, warm specular at the bezel.
    float windowLight = pow(max(0.,dot(ref,normalize(vec3(-.72,.39,-.62)))),16.);
    color += vec3(.19,.19,.34)*windowLight + rim*vec3(.09,.05,.14) + gleam*.8;
    float highlight = distance(vLocal.xy,vec2(.093,.105));
    color += vec3(.84,.75,1.) * (1.-smoothstep(.018,.036+.3*aa,highlight));
  `))
}

export class BroadcastOrb {
  readonly root = new T.Group()
  private elapsed = 0
  private readonly toOrb = new T.Vector3()
  private readonly toHost = new T.Vector3()

  constructor() {
    this.root.name = 'Broadcast Orb'
    this.root.add(shell(), optic())
    this.root.visible = false
  }

  update(camera: T.PerspectiveCamera, shot: typeof DESK_SHOT, observer: boolean, dt: number) {
    const orb = this.root
    orb.visible = false
    if (!observer) return
    this.elapsed += dt
    // The physical prop sits over the desk. The program camera retains its
    // original framing and can see through the housing.
    orb.position.lerpVectors(FACE, shot.eye, .72)
    // Stabilised shot: only the external model floats, never the program image.
    orb.position.y += .008 * Math.sin(this.elapsed * 1.52)
    orb.lookAt(FACE)

    // Hide the housing when orbiting through it or looking through it at Airina.
    const distance = this.toOrb.subVectors(orb.position, camera.position).length()
    if (distance < RADIUS + .05) return
    this.toHost.subVectors(FACE, camera.position)
    const along = this.toOrb.dot(this.toHost) / this.toHost.lengthSq()
    if (along > 0 && along < 1 && this.toOrb.addScaledVector(this.toHost, -along).length() < RADIUS + .085) return
    orb.visible = true
  }
}
