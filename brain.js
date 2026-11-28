const vertexSource = `
attribute vec3 position;
attribute vec3 normal;
attribute vec2 texCoord;
uniform vec2 rotation;
uniform vec2 frame;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec3 vPosition;
varying vec2 vUv;

vec3 turn(vec3 p) {
  float cy = cos(rotation.x), sy = sin(rotation.x);
  float cx = cos(rotation.y), sx = sin(rotation.y);
  vec3 q = vec3(cy * p.x + sy * p.z, p.y, -sy * p.x + cy * p.z);
  return vec3(q.x, cx * q.y - sx * q.z, sx * q.y + cx * q.z);
}
void main() {
  vUv = texCoord;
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
varying vec2 vUv;
uniform vec3 activity;
uniform float emphasis;
uniform sampler2D surfaceNormal;

void main() {
  vec3 n = normalize(vNormal);
#ifdef NORMAL_DETAIL
  vec3 dx = dFdx(vPosition), dy = dFdy(vPosition);
  vec2 ux = dFdx(vUv), uy = dFdy(vUv);
  vec3 t = cross(dy, n) * ux.x + cross(n, dx) * uy.x;
  vec3 b = cross(dy, n) * ux.y + cross(n, dx) * uy.y;
  float scale = inversesqrt(max(max(dot(t,t), dot(b,b)), 0.00000001));
  vec3 detail = texture2D(surfaceNormal, vUv).rgb * 2.0 - 1.0;
  n = normalize(n * max(detail.z, .2) + (t * detail.x + b * detail.y) * scale * .82);
#endif
  vec3 eye = normalize(vec3(0.0, 0.0, 4.5) - vPosition);
  vec3 key = normalize(vec3(-0.48, 0.70, 0.7));
  vec3 fill = normalize(vec3(0.55, -0.2, 0.7));
  float fresnel = pow(1.0 - max(dot(eye, n), 0.0), 2.6);
  float sky = max(dot(key, n), 0.0);
  float violet = max(dot(fill, n), 0.0);
  float gloss = pow(max(dot(n, normalize(key + eye)), 0.0), 28.0);
  float reflected = pow(max(dot(n, normalize(fill + eye)), 0.0), 20.0);
  float band = pow(1.0 - abs(dot(n, normalize(vec3(-.22, 1.0, -.2))) - .58), 12.0);
  vec3 color = vec3(.049,.060,.118) + sky * vec3(.060,.104,.190)
    + fresnel * mix(vec3(.25,.35,.54),vec3(.39,.27,.57),violet)
    + gloss * vec3(.52,.63,.78) + reflected * vec3(.35,.22,.51)
    + band * vec3(.095,.115,.22);
  float glow = exp(-7.5 * dot(vWorld - activity, vWorld - activity)) * emphasis;
  gl_FragColor = vec4(min(color + glow * vec3(.36,.20,.56), 1.0), 1.0);
}`;

function makeProgram(gl, detail) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, (detail ? "#extension GL_OES_standard_derivatives : enable\n#define NORMAL_DETAIL\n" : "") + fragmentSource]]) {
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

async function loadMesh() {
  const response = await fetch(new URL("./assets/brain-mesh.bin", import.meta.url));
  if (!response.ok) throw new Error("Maillage du cerveau indisponible");
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength < 12) throw new Error("En-tête du maillage incomplet");
  const view = new DataView(bytes);
  const vertices = view.getUint32(4, true);
  const indexCount = view.getUint32(8, true);
  if (view.getUint32(0, false) !== 0x5a423032 ||
      vertices === 0 || vertices > 65535 || indexCount === 0 || indexCount % 3 ||
      bytes.byteLength !== 12 + vertices * 16 + indexCount * 2) {
    throw new Error("Format du maillage invalide");
  }
  const data = new Float32Array(vertices * 8);
  for (let i = 0; i < data.length; i++) {
    const channel = i % 8;
    const offset = 12 + i * 2;
    data[i] = channel < 6 ? view.getInt16(offset, true) / (channel < 3 ? 14000 : 32767)
      : view.getUint16(offset, true) / 65535;
  }
  const indices = new Uint16Array(indexCount);
  for (let i = 0; i < indices.length; i++) {
    indices[i] = view.getUint16(12 + vertices * 16 + i * 2, true);
    if (indices[i] >= vertices) throw new Error("Indice de triangle invalide");
  }
  return { data, indices };
}

async function loadNormalTexture(gl) {
  const image = new Image();
  image.src = new URL("./assets/brain-normal.jpg", import.meta.url).href;
  await image.decode();
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  return texture;
}

function isOccluded({ data, indices }, [px, py, pz], yaw, pitch) {
  const radius = 4.5;
  const ox = -radius * Math.cos(pitch) * Math.sin(yaw);
  const oy = radius * Math.sin(pitch);
  const oz = radius * Math.cos(pitch) * Math.cos(yaw);
  const dx = px - ox, dy = py - oy, dz = pz - oz;
  const limit = 1 - .035 / Math.hypot(dx, dy, dz);

  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 8, b = indices[i + 1] * 8, c = indices[i + 2] * 8;
    const ex = data[b] - data[a], ey = data[b + 1] - data[a + 1], ez = data[b + 2] - data[a + 2];
    const fx = data[c] - data[a], fy = data[c + 1] - data[a + 1], fz = data[c + 2] - data[a + 2];
    const hx = dy * fz - dz * fy, hy = dz * fx - dx * fz, hz = dx * fy - dy * fx;
    const det = ex * hx + ey * hy + ez * hz;
    if (Math.abs(det) < 1e-8) continue;
    const sx = ox - data[a], sy = oy - data[a + 1], sz = oz - data[a + 2];
    const u = (sx * hx + sy * hy + sz * hz) / det;
    if (u < 0 || u > 1) continue;
    const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex;
    const v = (dx * qx + dy * qy + dz * qz) / det;
    if (v < 0 || u + v > 1) continue;
    const t = (fx * qx + fy * qy + fz * qz) / det;
    if (t > 0 && t < limit) return true;
  }
  return false;
}

export async function createBrain(canvas) {
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true });
  if (!gl) return null;
  const [mesh, texture] = await Promise.all([
    loadMesh(),
    gl.getExtension("OES_standard_derivatives") ? loadNormalTexture(gl).catch(() => null) : null,
  ]);
  const program = makeProgram(gl, Boolean(texture));
  gl.useProgram(program);
  const position = gl.getAttribLocation(program, "position");
  const normal = gl.getAttribLocation(program, "normal");
  const texCoord = gl.getAttribLocation(program, "texCoord");
  const uniforms = Object.fromEntries(["rotation", "frame", "activity", "emphasis"].map(
    name => [name, gl.getUniformLocation(program, name)],
  ));

  const vertices = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.data, gl.STATIC_DRAW);
  const elements = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);

  if (texture) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(gl.getUniformLocation(program, "surfaceNormal"), 0);
  }
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0,0,0,0);
  const render = (width, height, scale, yaw, pitch, activity, selected) => {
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
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
    gl.enableVertexAttribArray(position);
    gl.enableVertexAttribArray(normal);
    gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 32, 0);
    gl.vertexAttribPointer(normal, 3, gl.FLOAT, false, 32, 12);
    if (texCoord >= 0) {
      gl.enableVertexAttribArray(texCoord);
      gl.vertexAttribPointer(texCoord, 2, gl.FLOAT, false, 32, 24);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
    gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
  };
  return {
    render,
    isVisible(point, yaw, pitch) { return !isOccluded(mesh, point, yaw, pitch); },
  };
}
