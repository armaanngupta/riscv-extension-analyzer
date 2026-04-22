/**
 * utils.js
 * Shared helpers used across all tiers:
 *   - writeOutput(filename, content)  →  writes to outputs/<filename>, overwriting
 *   - printAndCollect(lines)           →  console.log + return joined string
 */

import fs   from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname  = path.dirname(fileURLToPath(import.meta.url));
const OUTPUTS_DIR = path.resolve(__dirname, '..', 'outputs');

/**
 * Write content to outputs/<filename>, creating the directory if needed.
 * Existing files are silently overwritten.
 */
export function writeOutput(filename, content) {
  fs.mkdirSync(OUTPUTS_DIR, { recursive: true });
  const filePath = path.join(OUTPUTS_DIR, filename);
  fs.writeFileSync(filePath, content, 'utf8');
  console.log(`  ✔ saved → outputs/${filename}`);
}

/**
 * Join an array of strings into a single newline-delimited block,
 * print it to stdout, then return it (so callers can also write it to file).
 */
export function printAndCollect(lines) {
  const text = lines.join('\n');
  console.log(text);
  return text;
}

/** Repeat a character n times — used for separator lines. */
export function repeat(char, n) {
  return char.repeat(n);
}
