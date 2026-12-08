import { expect, test } from "bun:test";
import { doublerGraph } from "../src/graph";

test("doubler graph is structurally valid", () => {
  expect(doublerGraph().validate()).toEqual([]);
});
