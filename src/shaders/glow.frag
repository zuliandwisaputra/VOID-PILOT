// Inti tajam + halo lebar (dua falloff) → bloom memberi kilau sinematik.
uniform vec3 uColor;
uniform float uIntensity;
uniform float uCoreSharpness;
varying vec2 vUv;
void main() {
  float r2 = dot(vUv, vUv);
  if (r2 > 1.0) discard;
  float core = exp(-r2 * uCoreSharpness);
  float halo = pow(1.0 - r2, 3.0) * 0.18;
  gl_FragColor = vec4(uColor * (core + halo) * uIntensity, 1.0);
}
