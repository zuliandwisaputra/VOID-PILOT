uniform vec3 uColor;
uniform float uIntensity;
varying vec3 vNormalV;
varying vec3 vViewDir;
void main() {
  float f = 1.0 - abs(dot(normalize(vNormalV), normalize(vViewDir)));
  float rim = pow(f, 5.0) + pow(f, 1.6) * 0.08;
  gl_FragColor = vec4(uColor * rim * uIntensity, 1.0);
}
