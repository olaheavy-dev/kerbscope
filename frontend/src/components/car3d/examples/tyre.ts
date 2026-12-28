import * as T from "three";

export default function tyre(worn: boolean) {
  const geo = new T.BufferGeometry(),
    pos: number[] = [],
    idx: number[] = [],
    props: number[] = [];
  const tau = Math.PI * 2,
    repeat = 60,
    pitch = tau / repeat,
    depth = worn ? 0.0054 : 0.027;
  const crown = (x: number) =>
    0.973 - 0.1 * x * x - 8.9 * Math.pow(Math.max(0, Math.abs(x) - 0.238), 2);
  function point(x: number, a: number, r: number, occlusion: number, kind: number, detail = 0) {
    pos.push(x, Math.sin(a) * r, Math.cos(a) * r);
    props.push(occlusion, kind, detail);
    return pos.length / 3 - 1;
  }
  function grid(W: number, H: number, V: (u: number, v: number, i: number, j: number) => void) {
    const b = pos.length / 3;
    for (let j = 0; j <= H; j++) {
      for (let i = 0; i <= W; i++) {
        V(i / W, j / H, i, j);
        if (i * j) {
          const m = b + j * (W + 1) + i;
          idx.push(m - W - 2, m - W - 1, m, m, m - 1, m - W - 2);
        }
      }
    }
  }
  // A hollow casing. The bead, rim guard and shoulder have distinct profiles.
  const wall: [number, number][] = [
    [0.289, 0.931],
    [0.297, 0.922],
    [0.3, 0.917],
    [0.303, 0.915],
    [0.305, 0.909],
    [0.304, 0.906],
    [0.308, 0.899],
    [0.315, 0.879],
    [0.321, 0.85],
    [0.325, 0.821],
    [0.326, 0.805],
    [0.325, 0.786],
    [0.323, 0.766],
    [0.319, 0.747],
    [0.313, 0.725],
    [0.305, 0.709],
    [0.302, 0.7],
    [0.303, 0.694],
    [0.308, 0.689],
    [0.308, 0.682],
    [0.303, 0.675],
    [0.292, 0.667],
    [0.281, 0.659],
    [0.269, 0.651],
    [0.263, 0.646],
    [0.26, 0.639],
    [0.258, 0.633],
    [0.251, 0.629],
    [0.238, 0.628],
    [0.232, 0.631],
    [0.228, 0.64],
    [0.227, 0.664],
    [0.232, 0.683],
    [0.245, 0.701],
    [0.267, 0.728],
    [0.282, 0.755],
    [0.294, 0.801],
    [0.293, 0.835],
    [0.288, 0.859],
    [0.275, 0.894],
    [0.254, 0.909],
    [0.224, 0.923],
    [0.17, 0.928],
    [0.08, 0.931],
    [0, 0.931],
  ];
  for (const s of [-1, 1]) {
    grid(wall.length - 1, 192, (_, t, i) => {
      const [x, r] = wall[i]!;
      point(s * x, t * tau, r, i >= 32 ? 0.36 : i >= 23 ? 0.61 : i >= 19 ? 0.8 : 1, 1);
    });
    for (const [x, r, w] of [
      [0.308, 0.899, 0.0028],
      [0.314, 0.88, 0.0013],
      [0.319, 0.747, 0.002],
      [0.314, 0.727, 0.0012],
      [0.302, 0.697, 0.0018],
      [0.325, 0.82, 0.0012],
    ] as const) {
      grid(5, 192, (u, v) =>
        point(
          s * (x + 0.0005 + w * Math.cos((u - 0.5) * 3.7)),
          tau * v,
          r + w * Math.sin((u - 0.5) * 3.7),
          0.9,
          1,
        ),
      );
    }
    // The six sidewall triangles locate the tread wear bars.
    for (let k = 0; k < 6; k++) {
      grid(4, 6, (u, v) =>
        point(
          s * (0.321 + (0.839 + v * 0.028 - 0.85) * -0.19 + 0.004),
          (k * tau) / 6 + (u - 0.5) * (0.034 - 0.033 * v),
          0.839 + 0.028 * v,
          1.12,
          1,
        ),
      );
    }
  }
  grid(56, 192, (u, v) => {
    const x = (u - 0.5) * 0.594;
    point(x, v * tau, crown(x), worn ? 0.56 : 0.21, 0);
  });
  // Build each tread block as a curved patch with bevelled shoulders.
  function rubber(path: [number, number, number, number][], oc: number, kind = 2) {
    const pieces = path.length - 1,
      bands = 4;
    grid(pieces, bands, (u, v, i) => {
      const [x, a, b, r] = path[i]!;
      point(x, a + (b - a) * v, r, oc, kind, u);
    });
    for (const side of [1, 2]) {
      grid(pieces, 3, (u, v, i, j) => {
        const [x, a, b, r] = path[i]!;
        const ang = (side === 1 ? a : b) + (side === 1 ? -1 : 1) * [0.0034, 0.0023, 0.0013, 0][j]!;
        point(
          x,
          ang,
          [crown(x) - 0.001, r - 0.003, r - 0.0007, r][j]!,
          [0.23, 0.69, 1.05, 1][j]!,
          kind,
          u,
        );
      });
    }
    for (const j of [0, pieces]) {
      const [x, a, b, r] = path[j]!;
      grid(bands, 3, (u, v, i, k) => {
        const X = x + (j ? 1 : -1) * [0.0033, 0.0022, 0.0014, 0][k]!;
        point(
          X,
          a + (b - a) * u,
          [crown(x) - 0.002, r - 0.003, r - 0.0008, r][k]!,
          [0.21, 0.68, 1.07, 1][k]!,
          kind,
          j ? 1 : 0,
        );
      });
    }
  }
  const rows: [number, number][] = [
    [-0.299, -0.183],
    [-0.154, -0.065],
    [-0.037, 0.037],
    [0.065, 0.154],
    [0.183, 0.299],
  ];
  const origin = [0.18, 0.56, 0.26, 0.72, 0.4];
  for (let row = 0; row < 5; row++) {
    const outer = row === 0 || row === 4,
      s = row < 2 ? -1 : 1;
    let [left, right] = rows[row]!;
    if (worn) {
      left -= 0.002;
      right += 0.002;
    }
    for (let k = 0; k < repeat; k++) {
      const phase = k + origin[row]!,
        bend = (v: number) => 0.045 * Math.sin(((v + row * 0.3) * Math.PI * 2) / 5);
      const path: [number, number, number, number][] = [];
      for (let i = 0; i <= 14; i++) {
        const u = i / 14,
          x = left + (right - left) * u,
          q = s === 1 ? u : 1 - u;
        const offs = outer
          ? 0.036 * (q - 0.64) ** 2 - 0.012 * q
          : row === 2
            ? 0.021 * u + 0.005 * Math.sin(5 * u)
            : 0.036 * q + 0.009 * Math.sin(q * 3.5);
        const gap = outer
          ? 0.0095 + 0.006 * q
          : row === 2
            ? 0.0035 + 0.002 * u
            : 0.004 + 0.009 * Math.pow(q, 4);
        const half = worn ? (outer ? 0.004 : 0.0019) : gap;
        const angle = pitch * phase + offs;
        const a = angle + pitch * bend(phase) + half,
          b = angle + pitch * (1 + bend(phase + 1)) - half;
        const R = crown(x) + depth * (outer ? 1 - 0.62 * q * q * q : 1);
        path.push([x, a, b, R]);
      }
      rubber(path, 1);
    }
  }
  // Identical rubber bridges, at precisely the same height on both tyres.
  for (const centre of [-0.1685, -0.051, 0.051, 0.1685]) {
    for (let k = 0; k < 6; k++) {
      const path: [number, number, number, number][] = [];
      for (let i = 0; i <= 4; i++) {
        const x = centre + 0.031 * (i / 4 - 0.5);
        path.push([x, (k * tau) / 6 - 0.015, (k * tau) / 6 + 0.015, crown(x) + 0.0054]);
      }
      rubber(path, worn ? 1 : 0.86, 3);
    }
  }
  geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute("finish", new T.Float32BufferAttribute(props, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { used: { value: worn ? 1 : 0 } },
    vertexShader: `attribute vec3 finish;varying vec3 p,n,style;
 void main(){p=position;n=normalMatrix*normal;style=finish;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
 uniform float used;
 varying vec3 p,n,style;
 float rand(vec2 st){vec3 a=fract(vec3(st.xyx)*vec3(.1031,.1030,.0973));a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
 float rugged(vec2 st){vec2 i=floor(st),f=fract(st);f=f*f*(3.-2.*f);return mix(mix(rand(i),rand(i+vec2(1.,0.)),f.x),mix(rand(i+vec2(0.,1.)),rand(i+vec2(1.)),f.x),f.y);}
 float sq(float n){return n*n;}
 float bump(float x,float a,float w){return exp(-sq((x-a)/w));}
 void main(){
  vec3 N=normalize(n); if(N.z<0.)N=-N;
  float r=length(p.yz),a=atan(p.y,p.z),x=abs(p.x),u=style.z;
  float grain=rand(floor(vec2((x+r*.3)*1570.,a*1400.)))-.5;
  vec2 st=vec2(x+r*.3,a);
  float grit=rugged(st*196.)-.5;
  float fleck=rugged(st*48.)-.5;
  float dust=rugged(st*vec2(27.,6.))-.5;
  float key=max(0.,dot(N,normalize(vec3(-.5,.75,.52))));
  float shine=max(0.,dot(N,normalize(vec3(-.64,.43,.62))));
  float sky=max(0.,dot(N,normalize(vec3(.12,.91,.4))));
  float side=max(0.,dot(N,normalize(vec3(.95,.25,.19))));
  float rim=pow(1.-N.z,3.);
  float panel=pow(max(0.,dot(N,normalize(vec3(.76,.49,.50)))),13.);
  float strip=pow(max(0.,dot(N,normalize(vec3(-.62,.59,.55)))),30.);
  float l=.067+.167*key+.138*pow(shine,10.)+.102*pow(sky,13.)+.092*side+.185*pow(side,18.)+.165*rim+.102*panel+.08*strip;
  l+=.033*grain+.014*grit+.012*dust;
  if(style.y==1.){
    float ribs=sin(a*615.+r*141.);
    if((r>.865&&r<.899)||(r>.731&&r<.765)) l+=.035*ribs;
    if(r>.78&&r<.842){
     float mark=fract(a*7.63944+.5);
     float band=smoothstep(.04,.13,mark)*(1.-smoothstep(.72,.8,mark));
     l+=band*(.011+.019*sin(a*325.+r*151.));
    }
    l+=.025*sin(r*1000.)*smoothstep(.78,.91,r);
    float zone=fract(a*.95493+.5);
    if(x>.299){
     if(r>.75&&r<.861){
      float sweep=fract(zone*34.-2.7*(r-.75));
      float taper=smoothstep(.75,.775,r)*(1.-smoothstep(.823,.861,r));
      float space=smoothstep(.065,.14,abs(zone-.5));
      l+=space*taper*(.061*bump(sweep,.21,.10)-.037*bump(sweep,.49,.12)+.01);
     }
     l+=.041*bump(r,.875,.003)-.05*bump(r,.873,.0015)+.035*bump(r,.736,.002)-.03*bump(r,.731,.0015);
     l+=.08*bump(r,.912,.007)+.06*bump(r,.685,.003);
     if(abs(zone-.5)<.024&&r>.842&&r<.867&&abs(zone-.5)<(.87-r)*.49) l+=.11;
    }
    l*=.91;
  }
  if(style.y>=2.){
    float height=r-(.973-.1*x*x-8.9*sq(max(0.,x-.238)));
    float top=smoothstep(.0,used>.5?.005:.023,height);
    float shoulder=step(.182,x);
    l+=top*(.018+.049*used+(.019+used*.032)*grit+(.013+used*.019)*fleck+.022*dust*used);
    l+=top*used*.026*(rugged(vec2(x*524.,a*9.))-.5);
    if(style.y>2.5){l+=.034+.025*top;}else{
      float row=x>.18?4.:x>.05?3.:2.;
      float q=p.x<-.04?1.-u:u;
      float s=fract(a*9.5492966-(row>3.?(p.x<0.?.18:.40):row>2.?(p.x<0.?.56:.72):.26));
      float trail=shoulder>.5?.46-.08*q+.08*sin(q*4.):row>2.?.39+.34*q:.30+.3*q;
      float slit=bump(s,trail,.019)*smoothstep(.06,.19,q)*(1.-smoothstep(.74,.94,q));
      float cut=bump(s,trail-.025,.018)*smoothstep(.06,.19,q)*(1.-smoothstep(.74,.94,q));
      l+=top*(.044*cut-.16*slit)*(1.-used*.92);
      l+=top*.045*(bump(u,.005,.022)+bump(u,.995,.022))*(1.-used*.7);
      if(used<.5)l-=.035*top*bump(u,.88,.012);
    }
  }
  vec3 col=vec3(.935,.964,1.)*l*style.x;
  if(used>.5&&style.y>1.5)col+=vec3(.018,.014,.007);
  gl_FragColor=vec4(max(vec3(.017),col),1.);
 }`,
  });
  return new T.Mesh(geo, mat);
}
