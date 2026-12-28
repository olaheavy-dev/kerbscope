import * as T from "three";

type Ring = [radius: number, z: number, shade?: number, tear?: number];
const TAU = Math.PI * 2;
function finish(kind: number) {
  return new T.ShaderMaterial({
    uniforms: { kind: { value: kind } },
    side: T.DoubleSide,
    vertexShader: `
  attribute vec2 detail;
  varying vec2 d;
  varying vec3 p,n,axis;
  void main(){
   d=detail;p=position;n=normalMatrix*normal;axis=normalMatrix*vec3(0.,0.,1.);
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`,
    fragmentShader: `
 uniform float kind;
 varying vec2 d;
 varying vec3 p,n,axis;
 float hash(vec2 u){vec3 a=fract(u.xyx*vec3(.1031,.1030,.0973));a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
 float uneven(vec2 u){
  vec2 i=floor(u),f=fract(u);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);
 }
 float strip(float v,float centre,float width){float k=(v-centre)/width;return exp(-k*k);}
 float beam(vec3 n,vec3 vec,float fall){return pow(max(dot(n,normalize(vec)),0.),fall);}
 void main(){
  vec3 N=normalize(n);if(N.z<0.)N=-N;
  vec3 R=reflect(vec3(0.,0.,-1.),N);
  float r=length(p.xy),a=atan(p.y,p.x),z=abs(p.z);
  vec2 st=kind==0.?p.xy:vec2(a*r,p.z+.25*r);
  float fleck=hash(floor(st*1200.))-.5;
  float grit=uneven(st*320.)-.5;
  float band=uneven(st*77.)-.5;
  float dust=uneven(st*13.)-.5;
  float key=beam(N,vec3(-.6,.79,.6),1.);
  float cool=beam(N,vec3(.69,.35,.8),1.);
  float rim=pow(1.-N.z,3.);
  float lamp=beam(R,vec3(-.48,.68,.53),12.);
  float back=beam(R,vec3(.86,.38,-.44),13.);
  float top=beam(R,vec3(.28,.94,-.55),7.);
  float edge=abs(dot(N,axis));
  vec3 col;
  if(kind==0.){
   float L=.075+.144*key+.055*cool+.098*lamp+.093*top+.089*back+.068*rim;
   L+=.042*fleck+.046*grit+.027*band+.013*dust;
   L+=.012*sin(640.*r)*smoothstep(.66,.74,r);
   L+=.042*smoothstep(.0,.36,d.y);
   float scar=clamp(d.y,0.,1.);
   L*=d.x;
   col=mix(vec3(.91,.958,1.04),vec3(.96,.956,.98),scar)*L;
   col+=vec3(.08)*scar*(band+fleck)*d.x;
  }else{
   float ring=hash(vec2(floor(r*845.),1.))-.5;
   float thread=hash(vec2(floor(p.z*694.),34.))-.5;
   float theta=a+.27+axis.x*.3;
   float radial=.55+.14*cos(2.*theta)+.28*pow(abs(cos(theta-.36)),12.)+.17*pow(abs(sin(theta+.12)),16.);
   float side=.32+.245*N.y+.079*N.z+.185*cool+.066*key;
   side+=.17*strip(N.y,.77,.098)+.26*strip(N.y,.24,.14)-.18*strip(N.y,-.22,.20)+.14*strip(N.y,-.73,.13);
   side+=.10*lamp+.16*back+.16*top+.057*rim;
   side-=.12*strip(N.y,.52,.17);
   side=side>.76?.76+.19*(1.-exp(-4.*(side-.76))):side;
   float L=mix(side,radial+.10*key+.055*ring,smoothstep(.95,.997,edge));
   L+=.071*fleck+.042*grit+.019*band+.012*dust+.044*thread*(1.-edge);
   L+=.12*strip(edge,.78,.12);
   if(kind==2.) L*=.97+.015*sin(a*270.);
   col=mix(vec3(.92,.954,1.),vec3(1.,.974,.91),.27+band*.24)*L*d.x;
  }
  gl_FragColor=vec4(max(vec3(.017),col),1.);
 }`,
  });
}

