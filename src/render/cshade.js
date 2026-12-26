// GALACTICUS V30 — cloud shadows: the shade of the sky's cloud deck drifting over the land, the sea, the buildings and the
// ships. A point is followed up along the sun to the deck's altitude and the deck's density is read there (two fetches
// of the tiling noise volume). Every shader's shadowAt() is multiplied by it; uCShade.x = 0 (the default: space, the
// hangar, every scene without env.cloudShade) leaves the light exactly as before.
//   uCShade: x darkness, y scale (cycles per metre), z cover, w the deck's altitude; uCWind: drift (cycles per second)
export const CSHADE = `
uniform vec4 uCShade; uniform vec2 uCWind;
float cloudShade(vec3 W){ if (uCShade.x <= 0.) return 1.; vec2 q = (W.xz + uSunDir.xz/max(uSunDir.y, .15)*(uCShade.w - W.y))*uCShade.y + uCWind*uTime;
  float n = texture(uNoise, vec3(q, .41)).r*.65 + texture(uNoise, vec3(q*2.3 + .3, .66)).g*.35;
  return 1. - smoothstep(.7 - .5*uCShade.z, .8 - .5*uCShade.z, n)*uCShade.x; }
`;
