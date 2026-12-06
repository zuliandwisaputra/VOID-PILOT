vec2 hullP = hullPanels(vHullPos, vHullNormal);
diffuseColor.rgb *= mix(1.0, 0.42, hullP.x) * (0.9 + 0.2 * hullP.y);
roughnessFactor = clamp(roughnessFactor + hullP.x * 0.3 + (hullP.y - 0.5) * 0.14, 0.04, 1.0);
