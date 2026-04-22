/**
 * tier2.js  —  Cross-Reference with the ISA Manual
 *
 * Builds on Tier 1's parser, then:
 *   1. Normalises raw JSON extension tags  →  canonical names
 *      (e.g.  rv_zba → Zba,  rv32_zknd → Zknd,  rv_i → I)
 *   2. Scans every .adoc file under data/isa_manual/src/ for extension
 *      references in the form  ext:zba[]  ext:m[]  ext:zicsr[]  etc.
 *   3. Cross-references the two sets and reports:
 *        • matched extensions
 *        • in JSON only
 *        • in ISA manual only
 *
 * Tier 1 output is NOT repeated here; normalisation is a separate,
 * clearly labeled step that lives only in Tier 2.
 *
 * Output: stdout  +  outputs/tier2.txt  (overwritten on every run)
 */

import fs   from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

import { parseInstrDict }       from './tier1.js';   // reuse parser, add normalization on top
import { writeOutput, repeat }  from './utils.js';

const __dirname      = path.dirname(fileURLToPath(import.meta.url));
const MANUAL_SRC_DIR = path.resolve(__dirname, '..', 'data', 'isa_manual', 'src');

// ─── Normalization ────────────────────────────────────────────────────────────

/**
 * Convert a raw JSON extension tag to a canonical name matching the ISA manual.
 *
 * Rules:
 *   rv_<name>   → strip "rv_"         → title-case first char
 *   rv32_<name> → strip "rv32_"       → title-case first char
 *   rv64_<name> → strip "rv64_"       → title-case first char
 *   compound tags like rv_zabha_zacas → split on "_" after prefix,
 *                                        keep each component title-cased
 *                                        joined with "_"
 *
 * Examples:
 *   rv_zba          → Zba
 *   rv64_zknd       → Zknd
 *   rv_i            → I
 *   rv_zabha_zacas  → Zabha_Zacas   (compound tag)
 */
export function normalizeTag(rawTag) {
  // Strip well-known prefixes
  let base = rawTag
    .replace(/^rv(32|64)?_/, '')   // removes rv_, rv32_, rv64_
    .trim();

  // Some tags are compound like "zabha_zacas" after prefix strip
  const parts = base.split('_');
  return parts
    .map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
    .join('_');
}

/**
 * Build a map: canonical name → Set of raw tags that normalize to it.
 * Multiple raw tags (rv_zba, rv32_zba, rv64_zba) may share the same canonical.
 *
 * @param {Map<string, string[]>} byExtension
 * @returns {Map<string, Set<string>>}   canonical → Set<rawTag>
 */
export function buildCanonicalMap(byExtension) {
  const map = new Map();
  for (const rawTag of byExtension.keys()) {
    const canonical = normalizeTag(rawTag);
    if (!map.has(canonical)) map.set(canonical, new Set());
    map.get(canonical).add(rawTag);
  }
  return map;
}

// ─── ISA Manual Scanner ───────────────────────────────────────────────────────

/**
 * Recursively list all .adoc files under a directory.
 * @param {string} dir
 * @returns {string[]}
 */
function listAdocFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listAdocFiles(full));
    } else if (entry.name.endsWith('.adoc')) {
      results.push(full);
    }
  }
  return results;
}

