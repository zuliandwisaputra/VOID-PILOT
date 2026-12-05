uniform vec3 uColor;
uniform float uIntensity;
varying vec2 vUv;
varying float vPulse;
void main() {
  float r2 = dot(vUv, vUv);
  if (r2 > 1.0) discard;
  float core = exp(-r2 * 14.0);
  float halo = pow(1.0 - r2, 3.0) * 0.22;
  // Kilau anamorfik tipis (horizontal) khas lensa sinematik.
  float streak = exp(-abs(vUv.y) * 60.0) * pow(1.0 - abs(vUv.x), 2.0) * 0.5;
  gl_FragColor = vec4(uColor * (core + halo + streak) * uIntensity * vPulse, 1.0);
}
