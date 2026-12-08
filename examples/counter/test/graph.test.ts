import { expect, test } from "bun:test";
import { counterGraph } from "../src/graph";

test("counter graph is structurally valid", () => {
  expect(counterGraph().validate()).toEqual([]);
});
