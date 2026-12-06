// Kubus di sekitar CubeCamera: arah pandang = posisi lokal (kamera di origin).
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
