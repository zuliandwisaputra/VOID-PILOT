// ── Billboard cahaya (glow nozzle, lampu navigasi) ───────────────────────
// Quad selalu menghadap kamera; ukuran dalam meter dunia.
uniform float uSize;
varying vec2 vUv;
void main() {
  vUv = position.xy * 2.0;
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  // Skala objek tetap berlaku (ambil panjang sumbu X matriks model).
  float s = length(modelMatrix[0].xyz);
  mv.xy += position.xy * uSize * s;
  gl_Position = projectionMatrix * mv;
}
