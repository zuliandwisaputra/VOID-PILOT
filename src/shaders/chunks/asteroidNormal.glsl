// Setelah <normal_fragment_maps>: normal map triplanar (LOD0) + cavity.
#ifndef ROCK_LOD1
{
  float cavM;
  float cavD;
  vec3 nM = rockTriNormal(uRockNormal, rockP, rockN, rockW, cavM);
  vec3 nD = rockTriNormal(uRockNormal, rockPD, rockN, rockW, cavD);
  vec3 nObj = normalize(nM + nD - rockN);
  normal = normalize(vRockB0 * nObj.x + vRockB1 * nObj.y + vRockB2 * nObj.z);
  rockCavity *= cavM * mix(1.0, cavD, 0.6);
}
#endif
diffuseColor.rgb *= rockCavity;
