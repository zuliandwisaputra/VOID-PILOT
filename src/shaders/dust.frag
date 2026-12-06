uniform vec3 uColorWarm;
uniform vec3 uColorCool;
uniform float uIntensity;
varying float vAlpha;
varying float vLit;
varying float vKind;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(c, c);
  if (r2 > 1.0) discard;
  float soft = 1.0 - r2;
  vec3 col = mix(uColorCool, uColorWarm, vLit) * mix(0.55, 1.0, vKind);
  gl_FragColor = vec4(col * soft * vAlpha * uIntensity, 1.0);
}
