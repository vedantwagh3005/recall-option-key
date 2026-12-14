import test from "node:test";
import assert from "node:assert/strict";
import { missingQuestionNumbers, parseOcrAnswerKey } from "./ocr-utils.mjs";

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

test("finds missing question numbers only between recognized answers", () => {
  assert.deepEqual(
    missingQuestionNumbers([{ number: "1" }, { number: "2" }, { number: "4" }, { number: "6" }]),
    ["3", "5"],
  );
  assert.deepEqual(missingQuestionNumbers([{ number: "2" }, { number: "3" }]), []);
  assert.deepEqual(missingQuestionNumbers([]), []);
});
