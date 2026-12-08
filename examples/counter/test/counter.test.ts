import { describe, expect, test } from "bun:test";
import { DEFAULT_START, ScriptedEnv } from "anda-shared";
import { counterGraph, TICK_MS } from "../src/graph";
import { stopNode } from "../src/nodes/stop";
import { State } from "../src/state";

describe("counter program", () => {
  test("stopNode prints final count and is done", async () => {
    const env = new ScriptedEnv("", []);
    const [state, outcome] = await stopNode()(new State(9), env);
    expect(state.count).toBe(9);
    expect(outcome).toBe("Done");
    expect(env.lines()).toEqual(["Final count: 9"]);
  });

  test("full program counts until stop", async () => {
    const env = new ScriptedEnv("3\n", [false, false, true]);
    const exit = await counterGraph<ScriptedEnv>().run(new State(), env);

    expect(exit.lastNode).toBe("stop");
    expect(exit.outcome).toBe("Done");
    expect(exit.state.count).toBe(6);
    expect(exit.steps).toBe(5); // start + 3 counts + stop
    // Scripted input isn't echoed: the "3" after the prompt is the first tick.
    expect(env.lines()).toEqual([
      "Enter a starting number [0]: 3",
      "4",
      "5",
      "Final count: 6",
    ]);
    expect(env.slept).toBe(TICK_MS * 3);
  });

  test("invalid then empty starts from default", async () => {
    const env = new ScriptedEnv("nope\n\n", [true]);
    const exit = await counterGraph<ScriptedEnv>().run(new State(), env);
    // start(invalid) -> start(empty) -> count -> stop
    expect(exit.steps).toBe(4);
    expect(exit.state.count).toBe(DEFAULT_START + 1);
  });

  test("overflow goes to stop", async () => {
    const env = new ScriptedEnv(`${Number.MAX_SAFE_INTEGER}\n`, []);
    const exit = await counterGraph<ScriptedEnv>().run(new State(), env);
    expect(exit.lastNode).toBe("stop");
    expect(exit.state.count).toBe(Number.MAX_SAFE_INTEGER);
  });
});
