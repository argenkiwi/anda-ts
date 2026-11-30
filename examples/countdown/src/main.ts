import { defineGraph, END, type Graph, node } from "anda";
import { type Clock, type Console, startNode, SystemEnv } from "anda-shared";
import { State } from "./state";
import defer * as step from "./nodes/step";

export const TICK_MS = 1000;

export const countdownGraph = <E extends Console & Clock>() =>
  defineGraph<State, E>()({
    entry: "start",
    nodes: {
      start: node(() => startNode(), {
        Empty: "step",
        Valid: "step",
        Invalid: "start",
        IoError: END,
      }),
      // Loaded on first use, so the module is only imported if reached.
      step: node(
        () => step.stepNode(TICK_MS),
        { Continue: "step", Done: END },
      ),
    },
  });

export async function main() {
  const env = new SystemEnv();
  try {
    await countdownGraph().run(new State(), env);
  } finally {
    env.close();
  }
}

if (import.meta.main) {
  await main();
}
