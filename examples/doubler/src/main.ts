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
import defer * as remember from "./nodes/remember.ts"
import defer * as diff from "./nodes/diff.ts"

/** Chance that DOUBLE moves to DIFF after each tick. */
export const STOP_PROBABILITY = 0.2;
export const TICK_MS = 1000;

export function doublerGraph<E extends Console & Clock & Chance>(): Graph<State, E> {
  return defineGraph<State, E>()({
    entry: "start",
    nodes: {
      start: node(() => new StartNode(), {
        Empty: "remember",
        Valid: "remember",
        Invalid: "start",
        IoError: END,
      }),
      remember: node(
        async () => new remember.RememberNode(),
        { Done: "double" }
      ),
      double: node(
        () =>
          new TickNode({
            op: (n) => {
              // Checked multiplication by 2
              if (Math.abs(n) > Math.floor(Number.MAX_SAFE_INTEGER / 2)) {
                return null;
              }
              return n * 2;
            },
            delayMs: TICK_MS,
            stopProbability: STOP_PROBABILITY,
          }),
        { Continue: "double", Stop: "diff", Overflow: "diff" }
      ),
      diff: node(async () => new diff.DiffNode(), {
        Done: END,
      }),
    },
  });
}

export async function main() {
  const env = new SystemEnv();
  try {
    await doublerGraph().run(new State(), env);
  } finally {
    env.close();
  }
}

if (import.meta.main) {
  await main();
}
