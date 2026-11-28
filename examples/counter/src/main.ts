import { GraphBuilder, type Graph } from "anda";
import {
  type Chance,
  type Clock,
  type Console,
  StartNode,
  SystemEnv,
  TickNode,
} from "anda-shared";
import { StopNode } from "./nodes/stop";
import { State } from "./state";

/** Chance that COUNT moves to STOP after each tick. */
export const STOP_PROBABILITY = 0.2;
export const TICK_MS = 1000;

export function counterGraph<E extends Console & Clock & Chance>(): Graph<State, E> {
  const g = new GraphBuilder<State, E>();

  const start = g.add("start", new StartNode());
  const count = g.add(
    "count",
    new TickNode({
      op: (n) => (n >= Number.MAX_SAFE_INTEGER ? null : n + 1),
      delayMs: TICK_MS,
      stopProbability: STOP_PROBABILITY,
    })
  );
  const stop = g.add("stop", new StopNode());

  g.on(start, "Empty", count)
    .on(start, "Valid", count)
    .on(start, "Invalid", start)
    .on(count, "Continue", count)
    .on(count, "Stop", stop)
    .on(count, "Overflow", stop)
    // StartOutcome: IoError and StopOutcome: Done are unbound: the program ends.
    .entry(start);

  return g.build();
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
