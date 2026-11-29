import { describe, expect, test } from "bun:test";
import { defineGraph, END, node } from "anda";
import { DEFAULT_START, ScriptedEnv, StartNode, type Value } from "../src";

class SimpleValue implements Value {
  constructor(public value: number = 0) {}
}

async function startWith(input: string, state: SimpleValue) {
  const env = new ScriptedEnv(input, []);
  const [nextState, outcome] = await new StartNode().run(state, env);
  return { state: nextState, outcome, env };
}

describe("StartNode", () => {
  test("empty input uses default", async () => {
    const { state, outcome } = await startWith("\n", new SimpleValue(42));
    expect(outcome).toBe("Empty");
    expect(state.value).toBe(DEFAULT_START);
  });

  test("end of input uses default", async () => {
    const { state, outcome } = await startWith("", new SimpleValue(42));
    expect(outcome).toBe("Empty");
    expect(state.value).toBe(DEFAULT_START);
  });

  test("valid input sets value", async () => {
    const { state, outcome, env } = await startWith("  -7 \n", new SimpleValue(0));
    expect(outcome).toBe("Valid");
    expect(state.value).toBe(-7);
    expect(env.output).toBe("Enter a starting number [0]: ");
  });

  test("invalid input reprompts until valid", async () => {
    const g = defineGraph<SimpleValue, ScriptedEnv>()({
      entry: "start",
      nodes: {
        start: node(() => new StartNode(), {
          Empty: END,
          Valid: END,
          Invalid: "start",
          IoError: END,
        }),
      },
    });

    const env = new ScriptedEnv("abc\n1.5\n12\n", []);
    const exit = await g.run(new SimpleValue(0), env);

    expect(exit.outcome).toBe("Valid");
    expect(exit.state.value).toBe(12);
    expect(exit.steps).toBe(3);
    expect(env.output).toContain("'abc' is not a valid number");
    expect(env.output).toContain("'1.5' is not a valid number");
  });
});
