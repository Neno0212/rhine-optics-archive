import * as THREE from "three";
import { FROST_SPAN } from "./glass-reveal.ts";
import { PHOTO_WINDOW } from "./photo-window.ts";
import type { Visit } from "./visit";

type Graph = { frames: number[]; tracks: number[][]; code: string[]; ramps: string };
export type HeroData = { shell: Graph; rotors: Graph };
type Shader = Parameters<THREE.Material["onBeforeCompile"]>[0];

// Evaluate animated shell sockets at the shot time. The live viewer has no
// film clock, so use the held inspection lighting and the user's reveal front.
export class VisitHero {
  private readonly shell: Graph;
  private readonly values: Float32Array;
  private readonly inner: Graph;
  private readonly curves: THREE.DataTexture;
  private readonly ramps: THREE.DataTexture;
  private readonly opening = { value: 0 };
  private readonly rack?: Pick<Visit, "blendRack">;

  constructor(data: HeroData, rack?: Pick<Visit, "blendRack">) {
    this.rack = rack;
    this.shell = data.shell;
    this.inner = data.rotors;
    if (this.shell.code.length !== 11 || this.inner.code.length !== 55)
      throw Error("Unexpected Visit cassette materials");
    this.values = new Float32Array(this.shell.tracks.length);
    const { tracks, frames, ramps } = this.inner;
    const bytes = Uint8Array.from(atob(ramps), c => c.charCodeAt(0));
    this.ramps = new THREE.DataTexture(bytes, 256, bytes.length / 1024);
    this.ramps.minFilter = this.ramps.magFilter = THREE.LinearFilter;
    this.ramps.needsUpdate = true;
    // One row per animated socket. Interpolate explicitly, including on GPUs
    // without float texture filtering. One lookup pair per active control.
    this.curves = new THREE.DataTexture(new Float32Array(tracks.flat()), frames.length,
      tracks.length, THREE.RedFormat, THREE.FloatType);
    this.curves.needsUpdate = true;
    this.update(null);
  }

  update(frame: number | null) {
    this.opening.value = Number(frame !== null);
    const { frames, tracks } = this.shell;
    const t = THREE.MathUtils.clamp(((frame ?? 900) - frames[0]) / (frames[1] - frames[0]), 0, frames.length - 1);
    for (let i = 0; i < tracks.length; i++)
      this.values[i] = THREE.MathUtils.lerp(tracks[i][Math.floor(t)], tracks[i][Math.ceil(t)], t % 1);
  }

  private controls(shader: Shader) {
    shader.uniforms.heroControls = { value: this.values };
    return `
      uniform float heroControls[${this.values.length}];
      float heroKey(int i){return heroControls[i];}
      ${standard}
    `;
  }

  paper(shader: Shader) {
    shader.fragmentShader = this.controls(shader) + `
      vec4 paperLight(vec3 generated){${this.shell.code[4]}}
    ` + shader.fragmentShader.replace("#include <map_fragment>", `
      vec4 ink=texture2D(map,vMapUv);
      vec3 paper=paperLight(vec3(vMapUv,0.)).rgb;
      diffuseColor.rgb=heroLinear(mix(paper,ink.rgb,ink.a));
    `);
  }

