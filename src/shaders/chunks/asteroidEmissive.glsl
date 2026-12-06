// Setelah <emissivemap_fragment>: retakan menyala oranye pada debris panas.
float rockCrack = 1.0 - smoothstep(0.28, 0.7, rockCavity);
totalEmissiveRadiance += uHeatColor * vRockHeat * (rockCrack * rockCrack * 3.2 + 0.05);
