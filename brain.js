const vertexSource = `
attribute vec3 position;
attribute vec3 normal;
uniform vec2 rotation;
uniform vec2 frame;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec3 vPosition;

vec3 turn(vec3 p) {
  float cy = cos(rotation.x), sy = sin(rotation.x);
  float cx = cos(rotation.y), sx = sin(rotation.y);
  vec3 q = vec3(cy * p.x + sy * p.z, p.y, -sy * p.x + cy * p.z);
  return vec3(q.x, cx * q.y - sx * q.z, sx * q.y + cx * q.z);
}
void main() {
  vWorld = position;
  vPosition = turn(position);
  vNormal = turn(normal);
  float distance = 4.5 - vPosition.z;
  gl_Position = vec4(vPosition.x * frame.x * 4.5, vPosition.y * frame.y * 4.5, distance - 3.5, distance);
}`;

const fragmentSource = `
precision mediump float;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec3 vPosition;
uniform vec3 activity;
uniform float emphasis;

void main() {
  vec3 n = normalize(vNormal);
  vec3 eye = normalize(vec3(0.0, 0.0, 4.5) - vPosition);
  vec3 key = normalize(vec3(-0.48, 0.70, 0.7));
  vec3 fill = normalize(vec3(0.55, -0.2, 0.7));
  float fresnel = pow(1.0 - max(dot(eye, n), 0.0), 2.6);
  float sky = max(dot(key, n), 0.0);
  float violet = max(dot(fill, n), 0.0);
  float gloss = pow(max(dot(n, normalize(key + eye)), 0.0), 38.0);
  float reflected = pow(max(dot(n, normalize(fill + eye)), 0.0), 20.0);
  float band = pow(1.0 - abs(dot(n, normalize(vec3(-.22, 1.0, -.2))) - .58), 12.0);
  vec3 color = vec3(.035,.046,.105) + sky * vec3(.060,.104,.190)
    + fresnel * mix(vec3(.27,.39,.63),vec3(.44,.32,.64),violet)
    + gloss * vec3(.71,.81,1.0) + reflected * vec3(.35,.22,.51)
    + band * vec3(.095,.115,.22);
  float glow = exp(-7.5 * dot(vWorld - activity, vWorld - activity)) * emphasis;
  gl_FragColor = vec4(min(color + glow * vec3(.36,.20,.56), 1.0), 1.0);
}`;

function makeProgram(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader));
    }
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  return program;
}

const cross = ([ax, ay, az], [bx, by, bz]) => [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
const subtract = (a, b) => a.map((value, index) => value - b[index]);

function buildLobe(center, radii, kind, phase = 0) {
  const longitudes = 144, latitudes = 84;
  const data = [], indices = [];

  function position(u, v) {
    const x = Math.cos(u) * Math.sin(v);
    const y = Math.cos(v);
    const z = Math.sin(u) * Math.sin(v);
    let folds = 0;
    if (kind === "cortex") {
      const bend = Math.sin(5.5 * x - 4.2 * y + 5.5 * z + phase);
      const crease = Math.sin(15 * y + 4.8 * x + 2.7 * bend + 2.3 * Math.sin(4.1 * z + 4.3 * x));
      const secondary = Math.sin(19 * z - 9 * x + 7 * y + 2.8 * bend);
      folds = .045 * crease - .046 * Math.pow(Math.max(0, -crease), 5) + .019 * secondary;
    } else if (kind === "cerebellum") {
      folds = .028 * Math.sin(24 * y + 4 * x * x + 2.3 * z + 1.5 * Math.sin(4 * z));
    }
    return [
      center[0] + radii[0] * x * (1 + folds) + (kind === "cortex" ? .14 * y : 0),
      center[1] + radii[1] * y * (1 + folds) + (kind === "cortex" ? .09 * Math.sin(x * 2.4) : 0),
      center[2] + radii[2] * z * (1 + folds),
    ];
  }

  for (let j = 0; j <= latitudes; j++) {
    const v = Math.min(Math.PI - .0001, Math.max(.0001, j / latitudes * Math.PI));
    for (let i = 0; i <= longitudes; i++) {
      const u = i / longitudes * Math.PI * 2;
      const p = position(u, v);
      const du = subtract(position(u + .001, v), position(u - .001, v));
      const dv = subtract(position(u, v + .001), position(u, v - .001));
      const n = cross(du, dv);
      const length = Math.hypot(...n) || 1;
      data.push(...p, ...n.map(value => value / length));
      if (i === longitudes || j === latitudes) continue;
      const a = j * (longitudes + 1) + i;
      const b = a + longitudes + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  return { data: new Float32Array(data), indices: new Uint16Array(indices) };
}

export function createBrain(canvas) {
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true });
  if (!gl) return null;
  const program = makeProgram(gl);
  gl.useProgram(program);
  const position = gl.getAttribLocation(program, "position");
  const normal = gl.getAttribLocation(program, "normal");
  const uniforms = Object.fromEntries(["rotation", "frame", "activity", "emphasis"].map(
    name => [name, gl.getUniformLocation(program, name)],
  ));

  const meshes = [
    buildLobe([-.10,.24,-.32], [1.66,.95,.64], "cortex", 1),
    buildLobe([-.16,.19,.28], [1.68,.98,.76], "cortex"),
    buildLobe([.82,-.55,.03], [.68,.44,.67], "cerebellum"),
    buildLobe([.37,-.78,-.05], [.23,.56,.23], "stem"),
  ].map(({data, indices}) => {
    const vertices = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const elements = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    return {vertices, elements, count: indices.length};
  });

  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0,0,0,0);
  return (width, height, scale, yaw, pitch, activity, selected) => {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.75);
    const w = Math.max(1, Math.round(width * ratio));
    const h = Math.max(1, Math.round(height * ratio));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(uniforms.rotation, yaw, pitch);
    gl.uniform2f(uniforms.frame, 2 * scale / width, 2 * scale / height);
    gl.uniform3fv(uniforms.activity, activity);
    gl.uniform1f(uniforms.emphasis, selected ? 1 : 0);
    for (const mesh of meshes) {
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vertices);
      gl.enableVertexAttribArray(position);
      gl.enableVertexAttribArray(normal);
      gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 24, 0);
      gl.vertexAttribPointer(normal, 3, gl.FLOAT, false, 24, 12);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.elements);
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
    }
  };
}
