import { defineGraph, END, node, type Graph } from "anda";
import {
  type Chance,
  type Clock,
  type Console,
  StartNode,
  SystemEnv,
  TickNode,
} from "anda-shared";
import { State } from "./state";
import defer * as stop from "./nodes/stop.ts"

/** Chance that COUNT moves to STOP after each tick. */
export const STOP_PROBABILITY = 0.2;
export const TICK_MS = 1000;

export function counterGraph<E extends Console & Clock & Chance>(): Graph<State, E> {
  return defineGraph<State, E>()({
    entry: "start",
    nodes: {
      start: node(() => new StartNode(), {
        Empty: "count",
        Valid: "count",
        Invalid: "start",
        IoError: END,
      }),
      count: node(
        () =>
          new TickNode({
            op: (n) => (n >= Number.MAX_SAFE_INTEGER ? null : n + 1),
            delayMs: TICK_MS,
            stopProbability: STOP_PROBABILITY,
          }),
        { Continue: "count", Stop: "stop", Overflow: "stop" }
      ),
      stop: node(async () => new stop.StopNode(), {
        Done: END,
      }),
    },
  });
}

export async function main() {
  const env = new SystemEnv();
  try {
    await counterGraph().run(new State(), env);
  } finally {
    env.close();
  }
}

if (import.meta.main) {
  await main();
}
