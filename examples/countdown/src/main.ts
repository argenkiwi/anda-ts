import { defineGraph, END, node, type Graph } from "anda";
import {
  type Clock,
  type Console,
  StartNode,
  SystemEnv,
} from "anda-shared";
import { State } from "./state";
import defer * as step from "./nodes/step.ts"

export const TICK_MS = 1000;

export function countdownGraph<E extends Console & Clock>(): Graph<State, E> {
  return defineGraph<State, E>()({
    entry: "start",
    nodes: {
      start: node(() => new StartNode(), {
        Empty: "step",
        Valid: "step",
        Invalid: "start",
        IoError: END,
      }),
      // Loaded on first use, so the module is only imported if reached.
      step: node(
        async () => new step.StepNode(TICK_MS),
        { Continue: "step", Done: END }
      ),
    },
  });
}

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