  shellMaterial(shader: Shader, name: string, plate: THREE.Texture, assembly?: THREE.IUniform<number>) {
    const [veil, side, top, base, , tab, blade, bevel, reflected, pivot, resin] = this.shell.code;
    const lid = name === "Frosted_Polymer";
    const metal = name === "Titanium_Fasteners";
    const body = name === "Optical_Diffuser";
    const index = name === "Index_Inlay";
    Object.assign(shader.uniforms, {
      heroPlate: { value: plate }, opening: this.opening,
      assembled: assembly ?? { value: 1 },
    });
    shader.vertexShader = "varying vec3 localPoint,localEye; varying vec4 gateClip;\n" +
      shader.vertexShader.replace("#include <project_vertex>", `
        #include <project_vertex>
        localPoint=position;
        localEye=normalize((-mvPosition.xyz)*mat3(modelViewMatrix));
        gateClip=gl_Position;
      `);
    const header = this.controls(shader) + `
      uniform float opening,assembled;
      uniform sampler2D heroPlate;
      varying vec3 localPoint,localEye;
      varying vec4 gateClip;
      vec4 sideLight(vec3 generated){${side}}
      vec4 ridgeLight(){${top}}
      vec4 backing(){${base}}
      vec4 pressing(){${resin}}
      vec4 kraft(){${tab}}
      vec3 archiveTab(){
        // A single amber insert on the raised cassette. Match the die on
        // the front to the physical insert exposed along the upper edge.
        vec3 tint=mix(vec3(.64,.35,.083),vec3(.72,.46,.15),rhineTheme);
        vec3 idle=mix(kraft().rgb,vec3(.035,.046,.046),rhineTheme);
        return heroLinear(mix(tint,idle,rhineSubduedIndex));
      }
    ` + (lid ? `
      uniform sampler2D archivePrint;
      uniform bool resolvePrint;
      vec4 emulsion(vec3 generated,vec2 parallax,float clearAtPoint){${veil}}
      vec4 shutter(){${blade}}
      vec4 glint(){${bevel}}
      vec4 reflection(){${reflected}}
      vec4 pinLight(){${pivot}}
    ` : "");
    const program = lid ? front : metal ? fastener :
      body ? "lit=pressing().rgb;" : index ? "lit=heroLinear(kraft().rgb);" :
        "lit=heroLinear(jacket);";
    shader.fragmentShader = header + shader.fragmentShader.replace("#include <opaque_fragment>", `{
      vec3 g=clamp(vec3(localPoint.x*.2+.5,.5-localPoint.z/.46,localPoint.y/3.7),0.,1.);
      vec3 jacket=mix(sideLight(g).rgb,ridgeLight().rgb,step(.998,g.z));
      vec3 lit;
      ${program}
      // The timed opening still hands off under the original lift flare.
      float exposure=mix(1.,archiveQuality,opening);
      outgoingLight=mix(outgoingLight,lit,exposure*${lid ? "1." : "(1.-rhineTheme)"});
      ${index ? "if(opening<.5) outgoingLight=archiveTab();" : ""}
      ${lid || name === "Ivory_Edges" ? cutEdges : ""}
    }
    #include <opaque_fragment>`);
    this.rack?.blendRack(shader, name);
  }

  rotor(shader: Shader) {
    shader.uniforms.heroRamps = { value: this.ramps };
    shader.uniforms.heroCurves = { value: this.curves };
    shader.uniforms.heroShot = this.opening;
    const cases = this.inner.code.map((body, i) => `case ${i}: { ${body} }`).join("\n");
    return rotorFunctions + `
      vec4 layer(int part,vec3 generated,vec3 normalDir,vec3 objectPoint,float layerDepth){
        switch(part){
          ${cases}
          default: return vec4(0.);
        }
      }
      vec4 rotor(){
        vec3 normalDir=normalize(cross(dFdx(point),dFdy(point)));
        // The Blender drive is stowed flat. Use the 1025 pose for the
        // cinematic reveal and rotate its lighting with the interactive eye.
        phase=(1.-heroShot)*smoothstep(.42,.96,length(ray.xy));
        vec4 c=layer(int(pigment.x+.5),coord,normalDir,coord-.5,1.);
        c.rgb=mix(c.rgb,c.rgb*vec3(.59,.65,.73)+.018*c.a,night);
        return c*showReels;
      }
    `;
  }
  dispose() {
    this.ramps.dispose();
    this.curves.dispose();
  }
}

// Invert Three's output transform once, after the transparent emission stack.
// The backing and the two rotor batches share the linear transmission target.
const standard = `
vec3 inverseACES(vec3 color, float exposure, vec2 bounds){
  const mat3 before=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777);
  const mat3 after=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
  vec3 c=clamp(inverse(after)*color,bounds.x,bounds.y);
  vec3 a=1.-.983729*c,b=.0245786-.432951*c;
  return inverse(before)*((.6/exposure)*(-b+sqrt(b*b+4.*a*(.238081*c+.000090537)))/(2.*a));
}
vec3 heroLinear(vec3 color){
  return inverseACES(color,1.05,vec2(.002,.98));
}
`;

const fastener = `
  vec2 pin=localPoint.x>0.?vec2(2.38967,3.52648):vec2(-2.3345,.13994);
  vec2 drill=localPoint.x>0.?vec2(1543.6,40.7):vec2(39.,1018.);
  vec2 pixel=drill+(localPoint.xy-pin)*vec2(318.,-287.);
  lit=heroLinear(texture2D(heroPlate,vec2(0.,1.)+pixel/vec2(1584.,-1062.)).rgb);
  // A narrow highlight follows the turned face. Keep the recessed cross
  // and washer legible rather than letting the cover's haze wash them out.
  if(opening<.5) lit=mix(lit,outgoingLight,.19);
`;

// Long paths through the cut end absorb more light than a face-on sheet.
// Leave a narrow polished return where the cover meets the carrier.
const cutEdges = `
  if(opening<.5){
    float crown=smoothstep(.989,.997,g.z)*smoothstep(.06,.4,localEye.y);
    float spine=(1.-smoothstep(.002,.011,min(g.x,1.-g.x)))*smoothstep(.07,.5,abs(localEye.x));
    float edgeDepth=smoothstep(.05,.29,g.y)*(1.-smoothstep(.61,.82,g.y));
    vec3 day=mix(vec3(.68,.66,.62),vec3(.46,.435,.40),edgeDepth);
    vec3 night=mix(vec3(.064,.078,.083),vec3(.026,.036,.039),edgeDepth);
    vec3 shoulder=mix(day,night,rhineTheme);
    outgoingLight=mix(outgoingLight,heroLinear(shoulder),max(.82*crown,.72*spine));
  }
`;

