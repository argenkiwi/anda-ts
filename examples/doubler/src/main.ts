import { GraphBuilder, type Graph } from "anda";
import {
  type Chance,
  type Clock,
  type Console,
  StartNode,
  SystemEnv,
  TickNode,
} from "anda-shared";
import { DiffNode } from "./nodes/diff";
import { RememberNode } from "./nodes/remember";
import { State } from "./state";

/** Chance that DOUBLE moves to DIFF after each tick. */
export const STOP_PROBABILITY = 0.2;
export const TICK_MS = 1000;

export function doublerGraph<E extends Console & Clock & Chance>(): Graph<State, E> {
  const g = new GraphBuilder<State, E>();

  const start = g.add("start", new StartNode());
  const remember = g.add("remember", new RememberNode());
  const double = g.add(
    "double",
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
    })
  );
  const diff = g.add("diff", new DiffNode());

  g.on(start, "Empty", remember)
    .on(start, "Valid", remember)
    .on(start, "Invalid", start)
    .on(remember, "Done", double)
    .on(double, "Continue", double)
    .on(double, "Stop", diff)
    .on(double, "Overflow", diff)
    // StartOutcome: IoError and DiffOutcome: Done are unbound: the program ends.
    .entry(start);

  return g.build();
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
