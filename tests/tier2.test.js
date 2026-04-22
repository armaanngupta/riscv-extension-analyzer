/**
 * tests/tier2.test.js
 *
 * Unit tests for Tier 2 normalization and cross-reference logic.
 * Uses Jest with ESM (--experimental-vm-modules).
 */

import {
  normalizeTag,
  buildCanonicalMap,
  scanAdocFile,
  crossReference,
} from '../src/tier2.js';

import { parseInstrDict } from '../src/tier1.js';
import os   from 'os';
import fs   from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ─── normalizeTag ─────────────────────────────────────────────────────────────

describe('normalizeTag()', () => {

  test('rv_ prefix is stripped and first char title-cased', () => {
    expect(normalizeTag('rv_zba')).toBe('Zba');
    expect(normalizeTag('rv_i')).toBe('I');
    expect(normalizeTag('rv_a')).toBe('A');
    expect(normalizeTag('rv_m')).toBe('M');
  });

  test('rv32_ prefix is stripped', () => {
    expect(normalizeTag('rv32_zknd')).toBe('Zknd');
    expect(normalizeTag('rv32_zk')).toBe('Zk');
    expect(normalizeTag('rv32_zkn')).toBe('Zkn');
  });

  test('rv64_ prefix is stripped', () => {
    expect(normalizeTag('rv64_zba')).toBe('Zba');
    expect(normalizeTag('rv64_i')).toBe('I');
    expect(normalizeTag('rv64_a')).toBe('A');
  });

  test('rv_zba and rv64_zba both normalize to Zba', () => {
    expect(normalizeTag('rv_zba')).toBe(normalizeTag('rv64_zba'));
  });

  test('compound tag rv_zabha_zacas → Zabha_Zacas', () => {
    expect(normalizeTag('rv_zabha_zacas')).toBe('Zabha_Zacas');
  });

  test('result is always title-cased (not fully lowercase or uppercase)', () => {
    const result = normalizeTag('rv_zicsr');
    expect(result[0]).toBe(result[0].toUpperCase());
  });

});

// ─── buildCanonicalMap ────────────────────────────────────────────────────────

describe('buildCanonicalMap()', () => {

  test('returns a non-empty Map when given real data', () => {
    const { byExtension } = parseInstrDict();
    const map = buildCanonicalMap(byExtension);
    expect(map).toBeInstanceOf(Map);
    expect(map.size).toBeGreaterThan(0);
  });

  test('Zba canonical groups rv_zba and rv64_zba', () => {
    const { byExtension } = parseInstrDict();
    const map = buildCanonicalMap(byExtension);
    const rawSet = map.get('Zba');
    expect(rawSet).toBeDefined();
    expect(rawSet.has('rv_zba') || rawSet.has('rv64_zba')).toBe(true);
  });

  test('all values are Sets', () => {
    const { byExtension } = parseInstrDict();
    const map = buildCanonicalMap(byExtension);
    for (const v of map.values()) {
      expect(v).toBeInstanceOf(Set);
    }
  });

});

// ─── scanAdocFile ─────────────────────────────────────────────────────────────

describe('scanAdocFile()', () => {

  /**
   * Write a temporary .adoc file, scan it, delete it.
   */
  function scanText(text) {
    const tmp = path.join(os.tmpdir(), `test_${Date.now()}.adoc`);
    fs.writeFileSync(tmp, text, 'utf8');
    const result = scanAdocFile(tmp);
    fs.unlinkSync(tmp);
    return result;
  }

  test('detects ext:zba[]', () => {
    const found = scanText('the ext:zba[] extension adds instructions');
    expect(found.has('Zba')).toBe(true);
  });

  test('detects ext:m[]', () => {
    const found = scanText('ext:m[] is the multiplication extension');
    expect(found.has('M')).toBe(true);
  });

  test('detects ext:zicsr[]', () => {
    const found = scanText('requires ext:zicsr[] to be present');
    expect(found.has('Zicsr')).toBe(true);
  });

  test('detects extlink: style', () => {
    const found = scanText('extlink:zifencei[] names the instruction-fetch fence');
    expect(found.has('Zifencei')).toBe(true);
  });

  test('returns empty set for text with no ext: references', () => {
    const found = scanText('This document has no extension references at all.');
    expect(found.size).toBe(0);
  });

  test('does not double-count the same extension', () => {
    const found = scanText('ext:zba[] and also ext:zba[] again');
    expect(found.size).toBe(1);
  });

  test('detects multiple different extensions in one file', () => {
    const found = scanText('ext:m[] ext:a[] ext:f[] ext:zicsr[]');
    expect(found.has('M')).toBe(true);
    expect(found.has('A')).toBe(true);
    expect(found.has('F')).toBe(true);
    expect(found.has('Zicsr')).toBe(true);
  });

});

// ─── crossReference ───────────────────────────────────────────────────────────

describe('crossReference()', () => {

  test('correctly identifies matched, jsonOnly, manualOnly', () => {
    const jsonCanonicals   = new Set(['Zba', 'M', 'Zknd', 'Zextra']);
    const manualExtensions = new Set(['Zba', 'M', 'Zicsr', 'F']);

    const { matched, jsonOnly, manualOnly } = crossReference(jsonCanonicals, manualExtensions);

    expect(matched).toEqual(expect.arrayContaining(['Zba', 'M']));
    expect(matched.length).toBe(2);

    expect(jsonOnly).toEqual(expect.arrayContaining(['Zknd', 'Zextra']));
    expect(jsonOnly.length).toBe(2);

    expect(manualOnly).toEqual(expect.arrayContaining(['Zicsr', 'F']));
    expect(manualOnly.length).toBe(2);
  });

  test('all sets empty when inputs are empty', () => {
    const result = crossReference(new Set(), new Set());
    expect(result.matched.length).toBe(0);
    expect(result.jsonOnly.length).toBe(0);
    expect(result.manualOnly.length).toBe(0);
  });

  test('all matched when sets are identical', () => {
    const s = new Set(['A', 'B', 'C']);
    const { matched, jsonOnly, manualOnly } = crossReference(s, s);
    expect(matched.length).toBe(3);
    expect(jsonOnly.length).toBe(0);
    expect(manualOnly.length).toBe(0);
  });

  test('results are sorted alphabetically', () => {
    const json   = new Set(['Zz', 'Aa', 'Mm']);
    const manual = new Set(['Bb', 'Zz', 'Cc']);
    const { matched, jsonOnly, manualOnly } = crossReference(json, manual);
    expect(matched).toEqual([...matched].sort());
    expect(jsonOnly).toEqual([...jsonOnly].sort());
    expect(manualOnly).toEqual([...manualOnly].sort());
  });

});