const front = `
  vec2 uv=g.xz;
  vec2 q=vec2(1584.*uv.x,1062.-1062.*uv.y);
  float clear=glassRevealAtHeight(archiveClarity,vArchiveHeight);
  vec2 shift=(1.-opening)*localEye.xy*vec2(38.,-36.);
  vec4 frost=emulsion(vec3(uv.x,0.,uv.y*1062./1074.),shift,clear);
  vec2 pin=q.x>792.?vec2(1549.,49.8):vec2(52.43,1021.84);
  vec2 drill=q.x>792.?vec2(1543.6,40.7):vec2(39.,1018.);
  vec2 offset=(drill-pin)*(1.-smoothstep(32.,82.,distance(q,pin)));
  vec4 die=texture2D(heroPlate,uv+offset/vec2(1584.,-1062.));
  float tab=step(55.5,q.x)*step(q.x,135.7)*step(q.y,57.5);
  float vane=step(1050.,q.x)*step(898.,q.y)*step(q.x,1377.)*step(q.y,963.);
  vec3 resin=pressing().rgb;
  vec3 below=resin;
  vec3 transmitted=outgoingLight;
  #ifdef USE_TRANSMISSION
    vec2 screen=.5+.5*gateClip.xy/gateClip.w;
    // Resolve the real opaque print through the existing transmission
    // pyramid. The projected footprint follows zoom and the reveal front.
    float span=length(vArchiveProjectedAxis*transmissionSamplerSize)*${FROST_SPAN};
    float lod=log2(max(1.,span*(1.-clear)*assembled*(1.-opening)));
    transmitted=textureLod(transmissionSamplerMap,screen,lod).rgb;
    // Project onto the real diffuser, which sits at z=-.038. The shallow
    // lip around its perimeter changes the optical path continuously.
    vec2 hit=localPoint.xy-localEye.xy*((localPoint.z+.038)/max(.08,localEye.z));
    vec2 inset=vec2(2.4,1.735)-abs(hit-vec2(0.,1.86));
    vec2 through=smoothstep(vec2(.12),vec2(.29),inset);
    // The mounted paper screens the mechanism. Keep the actual rotors
    // visible during disassembly and the original film exposure.
    float mountedPrint=(1.-opening)*assembled;
    below=mix(resin,transmitted,through.x*through.y*(1.-mountedPrint));
    frost.rgb=mix(frost.rgb,vec3(heroKey(6),heroKey(7),heroKey(8))*frost.a,mountedPrint);
  #endif
  // Coverage comes only from the die paths. A bounding rectangle would
  // turn the space around and inside the vertical letters into opaque ink.
  // The animated die and physical index occupy slightly different slots.
  float mask=die.a*(1.-tab*(1.-opening));
  tab*=opening;
  vec3 stamp=mix(die.rgb,kraft().rgb,tab);
  float edge=1.-smoothstep(.3,.6,die.r);
  vec3 vent=mix(shutter().rgb,glint().rgb,edge);
  stamp=mix(stamp,vent,vane);
  // Carry the jacket's grazing light across the mould, without tinting
  // the ink or flattening the highlights on the inserted mechanism.
  vec2 border=min(uv,1.-uv)*vec2(5.,3.7);
  float roll=1.-smoothstep(0.,.55,min(border.x,border.y));
  float sheen=pow(max(0.,1.-abs(localEye.z)),2.);
  float wash=(.06+.13*roll+.27*sheen)*(1.-opening);
  below+=wash*(jacket-resin);
  vec3 printLayer=mix(below,stamp,max(mask,tab));
  vec3 sheet=frost.rgb+(1.-frost.a)*printLayer;
  sheet=mix(sheet,mix(reflection().rgb,pinLight().rgb,edge),vane*mask*frost.a);
  // At steep angles the edge and backing are separate physical surfaces.
  float face=smoothstep(.04,.2,abs(localEye.z));
  float frontFace=face*step(.19,localPoint.z);
  vec3 rim=mix(backing().rgb,jacket,step(-.17,localPoint.z));
  // Both faces of the detached lid look through the same sheet. Sampling
  // the opaque pass preserves the depth of the actual reels behind it.
  vec3 loose=mix(transmitted,outgoingLight,.13+.32*sheen);
  loose=mix(loose,heroLinear(stamp),max(mask,tab));
  loose=mix(loose,heroLinear(frost.rgb/max(frost.a,.001)),frost.a);
  vec3 mounted=mix(heroLinear(rim),heroLinear(sheet),frontFace);
  lit=mix(mix(heroLinear(rim),loose,face),mounted,assembled);
  // Visit only has a daylight master. Retain the site's smoked glass and
  // send the same die marks through the dark ink palette.
  float lettering=step(27.,q.x)*step(q.x,101.)*step(386.,q.y)*step(q.y,972.);
  vec3 nightInk=mix(vec3(.024,.032,.037),stamp,.063+.22*lettering);
  // Keep the studio reflection under the brightness of the ink in night mode.
  vec3 graphite=mix(vec3(.019,.027,.03),vec3(.043,.054,.059),g.z);
  vec3 gloss=.036*outgoingLight/(.16+outgoingLight);
  vec3 backingLight=mix(outgoingLight,graphite+gloss,frontFace*assembled*(1.-opening));
  vec3 smoked=mix(backingLight,nightInk,mix(face,frontFace,assembled)*mask*(1.-frost.a)*(1.-tab));
  lit=mix(lit,smoked,rhineTheme);

  if(opening<.5){
    // The recorded emulsion contains the reference reels. Replace only
    // the mounted photo area, leaving the die and loose shell independent.
    vec2 printHit=localPoint.xy-localEye.xy*((localPoint.z-${PHOTO_WINDOW.z})/max(.08,localEye.z));
    vec2 size=vec2(${PHOTO_WINDOW.width},${PHOTO_WINDOW.height});
    vec2 offsetOnPaper=printHit-vec2(${PHOTO_WINDOW.x},${PHOTO_WINDOW.y});
    vec2 overlap=.5*size-abs(offsetOnPaper);
    float paper=smoothstep(-.012,.012,min(overlap.x,overlap.y));
    vec3 haze=mix(vec3(.77,.75,.69),vec3(.080,.093,.098),rhineTheme);
    vec3 printColor=mix(transmitted,haze,(1.-clear)*mix(.17,.36,rhineTheme));
    // Economy settings use a quarter-size transmission buffer. Resolve
    // the cleared part from the same paper without raising the pass size.
    if(resolvePrint){
      vec3 focused=texture2D(archivePrint,.5+offsetOnPaper/size).rgb;
      printColor=mix(printColor,focused,smoothstep(.5,1.,clear));
    }
    // Keep the full black-to-white range on paper. Match the exposure
    // used by the outer ACES pass in both the archive and viewer.
    vec3 photo=inverseACES(printColor,mix(1.05,.98,rhineTheme),vec2(0.,1.));
    lit=mix(lit,photo,frontFace*assembled*paper);
    float cut=1.-smoothstep(.002,.025,min(border.x,border.y));
    vec3 edgeLight=mix(vec3(1.,.98,.95),vec3(.39,.46,.47),rhineTheme);
    lit=mix(lit,edgeLight,cut*(.14+.26*sheen));
    float insert=step(-2.284,localPoint.x)*step(localPoint.x,-2.034)*step(3.476,localPoint.y);
    lit=mix(lit,archiveTab(),insert*frontFace);
  }
`;

