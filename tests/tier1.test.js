/**
 * tests/tier1.test.js
 *
 * Unit tests for Tier 1 parsing logic.
 * Uses Jest with ESM (--experimental-vm-modules).
 */

import { parseInstrDict } from '../src/tier1.js';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname      = path.dirname(fileURLToPath(import.meta.url));
const INSTR_DICT_PATH = path.resolve(__dirname, '..', 'data', 'instr_dict.json');

// ─── Shared fixture ───────────────────────────────────────────────────────────

let byExtension, multiExtension;

beforeAll(() => {
  ({ byExtension, multiExtension } = parseInstrDict(INSTR_DICT_PATH));
});

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Tier 1 — parseInstrDict()', () => {

  test('byExtension is a non-empty Map', () => {
    expect(byExtension).toBeInstanceOf(Map);
    expect(byExtension.size).toBeGreaterThan(0);
  });

  test('all extension tags are non-empty strings', () => {
    for (const tag of byExtension.keys()) {
      expect(typeof tag).toBe('string');
      expect(tag.length).toBeGreaterThan(0);
    }
  });

  test('rv_i extension exists and has many instructions', () => {
    expect(byExtension.has('rv_i')).toBe(true);
    expect(byExtension.get('rv_i').length).toBeGreaterThan(10);
  });

  test('rv_zba extension exists', () => {
    expect(byExtension.has('rv_zba')).toBe(true);
  });

  test('extension values are arrays of mnemonic strings', () => {
    for (const [, mnemonics] of byExtension) {
      expect(Array.isArray(mnemonics)).toBe(true);
      for (const m of mnemonics) {
        expect(typeof m).toBe('string');
        expect(m.length).toBeGreaterThan(0);
      }
    }
  });

  test('raw tags contain no normalization (must start with rv_ or rv32_ or rv64_)', () => {
    for (const tag of byExtension.keys()) {
      expect(tag).toMatch(/^rv(32|64)?_/);
    }
  });

  test('multiExtension is an array', () => {
    expect(Array.isArray(multiExtension)).toBe(true);
  });

  test('every multi-extension entry has ≥2 extensions', () => {
    for (const entry of multiExtension) {
      expect(entry.extensions.length).toBeGreaterThanOrEqual(2);
      expect(typeof entry.mnemonic).toBe('string');
    }
  });

  test('aes32dsi belongs to exactly 3 extensions', () => {
    const entry = multiExtension.find(e => e.mnemonic === 'aes32dsi');
    expect(entry).toBeDefined();
    expect(entry.extensions.length).toBe(3);
    expect(entry.extensions).toContain('rv32_zknd');
    expect(entry.extensions).toContain('rv32_zk');
    expect(entry.extensions).toContain('rv32_zkn');
  });

  test('single-extension instruction "add" is NOT in multiExtension', () => {
    const entry = multiExtension.find(e => e.mnemonic === 'add');
    expect(entry).toBeUndefined();
  });

  test('add instruction appears in rv_i extension', () => {
    const rv_i = byExtension.get('rv_i') ?? [];
    expect(rv_i).toContain('add');
  });

});
