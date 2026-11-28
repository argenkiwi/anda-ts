import { describe, expect, test } from "bun:test";
import { ScriptedEnv } from "anda-shared";
import { doublerGraph } from "../src/main";
import { DiffNode } from "../src/nodes/diff";
import { RememberNode } from "../src/nodes/remember";
import { State } from "../src/state";

describe("doubler program", () => {
  describe("nodes", () => {
    test("RememberNode copies current into original", () => {
      const state = new State(0, 7);
      const [nextState, outcome] = new RememberNode().run(state);
      expect(nextState.original).toBe(7);
      expect(nextState.current).toBe(7);
      expect(outcome).toBe("Done");
    });

    test("DiffNode prints difference and is done", () => {
      const env = new ScriptedEnv("", []);
      const state = new State(3, 24);
      const [, outcome] = new DiffNode().run(state, env);
      expect(outcome).toBe("Done");
      expect(env.lines()).toEqual(["24 - 3 = 21"]);
    });
  });

  describe("graph", () => {
    test("full program doubles until stop", async () => {
      const env = new ScriptedEnv("3\n", [false, false, true]);
      const exit = await doublerGraph<ScriptedEnv>().run(new State(), env);
      expect(exit.lastNode).toBe("diff");
      expect(exit.outcome).toBe("Done");
      expect(exit.state).toEqual(new State(3, 24));
      expect(exit.steps).toBe(6); // start + remember + 3 doubles + diff
      // Scripted input isn't echoed: the "3" after the prompt is the first tick.
      expect(env.lines()).toEqual([
        "Enter a starting number [0]: 3",
        "6",
        "12",
        "24 - 3 = 21",
      ]);
    });

    test("negative numbers diverge downwards", async () => {
      const env = new ScriptedEnv("-5\n", [false, true]);
      const exit = await doublerGraph<ScriptedEnv>().run(new State(), env);
      expect(exit.state.current).toBe(-20);
      expect(env.output.endsWith("-20 - -5 = -15\n")).toBe(true);
    });

    test("overflow goes to diff", async () => {
      const start = Math.floor(Number.MAX_SAFE_INTEGER / 2) + 1; // doubling once overflows MAX_SAFE_INTEGER
      const env = new ScriptedEnv(`${start}\n`, []);
      const exit = await doublerGraph<ScriptedEnv>().run(new State(), env);
      expect(exit.lastNode).toBe("diff");
      expect(exit.state.current).toBe(start);
      expect(env.output.endsWith(`${start} - ${start} = 0\n`)).toBe(true);
    });
  });
});