// Noise Texture uses a compact value-noise approximation. The number of
// octaves, roughness, remaining ramps and the softbox math come from Visit.
const rotorFunctions = `
uniform sampler2D heroRamps,heroCurves;
uniform float heroShot,night,showReels;
float phase;
float heroKey(int i){
  float f=phase*float(textureSize(heroCurves,0).x-1);
  return mix(texelFetch(heroCurves,ivec2(int(f),i),0).r,
    texelFetch(heroCurves,ivec2(int(ceil(f)),i),0).r,fract(f));
}
vec3 heroRamp(float id,float u){
  return textureLod(heroRamps,vec2((.5+255.*clamp(u,0.,1.))/256.,
    (id+.5)/float(textureSize(heroRamps,0).y)),0.).rgb;
}
float cloud(vec3 p){
  vec3 s=floor(p),v=fract(p);
  v=v*v*(3.-2.*v);
  float k=dot(s,vec3(1.,57.,113.));
  vec4 corners=k+vec4(0.,1.,57.,58.);
  vec4 a=mix(fract(sin(corners)*43758.5453),fract(sin(corners+113.)*43758.5453),v.z);
  return mix(mix(a.x,a.y,v.x),mix(a.z,a.w,v.x),v.y);
}
float heroNoise(vec3 v,float scale,float detail,float roughness){
  float w=1.,sum=0.,weight=0.;
  for(int j=0;j<6;j++){
    float a=w*clamp(detail+1.-float(j),0.,1.);
    sum+=a*cloud(v*scale);
    weight+=a;
    scale*=2.;
    w*=roughness;
    if(float(j)>=detail)break;
  }
  return sum/weight;
}
`;
