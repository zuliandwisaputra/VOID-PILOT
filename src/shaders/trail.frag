uniform vec3 uColorHot;
uniform vec3 uColorCool;
uniform float uIntensity;
varying float vLife;
varying float vSeed;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(c, c);
  if (r2 > 1.0) discard;
  float soft = exp(-r2 * 4.0);
  float fade = pow(1.0 - vLife, 2.5) * smoothstep(0.0, 0.04, vLife);
  vec3 col = mix(uColorHot, uColorCool, smoothstep(0.0, 0.45, vLife));
  gl_FragColor = vec4(col * soft * fade * uIntensity * (0.45 + 0.55 * vSeed), 1.0);
}
