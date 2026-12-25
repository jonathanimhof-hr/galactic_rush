// Registers the V2 course builders.
import { registerCourse } from './index.js';
import { buildTrench } from './trench.js';
import { buildBelt } from './belt.js';
import { buildCity } from './city.js';
import { buildRing } from './ring.js';
import { buildPelagos } from './pelagos.js';
import { buildIgnara } from './ignara.js';
import { buildCanopy } from './canopy.js';
import { buildNexus } from './nexus.js';
import { buildEden } from './eden.js';
import { buildCryost } from './cryost.js';
import { buildSkyreach } from './skyreach.js';
import { buildAscension } from './ascension.js';
import { buildFrontline } from './frontline.js';
import { buildVashti } from './vashti.js';
import { buildDune } from './dune.js';
import { buildAtlantis } from './atlantis.js';
import { buildCruiser } from './cruiser.js';
import { buildHyperdrive } from './hyperdrive.js';
import { buildParadox } from './paradox.js';
registerCourse('trench', buildTrench);
registerCourse('asteroids', buildBelt);
registerCourse('city', buildCity);
registerCourse('gasgiant', buildRing);
registerCourse('ocean', buildPelagos); // V9
registerCourse('volcano', buildIgnara); // V9
registerCourse('jungle', buildCanopy); // V10
registerCourse('station', buildNexus); // V10
registerCourse('garden', buildEden); // V16
registerCourse('ice', buildCryost); // V17
registerCourse('sky', buildSkyreach); // V18
registerCourse('lift', buildAscension); // V19
registerCourse('front', buildFrontline); // V20
registerCourse('vashti', buildVashti); // V22: Halo of Vashti's new route
registerCourse('dune', buildDune); // V23: Dune Expanse
registerCourse('atlantis', buildAtlantis); // V24: Atlantis
registerCourse('cruiser', buildCruiser); // V25: the Battlecruiser
registerCourse('hyper', buildHyperdrive); // V28: the special race Hyperdrive
registerCourse('paradox', buildParadox); // V28: the special race Paradox
