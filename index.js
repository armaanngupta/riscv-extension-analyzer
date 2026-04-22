/**
 * index.js  —  Master runner
 *
 * Runs all three tiers sequentially.
 * Each tier prints its own section to stdout AND writes to outputs/<tier>.txt.
 *
 * Usage:
 *   node index.js          →  all tiers
 *   npm run tier1          →  only Tier 1  (outputs/tier1.txt)
 *   npm run tier2          →  only Tier 2  (outputs/tier2.txt)
 *   npm run tier3          →  only Tier 3  (outputs/tier3.txt + graph.dot)
 *   npm test               →  Jest unit tests (Tier 3 bonus)
 */

import { runTier1 } from './src/tier1.js';
import { runTier2 } from './src/tier2.js';
import { runTier3 } from './src/tier3.js';

await runTier1();   // → stdout + outputs/tier1.txt
await runTier2();   // → stdout + outputs/tier2.txt
await runTier3();   // → stdout + outputs/tier3.txt + outputs/graph.dot
