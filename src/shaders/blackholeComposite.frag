// ── Komposit hasil lensing ke scene utama ────────────────────────────────
// Menggabungkan cahaya piringan + langit yang dibelokkan (di-sample di
// resolusi penuh), lalu menulis gl_FragDepth dari jarak tempuh sinar supaya
// asteroid/pesawat di depan black hole tetap tampil di depan, dan objek di
// balik piringan tertutup dengan benar.
uniform sampler2D tLight;
uniform sampler2D tSky;
uniform samplerCube uSky;
uniform float uSkyIntensity;
uniform mat4 uInvProj;
uniform mat4 uProj;
uniform float uRs;
uniform float uWriteDepth;

varying vec2 vUv;

void main() {
  vec4 light = texture(tLight, vUv);
  vec4 skyDir = texture(tSky, vUv);
  vec3 dir = skyDir.xyz;
  float len = length(dir);
  dir = len > 1e-4 ? dir / len : vec3(0.0, 0.0, -1.0);
  vec3 sky = texture(uSky, dir).rgb * uSkyIntensity * skyDir.w;
  gl_FragColor = vec4(light.rgb + sky, 1.0);

  ivec2 size = textureSize(tLight, 0);
  float distRs = texelFetch(tLight, clamp(ivec2(vUv * vec2(size)), ivec2(0), size - 1), 0).a;
  if (uWriteDepth < 0.5 || distRs > 50000.0) {
    gl_FragDepth = 0.9999999;
  } else {
    vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
    vec3 rv = normalize(v.xyz / v.w);
    float viewZ = rv.z * distRs * uRs;
    vec4 cp = uProj * vec4(0.0, 0.0, viewZ, 1.0);
    gl_FragDepth = clamp(cp.z / cp.w * 0.5 + 0.5, 0.0, 0.9999999);
  }
}
