import { describe, expect, test } from "bun:test";
import { ScriptedEnv, TickNode, type Value } from "../src";

class SimpleValue implements Value {
  constructor(public value: number = 0) {}
}

function inc(): TickNode {
  return new TickNode({
    op: (n) => n + 1,
    delayMs: 1000,
    stopProbability: 0.5,
  });
}

describe("TickNode", () => {
  test("prints sleeps applies and stops", async () => {
    const env = new ScriptedEnv("", [true]);
    const [state, outcome] = await inc().run(new SimpleValue(5), env);
    expect(state.value).toBe(6);
    expect(outcome).toBe("Stop");
    expect(env.lines()).toEqual(["5"]);
    expect(env.slept).toBe(1000);
  });

  test("applies and continues", async () => {
    const env = new ScriptedEnv("", [false]);
    const [state, outcome] = await inc().run(new SimpleValue(5), env);
    expect(state.value).toBe(6);
    expect(outcome).toBe("Continue");
  });

  test("overflow keeps value and skips roll", async () => {
    const env = new ScriptedEnv("", []);
    const node = new TickNode({
      op: (n) => (n >= Number.MAX_SAFE_INTEGER ? null : n + 1),
      delayMs: 1000,
      stopProbability: 0.5,
    });
    const [state, outcome] = await node.run(
      new SimpleValue(Number.MAX_SAFE_INTEGER),
      env
    );
    expect(state.value).toBe(Number.MAX_SAFE_INTEGER);
    expect(outcome).toBe("Overflow");
    expect(env.lines()).toEqual([
      Number.MAX_SAFE_INTEGER.toString(),
      "Stopping: the next value would overflow.",
    ]);
  });
});
