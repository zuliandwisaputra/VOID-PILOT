#import chunks/noise.glsl;
uniform float uTime;
uniform vec3 uColor;
uniform vec3 uCore;
varying vec3 vNormalV;
varying vec3 vViewDir;
varying vec3 vObj;
varying float vSeed;
void main() {
  vec3 n = normalize(vNormalV);
  vec3 v = normalize(vViewDir);
  float nv = max(dot(n, v), 0.0);
  float fres = pow(1.0 - nv, 2.2);
  // Plasma berputar di dalam bola.
  vec3 q = vObj * 1.6 + vec3(vSeed * 9.0, uTime * 0.9, uTime * 0.55);
  float swirl = fbm(q, 3);
  float bands = 0.5 + 0.5 * sin(vObj.y * 7.0 + uTime * 3.2 + swirl * 7.0);
  vec3 col = uColor * (0.5 + 3.2 * fres);
  col += uCore * pow(nv, 3.0) * (1.1 + swirl * 1.4);
  col += uColor * bands * bands * 0.55;
  gl_FragColor = vec4(col, 1.0);
}
