// Disisipkan setelah <begin_vertex> pada MeshStandardMaterial asteroid.
vRockPos = position;
vRockNormal = normal;
vRockCavity = aCavity;
vRockHeat = aHeat;
#ifdef USE_INSTANCING
  vRockB0 = normalize(normalMatrix * instanceMatrix[0].xyz);
  vRockB1 = normalize(normalMatrix * instanceMatrix[1].xyz);
  vRockB2 = normalize(normalMatrix * instanceMatrix[2].xyz);
  vRockSize = length(instanceMatrix[0].xyz);
#else
  vRockB0 = normalize(normalMatrix[0]);
  vRockB1 = normalize(normalMatrix[1]);
  vRockB2 = normalize(normalMatrix[2]);
  vRockSize = 1.0;
#endif
