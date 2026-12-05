// Billboard glow per sel energi (instanced). Skala instance 0 = tersembunyi.
uniform float uSize;
uniform float uTime;
varying vec2 vUv;
varying float vPulse;
void main() {
  vec4 c = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float s = length(instanceMatrix[0].xyz);
  float pulse = 0.82 + 0.18 * sin(uTime * 3.1 + instanceMatrix[3].x * 0.01 + instanceMatrix[3].z * 0.02);
  vUv = position.xy * 2.0;
  vPulse = pulse;
  c.xy += position.xy * uSize * s * mix(1.0, pulse, 0.5);
  gl_Position = projectionMatrix * c;
}
