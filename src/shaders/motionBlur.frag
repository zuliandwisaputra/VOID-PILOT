// ── Motion blur kamera (Ultra ke atas) ───────────────────────────────────
// Rekonstruksi posisi dunia dari depth, proyeksikan dengan matriks kamera
// frame sebelumnya, lalu blur sepanjang vektor kecepatan layar. Objek dekat
// kamera (pesawat sendiri) dikecualikan supaya tetap tajam.
uniform mat4 uPrevViewProj;
uniform mat4 uInvViewProj;
uniform vec3 uCamPos;
uniform float uStrength;

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  vec4 ndc = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vec4 world = uInvViewProj * ndc;
  world /= world.w;
  vec4 prev = uPrevViewProj * world;
  prev /= prev.w;
  vec2 prevUv = prev.xy * 0.5 + 0.5;
  vec2 vel = (uv - prevUv) * uStrength;
  float dist = length(world.xyz - uCamPos);
  vel *= smoothstep(45.0, 160.0, dist);
  float len = length(vel);
  if (len > 0.04) vel *= 0.04 / len;
  if (len < 0.0006) {
    outputColor = inputColor;
    return;
  }
  vec3 acc = inputColor.rgb;
  float wsum = 1.0;
  for (int i = 0; i < 8; i++) {
    float t = (float(i) + 0.5) / 8.0 - 0.5;
    acc += texture2D(inputBuffer, uv + vel * t).rgb;
    wsum += 1.0;
  }
  outputColor = vec4(acc / wsum, inputColor.a);
}
