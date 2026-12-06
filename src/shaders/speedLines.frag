uniform vec3 uColor;
uniform float uIntensity;
varying float vFade;
varying float vEnd;
void main() {
  gl_FragColor = vec4(uColor * vFade * (1.0 - vEnd) * uIntensity, 1.0);
}
