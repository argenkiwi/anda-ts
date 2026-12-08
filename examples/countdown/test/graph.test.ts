import { expect, test } from "bun:test";
import { countdownGraph } from "../src/graph";

test("countdown graph is structurally valid", () => {
  expect(countdownGraph().validate()).toEqual([]);
});
