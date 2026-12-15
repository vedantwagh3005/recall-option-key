import test from "node:test";
import assert from "node:assert/strict";
import {
  conflictingAnswerNumbers,
  missingQuestionNumbers,
  parseOcrAnswerKey,
  uncertainAnswerNumbers,
} from "./ocr-utils.mjs";

test("parses numbered answers from compact and one-per-line layouts", () => {
  assert.deepEqual(
    parseOcrAnswerKey("Exercise 2\n1. (a)   2. (b)   3. (c)\n4\nD"),
    [
      { number: "1", option: "A" },
      { number: "2", option: "B" },
      { number: "3", option: "C" },
      { number: "4", option: "D" },
    ],
  );
});

test("corrects common OCR confusion between one and I/l/pipe in question numbers", () => {
  for (const [raw, option] of [["l. A", "A"], ["I) B", "B"], ["| - C", "C"]]) {
    assert.deepEqual(parseOcrAnswerKey(raw), [{ number: "1", option }]);
  }
});

test("corrects B commonly recognized as 3 or 5 in parentheses", () => {
  assert.deepEqual(
    parseOcrAnswerKey("1. (3)\n2.(5)"),
    [
      { number: "1", option: "B" },
      { number: "2", option: "B" },
    ],
  );
});

test("finds missing question numbers from question 1 through the highest answer", () => {
  assert.deepEqual(
    missingQuestionNumbers([{ number: "1" }, { number: "2" }, { number: "4" }, { number: "6" }]),
    ["3", "5"],
  );
  assert.deepEqual(missingQuestionNumbers([{ number: "2" }, { number: "3" }]), ["1"]);
  assert.deepEqual(missingQuestionNumbers([{ number: "2" }]), ["1"]);
  assert.deepEqual(missingQuestionNumbers([{ number: "1" }]), []);
  assert.deepEqual(missingQuestionNumbers([]), []);
});

test("flags conflicting repeated answers for manual review", () => {
  assert.deepEqual(conflictingAnswerNumbers("1. A  2. B  1. C\n2. B"), ["1"]);
  assert.deepEqual(conflictingAnswerNumbers("1. A\n1. A"), []);
});

test("flags tied OCR readings but ignores a decisive reading and fallback disagreement", () => {
  assert.deepEqual(uncertainAnswerNumbers([
    { pairs: [{ number: "1", option: "A" }] },
    { pairs: [{ number: "1", option: "B" }] },
    { pairs: [{ number: "2", option: "C" }] },
    { pairs: [{ number: "2", option: "D" }], fallback: true },
  ]), ["1"]);
});
