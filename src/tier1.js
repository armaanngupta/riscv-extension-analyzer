/**
 * tier1.js  —  Instruction Set Parsing
 *
 * Reads data/instr_dict.json and:
 *   1. Groups all instructions by their extension tag(s) — using raw tags
 *      exactly as they appear in the JSON (e.g. "rv_zba", "rv64_zknd").
 *      No normalization is applied here.
 *   2. Prints a summary table: extension | count | example mnemonic
 *   3. Lists instructions that belong to more than one extension.
 *
 * Output: stdout  +  outputs/tier1.txt  (overwritten on every run)
 */

import fs   from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { writeOutput, repeat } from './utils.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const INSTR_DICT_PATH = path.resolve(__dirname, '..', 'data', 'instr_dict.json');

// ─── Pure parser ─────────────────────────────────────────────────────────────

/**
 * Parse instr_dict.json and return two data structures:
 *
 * @returns {{
 *   byExtension: Map<string, string[]>,   // tag → [mnemonic, ...]
 *   multiExtension: Array<{mnemonic: string, extensions: string[]}>
 * }}
 *
 * NOTE: extension tags are kept exactly as in the JSON.
 *       No normalization happens in Tier 1.
 */
export function parseInstrDict(jsonPath = INSTR_DICT_PATH) {
  const raw = fs.readFileSync(jsonPath, 'utf8');
  const dict = JSON.parse(raw);

  /** @type {Map<string, string[]>} */
  const byExtension = new Map();

  /** @type {Array<{mnemonic: string, extensions: string[]}>} */
  const multiExtension = [];

  for (const [mnemonic, entry] of Object.entries(dict)) {
    const extensions = entry.extension ?? [];

    // Track multi-extension instructions
    if (extensions.length > 1) {
      multiExtension.push({ mnemonic, extensions });
    }

    // Group by each tag
    for (const tag of extensions) {
      if (!byExtension.has(tag)) {
        byExtension.set(tag, []);
      }
      byExtension.get(tag).push(mnemonic);
    }
  }

  return { byExtension, multiExtension };
}

// ─── Formatting helpers ───────────────────────────────────────────────────────

function buildSummaryTable(byExtension) {
  const COL_EXT   = 28;
  const COL_COUNT =  7;
  const COL_EX   = 30;
  const TOTAL    = COL_EXT + COL_COUNT + COL_EX + 6; // padding/separators

  const header =
    'Extension'.padEnd(COL_EXT) + ' | ' +
    'Count'.padStart(COL_COUNT) + ' | ' +
    'Example Mnemonic';

  const separator = repeat('─', TOTAL);

  // Sort alphabetically for consistent output
  const rows = [...byExtension.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([tag, mnemonics]) => {
      const example = mnemonics[0].toUpperCase();
      return (
        tag.padEnd(COL_EXT) + ' | ' +
        String(mnemonics.length).padStart(COL_COUNT) + ' | ' +
        example
      );
    });

  return [header, separator, ...rows];
}

function buildMultiExtList(multiExtension) {
  if (multiExtension.length === 0) {
    return ['  (none found)'];
  }
  return multiExtension
    .sort((a, b) => a.mnemonic.localeCompare(b.mnemonic))
    .map(({ mnemonic, extensions }) =>
      `  ${mnemonic.padEnd(24)} →  ${extensions.join(', ')}`
    );
}

// ─── Runner ───────────────────────────────────────────────────────────────────

export async function runTier1() {
  const HEADER = '═'.repeat(70);
  const lines  = [];

  lines.push('');
  lines.push(HEADER);
  lines.push('  TIER 1 — Instruction Set Parsing');
  lines.push(HEADER);
  lines.push('');

  const { byExtension, multiExtension } = parseInstrDict();

  const totalInstructions = [...byExtension.values()].reduce((s, v) => s + v.size ?? v.length, 0);
  lines.push(`  Source : data/instr_dict.json`);
  lines.push(`  Total unique extension tags : ${byExtension.size}`);
  lines.push(`  Total instruction entries   : ${Object.keys(JSON.parse(fs.readFileSync(INSTR_DICT_PATH, 'utf8'))).length}`);
  lines.push('');

  // Summary table
  lines.push('── Extension Summary Table ──────────────────────────────────────────');
  lines.push('');
  lines.push(...buildSummaryTable(byExtension));
  lines.push('');

  // Multi-extension instructions
  lines.push(`── Instructions Belonging to More Than One Extension (${multiExtension.length} total) ──`);
  lines.push('');
  lines.push(...buildMultiExtList(multiExtension));
  lines.push('');
  lines.push(HEADER);

  // Print to stdout and save to file
  const output = lines.join('\n');
  console.log(output);
  writeOutput('tier1.txt', output);
}
