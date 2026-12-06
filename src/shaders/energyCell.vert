// ── Sel energi: bola plasma cyan (instanced) ────────────────────────────
varying vec3 vNormalV;
varying vec3 vViewDir;
varying vec3 vObj;
varying float vSeed;
void main() {
  vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  vNormalV = normalize(normalMatrix * (mat3(instanceMatrix) * normal));
  vViewDir = normalize(-mv.xyz);
  vObj = position;
  vSeed = fract(instanceMatrix[3].x * 0.0137 + instanceMatrix[3].z * 0.0071);
  gl_Position = projectionMatrix * mv;
}
