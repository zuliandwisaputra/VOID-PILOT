// Menggantikan <map_fragment>: albedo + roughness dari tekstur batu.
vec3 rockN = normalize(vRockNormal);
vec3 rockW = rockBlend(rockN);
vec3 rockP = vRockPos * uRockScale;
vec4 rockA = rockTri(uRockAlbedo, rockP, rockW);
#ifndef ROCK_LOD1
  vec3 rockPD = vRockPos * (vRockSize / uRockDetail);
  rockA = mix(rockA, rockTri(uRockAlbedo, rockPD, rockW), 0.42);
#endif
float rockCavity = vRockCavity;
diffuseColor.rgb *= rockA.rgb * 2.6;