// Words that look like extension names but are not — filtered out in pass 2
const PLAIN_TEXT_BLOCKLIST = new Set([
  // English words / author names starting with Sh
  'Shadow', 'Shaked', 'Shall', 'Shanbhogue', 'Shannon', 'Shared',
  'Shift', 'Shifted', 'Shifts', 'Short', 'Shot', 'Should', 'Shub',
  // English words / names starting with Sm
  'Small', 'Smaller', 'Smallest', 'Smoke', 'Smt', 'Sml',
  // English tokens starting with Sv
  'Svn', 'Svg', 'Svc',
  // English words starting with Ss
  'Ss1', 'Ss2', 'Ssi', 'Ssie', 'Ssip', 'Ssp', 'Sse',
  // English words starting with Su
  'Su', 'Sudef',  // kept in ext: pass only
  // English words starting with Z
  'Zero', 'Zeroed', 'Zeroes', 'Zeroing', 'Zeroization', 'Zeroized',
  'Zeroness', 'Zeros', 'Zeroth', 'Zext',
  // English words / names starting with Za
  'Zabrocki', 'Zandijk', 'Zhang', 'Zam',
  // English words starting with X
  'Xor', 'Xored', 'Xori', 'Xoring', 'Xors', 'Xnor', 'Xtensa',
  // Register names
  'X0', 'X1', 'X10', 'X11', 'X12', 'X13', 'X14', 'X15', 'X16', 'X17',
  'X18', 'X19', 'X20', 'X21', 'X22', 'X23', 'X24', 'X25', 'X26', 'X27',
  'X28', 'X29', 'X30', 'X31', 'X100', 'X86',
  // Version-number fragments
  'Sm1p13', 'Sm3p0', 'Sm3p1', 'Ss1p11', 'Ss1p12', 'Ss1p13',
  // Architecture terms / labels
  'Zip', 'Za', 'Zb', 'Zc', 'Zd', 'Zf', 'Zi', 'Zm', 'Zp', 'Zpm', 'Zt',
  // "Zve" alone (matched as a prefix, not a real extension name on its own)
  'Zve', 'Zvl',
]);

/**
 * Scan a single .adoc file for extension references using two passes:
 *
 * Pass 1 (precise) — AsciiDoc ext: macros:
 *   ext:zba[]  ext:m[]  extlink:zifencei[]  → extracts the name
 *
 * Pass 2 (broad) — plain-text capitalized extension names:
 *   Matches patterns like Zba, Svnapot, Zicsr, Zknd that appear in body
 *   text without a macro, then filters out known false positives.
 *
 * @param {string} filePath
 * @returns {Set<string>}  canonical (title-cased) extension names
 */
export function scanAdocFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const found   = new Set();

  // ── Pass 1: ext:name[] / extlink:name[] macros ──────────────────────
  const EXT_MACRO_RE = /\bext(?:link)?:([a-z][a-z0-9_]*)(?:\[)/gi;
  let match;
  while ((match = EXT_MACRO_RE.exec(content)) !== null) {
    const raw = match[1].toLowerCase();
    const canonical = raw
      .split('_')
      .map(p => p.charAt(0).toUpperCase() + p.slice(1))
      .join('_');
    found.add(canonical);
  }

  // ── Pass 2: plain-text capitalized extension names ───────────────────
  // Matches:
  //   Single-letter: M, A, F, D, C, V, H, B, E, G, Q, P (standalone)
  //   Z-prefixed:    Zba, Zicsr, Zifencei, Zimop, ...
  //   S-prefixed:    Svnapot, Svpbmt, Smstateen, ...
  //   X-prefixed:    Xhwacha, Xcrypto, ...
  const PLAIN_RE = /\b(Z[a-z][a-z0-9]*|S[hmsvx][a-z][a-z0-9]*|X[a-z][a-z0-9]*|[MAFDCVHBEGQP])\b/g;
  while ((match = PLAIN_RE.exec(content)) !== null) {
    const raw = match[1];
    // Title-case each underscore-separated component
    const canonical = raw
      .split('_')
      .map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
      .join('_');
    if (!PLAIN_TEXT_BLOCKLIST.has(canonical)) {
      found.add(canonical);
    }
  }

  return found;
}

/**
 * Scan all .adoc files and return a unified Set of canonical extension names.
 * @returns {{ extensions: Set<string>, fileCount: number }}
 */
export function scanManual(srcDir = MANUAL_SRC_DIR) {
  const files      = listAdocFiles(srcDir);
  const extensions = new Set();
  for (const f of files) {
    for (const ext of scanAdocFile(f)) {
      extensions.add(ext);
    }
  }
  return { extensions, fileCount: files.length };
}

// ─── Cross-Reference ──────────────────────────────────────────────────────────

/**
 * Compare canonical JSON extension names against manual extension names.
 * @param {Set<string>} jsonCanonicals
 * @param {Set<string>} manualExtensions
 * @returns {{
 *   matched:    string[],
 *   jsonOnly:   string[],
 *   manualOnly: string[]
 * }}
 */
