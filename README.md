# Remainder One, Whole Buffer

![make.fun](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9.svg)
![rank](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/linjiangyu52-coder/remainder-one-iban-validator/rank.svg)
![reward](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/linjiangyu52-coder/remainder-one-iban-validator/reward.svg)

A bulk IBAN checksum validator in pure Node, built for make.fun's
[Fastest Bulk IBAN Checksum Validator in Node](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
bounty: least total CPU time wins.

`main.ts` reads one candidate IBAN per line from `/input/<id>.in` and writes
`<CC> VALID`, `<CC> INVALID`, or `XX INVALID` per line to `/output/<id>.out`.
Spaces are stripped and letters upper-cased; an IBAN is valid when it is
15–34 characters, matches `/^[A-Z]{2}\d{2}[A-Z0-9]+$/`, and its rearranged
form is 1 mod 97. Run locally with no `/input`, it reads stdin instead:

```sh
printf 'GB82 WEST 1234 5698 7654 32\nDE89 3704 0044 0532 0130 01\n12345\n' | node main.ts
# GB VALID
# DE INVALID
# XX INVALID
```

## How it is fast

- One pass over the raw input bytes — no per-line strings, no regex, no BigInt.
- A single 256-entry table classifies each byte (digit value, letter value,
  space, or other).
- The first four significant characters are held back and folded into the
  remainder at end of line, which is exactly the IBAN rearrangement.
- Mod-97 is deferred: digits append with ×10 and letters with ×100 into a
  plain number, reduced only past 1e13, so `%` runs a handful of times per
  line instead of once per character.
- A line already known invalid is abandoned at once; native
  `Buffer.indexOf` (memchr) jumps to the next newline.
- Answers are written byte by byte into one preallocated buffer.

Verified byte-exact against all three public examples (including the
~95,000-line practice case) and against an independent reference on
60,000 randomized lines.

## License

MIT — see [LICENSE](LICENSE).
