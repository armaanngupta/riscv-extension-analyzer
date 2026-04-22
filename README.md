# RISC-V Extension Landscape Analyzer

A JavaScript program that parses the RISC-V instruction dictionary, cross-references it against the ISA manual, and visualizes extension relationships.

## Installation

```bash
npm install
```

Node.js ≥ 18 required (uses native ESM and `fs` APIs).

## Running

### All tiers at once
```bash
node index.js
```

### Individual tiers
```bash
npm run tier1   # Tier 1 only → outputs/tier1.txt
npm run tier2   # Tier 2 only → outputs/tier2.txt
npm run tier3   # Tier 3 only → outputs/tier3.txt + outputs/graph.dot
```

### Unit tests (Tier 3 bonus)
```bash
npm test
```

## Output

All output is printed to **stdout** and simultaneously written to the `outputs/` folder:

| File | Contents |
|---|---|
| `outputs/tier1.txt` | Extension summary table + multi-extension instruction list |
| `outputs/tier2.txt` | Normalization log + ISA manual cross-reference report |
| `outputs/tier3.txt` | Extension sharing graph (text adjacency list) |
| `outputs/graph.dot` | Graphviz source for visual graph rendering |

> Re-running any tier **overwrites** its output file. Running `node index.js` overwrites all files.

To render the visual graph (requires [Graphviz](https://graphviz.org/)):
```bash
dot -Tsvg outputs/graph.dot -o outputs/graph.svg
```

## Project Structure

```
ricsv_task/
├── data/
│   ├── instr_dict.json          # RISC-V instruction dictionary
│   └── isa_manual/src/          # ISA manual .adoc source files
├── src/
│   ├── utils.js                 # Shared: writeOutput, printAndCollect helpers
│   ├── tier1.js                 # Tier 1: pure JSON parsing (no normalization)
│   ├── tier2.js                 # Tier 2: normalization + ISA manual cross-reference
│   └── tier3.js                 # Tier 3: extension sharing graph
├── tests/
│   ├── tier1.test.js            # Jest tests for Tier 1 parser
│   └── tier2.test.js            # Jest tests for Tier 2 logic
├── outputs/                     # Auto-created; overwritten on each run
│   ├── tier1.txt
│   ├── tier2.txt
│   ├── tier3.txt
│   └── graph.dot
├── index.js                     # Master runner (all tiers)
└── package.json
```

## Sample Output

### Tier 1
```
══════════════════════════════════════════════════════════════════════
  TIER 1 — Instruction Set Parsing
══════════════════════════════════════════════════════════════════════

  Source : data/instr_dict.json
  Total unique extension tags : 87
  Total instruction entries   : 1040

── Extension Summary Table ──────────────────────────────────────────

Extension                    |   Count | Example Mnemonic
────────────────────────────────────────────────────────────────────
rv32_zk                      |      32 | AES32DSI
rv32_zkn                     |      28 | AES32DSI
...

── Instructions Belonging to More Than One Extension (312 total) ──

  aes32dsi                 →  rv32_zknd, rv32_zk, rv32_zkn
  aes32dsmi                →  rv32_zknd, rv32_zk, rv32_zkn
  ...
```

### Tier 2
```
══════════════════════════════════════════════════════════════════════
  TIER 2 — Cross-Reference with the ISA Manual
══════════════════════════════════════════════════════════════════════

  42 matched  |  18 in JSON only  |  7 in manual only
  ...
```

## Design Decisions

### Tier Isolation
Each tier is strictly isolated:
- **Tier 1** uses raw extension tags exactly as they appear in `instr_dict.json` (e.g., `rv_zba`, `rv64_zknd`). Zero normalization.
- **Tier 2** imports Tier 1's parser, then applies normalization as a post-processing step. The normalization logic lives exclusively in `tier2.js`.
- **Tier 3** builds the graph using Tier 1's multi-extension data. No knowledge of Tier 2 normalization is used.

This means Tier 1 output is a clean snapshot of the raw data, unaffected by any cross-reference or normalization logic.

### Normalization Strategy
ISA manual `.adoc` files reference extensions as `ext:zba[]`, `ext:m[]`, `ext:zicsr[]`. The JSON uses `rv_zba`, `rv_i`, `rv_zicsr`. Normalization rule:
- Strip `rv_`, `rv32_`, `rv64_` prefix
- Title-case each component (splitting on `_`)
- `rv_zba` → `Zba` | `rv32_zknd` → `Zknd` | `rv_zabha_zacas` → `Zabha_Zacas`

Multiple raw tags (`rv_zba`, `rv64_zba`) are grouped under the same canonical name, and the mapping is shown in Tier 2 output so it's auditable.

### ISA Manual Scanning
The scanner looks for `ext:<name>[]` and `extlink:<name>[]` patterns across all `.adoc` files recursively. This covers the standard AsciiDoc cross-reference syntax used throughout the RISC-V ISA manual.

### Assumptions
- `instr_dict.json` is the authoritative source for instruction→extension mapping.
- The `ext:` citation syntax in `.adoc` files reliably identifies extension references.
- Compound JSON tags like `rv_zabha_zacas` represent a conjunction of two extensions and are normalized to `Zabha_Zacas` (both components kept).