export function crossReference(jsonCanonicals, manualExtensions) {
  const matched    = [];
  const jsonOnly   = [];
  const manualOnly = [];

  for (const name of jsonCanonicals) {
    if (manualExtensions.has(name)) matched.push(name);
    else jsonOnly.push(name);
  }
  for (const name of manualExtensions) {
    if (!jsonCanonicals.has(name)) manualOnly.push(name);
  }

  return {
    matched:    matched.sort(),
    jsonOnly:   jsonOnly.sort(),
    manualOnly: manualOnly.sort(),
  };
}

// ─── Runner ───────────────────────────────────────────────────────────────────

export async function runTier2() {
  const HEADER = '═'.repeat(70);
  const lines  = [];

  lines.push('');
  lines.push(HEADER);
  lines.push('  TIER 2 — Cross-Reference with the ISA Manual');
  lines.push(HEADER);
  lines.push('');

  // Step 1: get raw JSON data (reuse Tier 1 parser, no normalization in T1)
  const { byExtension } = parseInstrDict();

  // Step 2: normalize (Tier 2-only step)
  lines.push('── Step 1: Normalization of JSON extension tags ─────────────────────');
  lines.push('');
  lines.push('  Raw JSON tag format: rv_<name> | rv32_<name> | rv64_<name>');
  lines.push('  Normalized to canonical form (matching ISA manual style):');
  lines.push('    rv_zba       →  Zba');
  lines.push('    rv32_zknd    →  Zknd');
  lines.push('    rv64_i       →  I   (same canonical as rv_i)');
  lines.push('    rv_zabha_zacas → Zabha_Zacas');
  lines.push('');

  const canonicalMap   = buildCanonicalMap(byExtension);
  const jsonCanonicals = new Set(canonicalMap.keys());

  // Show a sample of the mapping
  const sampleEntries = [...canonicalMap.entries()].slice(0, 8);
  lines.push('  Sample normalization mapping (first 8):');
  for (const [canonical, rawSet] of sampleEntries) {
    lines.push(`    ${canonical.padEnd(20)} ←  ${[...rawSet].join(', ')}`);
  }
  lines.push(`    ... (${canonicalMap.size} unique canonical names total)`);
  lines.push('');

  // Step 3: scan manual
  lines.push('── Step 2: Scanning ISA Manual .adoc files ──────────────────────────');
  lines.push('');
  const { extensions: manualExtensions, fileCount } = scanManual();
  lines.push(`  Directory : data/isa_manual/src/`);
  lines.push(`  Files scanned    : ${fileCount}`);
  lines.push(`  Unique extension refs found : ${manualExtensions.size}`);
  lines.push('');

  // Step 4: cross-reference
  lines.push('── Step 3: Cross-Reference Results ──────────────────────────────────');
  lines.push('');

  const { matched, jsonOnly, manualOnly } = crossReference(jsonCanonicals, manualExtensions);

  lines.push(`  ${matched.length} matched  |  ${jsonOnly.length} in JSON only  |  ${manualOnly.length} in manual only`);
  lines.push('');

  // Matched
  lines.push(`  Matched extensions (${matched.length}):   [present in both]`);
  lines.push('  ' + matched.join(', '));
  lines.push('');

  // JSON only
  lines.push(`  In JSON only — not mentioned in ISA manual (${jsonOnly.length}):`);
  if (jsonOnly.length === 0) {
    lines.push('    (none)');
  } else {
    for (const name of jsonOnly) {
      const rawTags = [...canonicalMap.get(name)].join(', ');
      lines.push(`    ${name.padEnd(24)}  (raw: ${rawTags})`);
    }
  }
  lines.push('');

  // Manual only
  lines.push(`  In ISA manual only — not in JSON (${manualOnly.length}):`);
  if (manualOnly.length === 0) {
    lines.push('    (none)');
  } else {
    for (const name of manualOnly) {
      lines.push(`    ${name}`);
    }
  }
  lines.push('');
  lines.push(HEADER);

  const output = lines.join('\n');
  console.log(output);
  writeOutput('tier2.txt', output);
}
