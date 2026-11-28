import { describe, expect, test } from "bun:test";
import { ScriptedEnv } from "anda-shared";
import { countdownGraph, TICK_MS } from "../src/main";
import { StepNode } from "../src/nodes/step";
import { State } from "../src/state";

describe("countdown program", () => {
  describe("StepNode", () => {
    test("positive prints, sleeps, and decrements", async () => {
      const env = new ScriptedEnv("", []);
      const [state, outcome] = await new StepNode(TICK_MS).run(
        new State(2),
        env
      );
      expect(state.remaining).toBe(1);
      expect(outcome).toBe("Continue");
      expect(env.lines()).toEqual(["2"]);
      expect(env.slept).toBe(TICK_MS);
    });

    test("zero is printed then done without sleeping", async () => {
      const env = new ScriptedEnv("", []);
      const [state, outcome] = await new StepNode(TICK_MS).run(
        new State(0),
        env
      );
      expect(state.remaining).toBe(0);
      expect(outcome).toBe("Done");
      expect(env.lines()).toEqual(["0"]);
      expect(env.slept).toBe(0);
    });

    test("negative is done and unchanged", async () => {
      const env = new ScriptedEnv("", []);
      const [state, outcome] = await new StepNode(TICK_MS).run(
        new State(-999),
        env
      );
      expect(state.remaining).toBe(-999);
      expect(outcome).toBe("Done");
      expect(env.lines()).toEqual(["-999"]);
      expect(env.slept).toBe(0);
    });
  });

  describe("graph", () => {
    test("counts down to zero and stops", async () => {
      const env = new ScriptedEnv("3\n", []);
      const exit = await countdownGraph<ScriptedEnv>().run(new State(), env);
      expect(exit.lastNode).toBe("step");
      expect(exit.outcome).toBe("Done");
      expect(exit.state.remaining).toBe(0);
      expect(exit.steps).toBe(5); // start + steps for 3, 2, 1, 0
      // Scripted input isn't echoed: the "3" after the prompt is the first step.
      expect(env.lines()).toEqual([
        "Enter a starting number [0]: 3",
        "2",
        "1",
        "0",
      ]);
      expect(env.slept).toBe(TICK_MS * 3);
    });

    test("empty input starts and finishes at zero", async () => {
      const env = new ScriptedEnv("\n", []);
      const exit = await countdownGraph<ScriptedEnv>().run(new State(), env);
      expect(exit.steps).toBe(2); // start + step(0)
      expect(env.slept).toBe(0);
    });

    test("invalid input reprompts", async () => {
      const env = new ScriptedEnv("nope\n1\n", []);
      const exit = await countdownGraph<ScriptedEnv>().run(new State(), env);
      // start(invalid) -> start(valid) -> step(1) -> step(0)
      expect(exit.steps).toBe(4);
      expect(exit.state.remaining).toBe(0);
    });

    test("negative start stops immediately", async () => {
      const env = new ScriptedEnv("-5\n", []);
      const exit = await countdownGraph<ScriptedEnv>().run(new State(), env);
      expect(exit.steps).toBe(2);
      expect(exit.state.remaining).toBe(-5);
    });
  });
});
