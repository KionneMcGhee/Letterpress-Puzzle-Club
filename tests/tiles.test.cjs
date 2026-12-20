const test = require("node:test");
const assert = require("node:assert/strict");
const { findWord, findAllSolutions } = require("../web/solver.js");
const board = [
  ["Qu", "I"],
  ["T", "S"],
];
test("multi-letter tiles count as a unit", () =>
  assert.deepEqual(findWord(board, "quit"), [
    [0, 0],
    [0, 1],
    [1, 0],
  ]));
test("a tile can only be used once", () => assert.equal(findWord(board, "tit"), null));
test("several clues can use the same tiles independently", () =>
  assert.deepEqual(findAllSolutions(board, ["QUIT", "SIT", "QUITS"]).sort(), [
    "QUIT",
    "QUITS",
    "SIT",
  ]));
