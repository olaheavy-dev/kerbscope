import * as T from "three";

function metal(kind: number, used: boolean) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { kind: { value: kind }, used: { value: used ? 1 : 0 } },
    vertexShader: `
varying vec3 p,n,up;
void main(){
p=position; n=normalMatrix*normal;up=normalMatrix*vec3(0.,0.,1.);
gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`,
    fragmentShader: `
varying vec3 p,n,up;
uniform float kind,used;
float h(vec2 st){vec3 a=fract(vec3(st.xyx)*vec3(.1031,.1030,.0973));a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float ridge(float v,float k){return exp(-v*v*k);}
void main(){
vec3 N=normalize(n);if(N.z<0.) N=-N;
float r=length(p.xy),a=atan(p.y,p.x);
float edge=abs(dot(N,up));
float grain=h(floor(p.xy*860.)+floor(p.zz*113.))-.5;
float line=h(vec2(floor(r*610.),1.))-.5;
float L=dot(N,normalize(vec3(-.49,.69,.64)));
float f=dot(N,normalize(vec3(.8,.05,.45)));
float t=a+.13+up.x*.57+up.y*.35;
float shade=.28+.35*max(L,0.)+.15*max(f,0.)+.10*N.y;
float shine=.16*ridge(L-.82,85.)+.26*ridge(f-.78,160.)+.21*ridge(N.y-.92,240.)+.19*ridge(N.x+.88,300.);
float brush=.13*cos(2.*t-.45)+.28*pow(abs(cos(t-.36)),14.)+.13*pow(abs(sin(t+.16)),20.)+.08*pow(abs(cos(t-1.05)),23.);
vec3 col=vec3(.94,.966,1.)*(shade+shine);
if(kind==0.){
  float band=.54+.13*L+.06*N.y+brush+line*.065+grain*.04;
  band-=.23*exp(-max(r-.536,0.)*25.);
  float age=.5+.3*sin(r*320.)+.15*sin(r*214.);
  float score=ridge(r-.658,9500.)+.85*ridge(r-.687,35000.)+.8*ridge(r-.754,17000.)+ridge(r-.854,8200.)+.8*ridge(r-.881,57000.)+.78*ridge(r-.92,17000.);
  if(used>.5){
    band=band*.91-.02+grain*.08+line*.12+.022*sin(146.*r)+.025*sin(444.*r)-.265*score;
    band+=.13*ridge(r-.644,56000.)+.18*ridge(r-.841,49000.)+.17*ridge(r-.766,62000.);
    band-=.25*ridge(r-.959,22000.);
  }
  col=mix(col*.72,vec3(.95,.971,1.)*band,smoothstep(.67,.99,edge));
  if(used>.5&&(r>.969||r<.554)){
    float patina=.48+grain*.26+.095*sin(a*34.+r*34.)+.12*sin(r*170.+sin(a*23.));
    col=mix(col,vec3(.94,.65,.43)*patina,.65);
  }
  if(edge<.45)col*=.65+.25*N.y;
}else if(kind==1.){
  col=vec3(.91,.95,1.)*(.79*shade+shine+.05*grain);
  if(edge>.99)col=vec3(.89,.93,1.)*(.52+.1*L+brush*.54+.071*line+.048*grain);
  if(abs(p.z)<.105&&edge<.95)col*=.43;
}else if(kind==2.){
  col*=.74+.045*grain;
  if(r<.45)col*=.45;
  col*=.6+.4*smoothstep(.08,.215,abs(p.z));
}else{
  col*=.27+.42*smoothstep(.87,1.,length(p.xy));
}
gl_FragColor=vec4(clamp(col,.035,1.),1.);
}`,
  });
}
// Turn a cross section about the axle. Local z is the disc axis.
function turnProfile(coords: number[][]) {
  const geo = new T.LatheGeometry(
    coords.map(([r, z]) => new T.Vector2(r, z)),
    192,
  );
  geo.rotateX(Math.PI / 2);
  return geo;
}
export default function disc(used: boolean) {
  const root = new T.Group();
  const add = (g: T.BufferGeometry, m: T.Material) => {
    const mesh = new T.Mesh(g, m);
    root.add(mesh);
    return mesh;
  };
  const face = metal(0, used),
    hat = metal(1, false),
    bell = metal(2, false),
    vent = metal(3, false);
  const cuts = used
    ? [
        [0.561, 0.098],
        [0.576, 0.092],
        [0.635, 0.092],
        [0.648, 0.091],
        [0.657, 0.085],
        [0.664, 0.091],
        [0.678, 0.092],
        [0.686, 0.089],
        [0.694, 0.092],
        [0.741, 0.092],
        [0.753, 0.087],
        [0.766, 0.092],
        [0.838, 0.092],
        [0.852, 0.084],
        [0.866, 0.092],
        [0.88, 0.089],
        [0.885, 0.092],
        [0.912, 0.092],
        [0.92, 0.087],
        [0.929, 0.092],
        [0.953, 0.092],
        [0.96, 0.095],
        [0.966, 0.106],
        [0.974, 0.108],
      ]
    : [];
  const section = [
    [0.54, 0.042],
    [0.54, 0.098],
    [0.549, 0.107],
    ...cuts,
    [0.992, 0.107],
    [1, 0.099],
    [1, 0.049],
    [0.994, 0.042],
    [0.54, 0.042],
  ];
  for (const sign of [1, -1]) add(turnProfile(section.map(([r, z]) => [r!, z! * sign])), face);
  const vane = new T.BoxGeometry(0.413, 0.029, 0.089);
  vane.translate(0.767, 0, 0);
  for (let j = 0; j < 48; j++) add(vane, vent).rotation.z = (j * Math.PI) / 24;
  add(
    turnProfile([
      [0.45, 0.215],
      [0.45, 0.14],
      [0.46, 0.117],
      [0.488, 0.103],
      [0.544, 0.103],
      [0.55, 0.095],
      [0.55, -0.096],
      [0.533, -0.102],
      [0.495, -0.102],
      [0.493, 0.048],
      [0.41, 0.081],
      [0.395, 0.111],
      [0.395, 0.214],
      [0.45, 0.215],
    ]),
    bell,
  );
  const circle = (p: T.Path, x: number, y: number, r: number, cw: boolean) =>
    p.absarc(x, y, r, 0, Math.PI * 2, cw);
  const shape = new T.Shape();
  circle(shape, 0, 0, 0.449, false);
  function hole(x: number, y: number, r: number) {
    const path = new T.Path();
    circle(path, x, y, r, true);
    shape.holes.push(path);
  }
  hole(0, 0, 0.181);
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * Math.PI) / 5 + 0.31;
    hole(0.325 * Math.cos(a), 0.325 * Math.sin(a), 0.054);
  }
  hole(0.327 * Math.cos(0.94), 0.327 * Math.sin(0.94), 0.023);
  const cap = new T.ExtrudeGeometry(shape, {
    depth: 0.083,
    curveSegments: 48,
    bevelSegments: 3,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelEnabled: true,
  });
  cap.translate(0, 0, -0.0415);
  add(cap, hat).position.z = 0.25;
  return root;
}
