// Remainder One, Whole Buffer
// Bulk IBAN checksum validator in pure Node: a single pass over the input
// bytes, no per-line strings, no regex, no BigInt.
//
// How it works:
//  - One 256-entry table classifies every byte: digit value 0-9, letter
//    value 10-35 (either case), 36 for space, -1 for anything else.
//  - Spaces are skipped in place; the first four significant characters
//    are held back and folded into the remainder at end of line, which is
//    exactly the IBAN rearrangement (first four moved to the end).
//  - The mod-97 remainder is deferred: digits append with x10 and letters
//    with x100 into a plain number, reduced mod 97 only once it passes
//    1e13, so the expensive % runs a handful of times per line instead of
//    once per character. 1e13 * 100 stays far below 2^53, so every step
//    is exact integer arithmetic.
//  - A line that is already known invalid (bad leading letters, non-digit
//    check digits, a stray character, or a 35th significant character) is
//    abandoned immediately: Buffer.indexOf (native memchr) jumps to the
//    next LF instead of scanning the rest in JavaScript.
//  - Answers are written byte by byte into one preallocated Buffer that
//    only grows for pathological files of near-empty lines.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";

const cls = new Int8Array(256).fill(-1);
for (let c = 48; c <= 57; c++) cls[c] = c - 48;        // 0-9   -> 0..9
for (let c = 65; c <= 90; c++) cls[c] = c - 55;        // A-Z   -> 10..35
for (let c = 97; c <= 122; c++) cls[c] = c - 87;       // a-z   -> 10..35
cls[32] = 36;                                          // space -> stripped

function solve(buf: Buffer): Buffer {
  const n = buf.length;
  let out = Buffer.allocUnsafe(Math.max(1024, n));
  let o = 0;
  let i = 0;

  while (i < n) {
    let len = 0;                    // significant (non-space) characters
    let lead = 0;                   // of the first two, how many are letters
    let cc1 = 88, cc2 = 88;         // 'X','X' unless both leaders are letters
    let h0 = 0, h1 = 0, h2 = 0, h3 = 0; // values of the first four characters
    let acc = 0;                    // deferred mod-97 accumulator, chars 4..
    let bad = false;

    scan: while (i < n) {
      const b = buf[i++];
      if (b === 10) break;          // LF ends the line
      const c = cls[b];
      if (c === 36) continue;       // space
      const pos = len++;
      if (pos === 0) {
        if (c < 10) { bad = true; break scan; }
        cc1 = b & 0xdf; h0 = c; lead = 1;
      } else if (pos === 1) {
        if (c < 10) { bad = true; break scan; }
        cc2 = b & 0xdf; h1 = c; lead = 2;
      } else if (pos === 2) {
        if (c < 0 || c > 9) { bad = true; break scan; }
        h2 = c;
      } else if (pos === 3) {
        if (c < 0 || c > 9) { bad = true; break scan; }
        h3 = c;
      } else if (pos === 34) {
        bad = true; break scan;     // 35th character: too long whatever it is
      } else if (c < 0) {
        bad = true; break scan;     // punctuation / non-ASCII byte
      } else if (c < 10) {
        acc = acc * 10 + c;
        if (acc >= 1e13) acc %= 97;
      } else {
        acc = acc * 100 + c;
        if (acc >= 1e13) acc %= 97;
      }
    }
    if (bad) {
      // Jump to just past this line's LF with native memchr. When the
      // break came from the LF itself i is already past it, but bad is
      // only set on a significant character, so a LF is still ahead
      // unless the file ends without one.
      const lf = buf.indexOf(10, i);
      i = lf === -1 ? n : lf + 1;
    }

    let valid = false;
    if (!bad && len >= 15) {        // len <= 34 is guaranteed by the scan
      let rem = acc % 97;
      rem = (rem * 100 + h0) % 97;  // fold the held-back head back in:
      rem = (rem * 100 + h1) % 97;  // two letters, then two check digits
      rem = (rem * 10 + h2) % 97;
      rem = (rem * 10 + h3) % 97;
      valid = rem === 1;
    }

    if (o + 11 > out.length) {
      const bigger = Buffer.allocUnsafe(out.length * 2 + 11);
      out.copy(bigger, 0, 0, o);
      out = bigger;
    }
    if (lead === 2) { out[o++] = cc1; out[o++] = cc2; }
    else { out[o++] = 88; out[o++] = 88; }
    if (valid) {
      out[o++] = 32; out[o++] = 86; out[o++] = 65; out[o++] = 76;
      out[o++] = 73; out[o++] = 68; out[o++] = 10;          // " VALID\n"
    } else {
      out[o++] = 32; out[o++] = 73; out[o++] = 78; out[o++] = 86;
      out[o++] = 65; out[o++] = 76; out[o++] = 73; out[o++] = 68;
      out[o++] = 10;                                          // " INVALID\n"
    }
  }
  return out.subarray(0, o);
}

// Graded runs read the only file in /input and answer in /output/<id>.out,
// with stdin closed. Local runs (the brief's sample check) use stdin/stdout.
let inputName: string | null = null;
try {
  for (const name of readdirSync("/input")) {
    if (name.endsWith(".in")) { inputName = name; break; }
  }
} catch { /* no /input on this machine: fall through to stdin */ }

if (inputName !== null) {
  const data = readFileSync("/input/" + inputName);
  mkdirSync("/output", { recursive: true });
  writeFileSync("/output/" + inputName.slice(0, -3) + ".out", solve(data));
} else {
  process.stdout.write(solve(readFileSync(0)));
}