function revolved(material: T.Material, steps: number, profile: (angle: number) => Ring[]) {
  const g = new T.BufferGeometry(),
    p: number[] = [],
    d: number[] = [],
    indices: number[] = [];
  for (let s = 0; s <= steps; s++) {
    const a = TAU * (s / steps - 0.25),
      rows = profile(a),
      L = rows.length;
    for (let i = 0; i < L; i++) {
      const [r, z, ao = 1, tear = 0] = rows[i]!;
      p.push(r * Math.cos(a), r * Math.sin(a), z);
      d.push(ao, tear);
      if (s * i) {
        const n = s * L + i;
        indices.push(n - L - 1, n - L, n, n, n - 1, n - L - 1);
      }
    }
  }
  g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  g.setAttribute("detail", new T.Float32BufferAttribute(d, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return new T.Mesh(g, material);
}
function shell(group: T.Group, material: T.Material, profile: Ring[]) {
  const mirrored: Ring[] = profile
    .slice(0, -1)
    .reverse()
    .map(([r, z, ao]) => [r, -z, ao]);
  group.add(
    revolved(material, 256, () => [
      ...profile,
      ...mirrored,
      [profile[0]![0], 0, 0.22],
      profile[0]!,
    ]),
  );
}
function smooth(t: number) {
  t = Math.min(1, Math.max(0, t));
  return t * t * (3 - 2 * t);
}
export default function bush(torn: boolean) {
  const group = new T.Group(),
    rubber = finish(0),
    outer = finish(1),
    inner = finish(2);
  // Folded outer shell and chamfered bolt sleeve.
  shell(group, outer, [
    [0.919, 0.53, 0.21],
    [0.919, 0.601, 0.59],
    [0.921, 0.611, 0.95],
    [0.929, 0.62, 1.1],
    [0.939, 0.62],
    [0.975, 0.62],
    [0.981, 0.619],
    [0.998, 0.599],
    [1, 0.593],
    [1, 0.582],
    [1, 0.556],
    [0.998, 0.553, 0.82],
    [1, 0.55],
    [1, 0.544],
    [0.999, 0.542],
    [1, 0.538],
    [1, 0.49],
    [1, 0.45],
    [1, 0.37],
    [1, 0.29],
    [1, 0.2],
    [1, 0.1],
    [1, 0],
  ]);
  shell(group, inner, [
    [0.157, 0.0, 0.12],
    [0.157, 0.57, 0.21],
    [0.157, 0.724, 0.4],
    [0.157, 0.798, 0.58],
    [0.157, 0.811, 0.81],
    [0.166, 0.821, 1.14],
    [0.171, 0.823],
    [0.245, 0.823],
    [0.253, 0.82],
    [0.266, 0.807],
    [0.267, 0.802],
    [0.267, 0.797],
    [0.267, 0.76, 0.94],
    [0.267, 0.713, 0.83],
    [0.267, 0.678, 0.54],
    [0.267, 0.6, 0.39],
    [0.267, 0.0, 0.22],
  ]);
  for (const side of [1, -1]) {
    group.add(
      revolved(rubber, side === 1 && torn ? 680 : 224, (a) => {
        const broken = torn && side === 1;
        const mask = broken ? smooth((a + 0.38) / 0.87) * smooth((2.65 - a) / 1.55) : 0;
        const m = mask ** 0.75;
        const jag =
          0.024 * Math.sin(9 * a + 0.6) +
          0.009 * Math.sin(a * 36) +
          0.004 * Math.sin(91 * a) +
          0.0035 * Math.sin(186 * a);
        const mid = 0.58 + m * (0.033 * Math.cos(3 * a) + jag) + 0.04 * Math.sin(a * 2) * m;
        const gap =
          m *
          (0.055 + 0.011 * Math.cos(16 * a) + 0.006 * Math.sin(46 * a) + 0.004 * Math.sin(255 * a));
        const A = Math.max(0.482, mid - gap - 0.004),
          B = Math.min(0.72, mid + gap + 0.004),
          H = m * (0.06 + 0.012 * Math.cos(28 * a));
        const rows: Ring[] = [
          [0.26, 0.596, 0.36],
          [0.266, 0.662, 0.41],
          [0.272, 0.674, 0.57],
          [0.286, 0.678, 0.85],
          [0.301, 0.675, 0.94],
          [0.312, 0.669, 0.94],
          [0.321, 0.658, 0.92],
          [0.336, 0.629, 0.92],
          [0.351, 0.61, 0.94],
          [0.372, 0.595, 0.96],
          [0.388, 0.586],
          [0.403, 0.581],
          [0.428, 0.577],
          [0.451, 0.575],
          [0.46, 0.575],
          [A - 0.019, 0.575 + H * 0.34, 1, m * 0.25],
          [A - 0.006, 0.575 + H * 0.41, 1, m * 0.55],
          [A - 0.002, 0.575 + H * 0.34, 1 - 0.2 * m, m],
          [A + 0.001, 0.575 - H * 0.08, 1 - 0.5 * m, m],
          [A + gap * 0.29 + 0.003, 0.575 - H * 1.32, 1 - 0.86 * m, m],
          [(A + B) / 2, 0.575 - H * 2.68, 1 - 0.982 * m, m],
          [B - gap * 0.27 - 0.003, 0.575 - H * 1.28, 1 - 0.88 * m, m],
          [B - 0.002, 0.575 + H * 0.22, 1 - 0.64 * m, m],
          [B + 0.001, 0.575 + H * 0.75, 1 - 0.3 * m, m],
          [B + 0.005, 0.575 + H * 0.88, 1.03, m],
          [B + 0.013, 0.575 + H * 0.7, 1, m * 0.61],
          [B + 0.032, 0.575 + H * 0.35, 1, m * 0.24],
          [0.754, 0.575],
          [0.774, 0.576],
          [0.78, 0.578],
          [0.784, 0.58],
          [0.789, 0.577],
          [0.792, 0.575],
          [0.814, 0.575],
          [0.832, 0.571, 0.91],
          [0.849, 0.559, 0.83],
          [0.862, 0.54, 0.71],
          [0.872, 0.534, 0.6],
          [0.884, 0.534, 0.61],
          [0.894, 0.542, 0.66],
          [0.905, 0.56, 0.7],
          [0.915, 0.571, 0.62],
          [0.921, 0.576, 0.56],
          [0.924, 0.577, 0.51],
        ];
        return rows.map(([radius, z, ao, tear]) => [radius, z * side, ao, tear]);
      }),
    );
  }
  return group;
}
