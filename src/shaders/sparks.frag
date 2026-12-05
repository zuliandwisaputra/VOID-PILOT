varying float vLife;
varying vec3 vColor;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(c, c);
  if (r2 > 1.0) discard;
  float core = exp(-r2 * 5.0);
  // Mendingin: putih-oranye → merah gelap.
  vec3 cool = vColor * vec3(0.55, 0.22, 0.08);
  vec3 col = mix(vColor, cool, smoothstep(0.0, 0.7, vLife));
  float fade = pow(1.0 - vLife, 1.6) * smoothstep(0.0, 0.03, vLife);
  gl_FragColor = vec4(col * core * fade, 1.0);
}
