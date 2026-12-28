import * as T from "three";

type Triple = [number, number, number];
const tau = 2 * Math.PI,
  turns = 5.78,
  split = 0.4,
  wire = 0.055;
const limit = (x: number) => Math.max(0, Math.min(1, x));
const fade = (x: number) => limit(x) ** 2 * (3 - 2 * limit(x));
// Reduce the radius and close the pitch at the seats.
function path(t: number): Triple {
  const d = Math.min(t, turns - t),
    sg = t < turns * 0.5 ? -1 : 1;
  const r = 0.331 + 0.113 * fade((d - 0.24) / 0.96) + 0.014 * fade((d - 1.23) / 0.75);
  const a = (t - split) * tau + 0.8;
  const pitch =
    0.126 * d + 0.259 * (Math.max(0, d - 1.02) + Math.log1p(Math.exp(-Math.abs(d - 1.02) * 6)) / 6);
  const cap = (0.126 * turns) / 2 + 0.259 * (turns / 2 - 1.02);
  return [r * Math.sin(a), sg * (cap - pitch), r * Math.cos(a)];
}
const norm = (v: number[]): Triple => {
  const l = Math.hypot(...v);
  return v.map((q) => q / l) as Triple;
};
const cross = ([a, b, c]: Triple, [d, e, f]: Triple): Triple => [
  b * f - c * e,
  c * d - a * f,
  a * e - b * d,
];
function frame(t: number) {
  const p = path(t),
    q = path(t + 0.00005),
    v = path(t - 0.00005);
  const axis = norm(q.map((x, i) => x - v[i]!));
  const A = norm(cross([0, 1, 0], axis)),
    B = cross(axis, A);
  return { p, axis, A, B };
}
function fracture(x: number, y: number) {
  const k = 0.72 * x - 0.61 * y;
  const rough =
    0.025 * Math.sin(18 * x + 9 * y) +
    0.019 * Math.cos(27 * y + 2 * x) +
    0.012 * Math.sin(x * 40 + y * 12);
  return (
    0.3 * y -
    0.16 * x +
    0.095 * Math.sin(k * 5 + 0.12) +
    0.07 * Math.sin(x * 8 + 1.2 * y) +
    0.19 * Math.tanh((x + y * 0.68 + 0.17) * 30) +
    rough
  );
}
function coil(start: number, end: number, isLoose: boolean) {
  const geo = new T.BufferGeometry(),
    position: number[] = [],
    index: number[] = [],
    detail: number[] = [],
    coords: number[] = [];
  const N = 80,
    K = Math.ceil((end - start) * 112),
    broken = start === split || end === split;
  const point = (
    f: ReturnType<typeof frame>,
    x: number,
    y: number,
    z: number,
    t: number,
    type: number,
  ) => {
    for (let i = 0; i < 3; i++)
      position.push(f.p[i]! + wire * (x * f.A[i]! + y * f.B[i]! + z * f.axis[i]!));
    detail.push(t, type, broken ? Math.min(3, Math.abs(t - split) * 40) : 3);
    coords.push(x, y);
  };
  const stitch = (before: number, now: number) => {
    for (let i = 0; i < N; i++) {
      const p = before + i,
        q = now + i,
        p2 = before + ((i + 1) % N),
        q2 = now + ((i + 1) % N);
      index.push(p, p2, q2, p, q2, q);
    }
  };
  const rings: [number, number][] = [];
  for (let i = 0; i <= K; i++) rings.push([start + ((end - start) * i) / K, 1]);
  if (start === 0)
    rings.unshift([start - 0.0012, 0.92], [start - 0.001, 0.973], [start - 0.0005, 0.995]);
  if (end === turns) rings.push([end + 0.0005, 0.995], [end + 0.001, 0.973], [end + 0.0012, 0.92]);
  const edge = (t: number) => (broken ? Math.max(0, 1 - Math.abs(t - split) / 0.026) ** 1.15 : 0);
  for (const [j, [t, r]] of rings.entries()) {
    const f = frame(t);
    for (let i = 0; i < N; i++) {
      const a = (tau * i) / N,
        x = r * Math.cos(a),
        y = r * Math.sin(a);
      point(f, x, y, edge(t) * fracture(x, y), t, 0);
    }
    if (j) stitch((j - 1) * N, j * N);
  }
  for (const [t, r] of [rings[0]!, rings.at(-1)!]) {
    const f = frame(t),
      cut = t === split;
    let prev = 0;
    const pieces = cut ? 35 : 2;
    for (let j = 0; j <= pieces; j++) {
      const now = position.length / 3;
      for (let i = 0; i < N; i++) {
        const a = (tau * i) / N,
          x = ((r * j) / pieces) * Math.cos(a),
          y = ((r * j) / pieces) * Math.sin(a);
        point(f, x, y, cut ? fracture(x, y) : 0, t, cut ? 2 : 1);
      }
      if (j) stitch(prev, now);
      prev = now;
    }
  }
  geo.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  geo.setAttribute("detail", new T.Float32BufferAttribute(detail, 3));
  geo.setAttribute("coord", new T.Float32BufferAttribute(coords, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: `
 attribute vec3 detail;attribute vec2 coord;
 varying vec3 n,m,p;varying vec2 v;
 void main(){
  p=position;n=normalMatrix*normal;m=detail;v=coord;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`,
    fragmentShader: `
 varying vec3 n,m,p;varying vec2 v;
 float hash(vec2 st){
  vec3 a=fract(vec3(st.xyx)*vec3(.1031,.1030,.0973));
  a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);
 }
 float noise2d(vec2 st){
  vec2 i=floor(st),f=fract(st);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);
 }
 float spot(vec3 d,vec3 axis,float k){return pow(max(0.,dot(d,normalize(axis))),k);}
 float tape(float x,float offset,float width){return 1.-smoothstep(width-.0018,width+.0018,abs(x-offset));}
 void main(){
  vec3 N=normalize(n);if(N.z<0.)N=-N;
  vec3 R=reflect(vec3(0.,0.,-1.),N);
  float t=m.x;
  float high=spot(N,vec3(-.37,.85,.65),1.);
  float lit=spot(N,vec3(-.43,.58,.84),4.);
  float edge=pow(max(0.,1.-N.z),2.);
  float overhead=spot(R,vec3(-.38,.87,-.02),7.);
  float sheen=spot(R,vec3(-.63,.58,.45),16.);
  float right=spot(R,vec3(.86,.43,-.13),15.);
  float softbox=smoothstep(.54,.86,R.y)*smoothstep(-.19,.42,R.z)*(1.-smoothstep(.49,.94,R.x));
  float floorLight=spot(R,vec3(.18,-.9,-.44),6.);
  vec2 surface=vec2(t*36.,atan(v.y,v.x));
  float speck=hash(floor(surface*143.))-.5;
  float stain=noise2d(surface*8.);
  float fleck=noise2d(surface*38.);
  float ao=mix(.51,1.,smoothstep(.0,1.4,min(t,5.78-t))+(1.-smoothstep(.0,1.4,min(t,5.78-t)))*(.32+.68*smoothstep(-.86,.0,v.y)));
  float level=.073+.14*high+.053*lit+.096*edge+.28*sheen+.3*right+.12*floorLight+.225*overhead+.14*softbox;
  level+=.022*speck+.014*(fleck-.5)+.014*(stain-.5);
  vec3 col=vec3(.84,.93,1.04)*level;
  // Two small factory paint marks, placed identically on both springs.
  float ink=tape(t+stain*.003,2.277,.011)+tape(t+stain*.002,2.306,.009);
  ink*=1.-smoothstep(.5,.92,abs(v.y)+.18*fleck);
  if(v.x<0.)col=mix(col,vec3(.34,.61,.79)*(.62+high*.32+level*.34),min(ink,1.));
  float dmg=1.-smoothstep(.06,.37+stain*.36,m.z);
  if(m.y>1.5){
    float grit=hash(floor(v*94.));
    float crystal=noise2d(31.*v);
    float metal=.28+.35*max(0.,dot(N,normalize(vec3(-.5,.69,.75))))+.24*grit+.18*(crystal-.5)+.09*(noise2d(v*8.)-.5);
    metal+=.3*step(.76,crystal)-.2*step(crystal,.19);
    col=vec3(.94,.965,1.)*metal;
    float rust=smoothstep(.77,1.,length(v)+.26*noise2d(v*7.)-.11);
    col=mix(col,vec3(.53,.32,.19)*(.58+grit*.61),rust);
  }else if(m.y>.5){
    col=vec3(.155,.172,.19)*(.69+.72*high+.22*fleck);
  }else if(dmg>0.){
    float chip=smoothstep(.5,.61,dmg*(.59+.7*stain)+.31*fleck);
    col=mix(col,vec3(.57,.31,.15)*(.57+.39*fleck+.24*speck+.26*high),chip);
    if(m.z<.047+.07*stain)col=vec3(.72,.70,.68)*(.6+.36*speck+.29*lit);
  }
  if(m.y<1.5)col*=ao;
  gl_FragColor=vec4(col,1.);
 }`,
  });
  const mesh = new T.Mesh(geo, mat);
  if (isLoose) {
    mesh.rotation.set(0.06, -0.29, -0.06);
    mesh.position.set(-0.23, -0.042, 0.144);
  }
  return mesh;
}
export default function spring(broken: boolean) {
  const group = new T.Group();
  if (broken) group.add(coil(split, turns, false), coil(0, split, true));
  else group.add(coil(0, turns, false));
  return group;
}
