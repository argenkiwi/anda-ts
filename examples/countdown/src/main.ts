import { GraphBuilder, type Graph } from "anda";
import {
  type Clock,
  type Console,
  StartNode,
  SystemEnv,
} from "anda-shared";
import { StepNode } from "./nodes/step";
import { State } from "./state";

export const TICK_MS = 1000;

export function countdownGraph<E extends Console & Clock>(): Graph<State, E> {
  const g = new GraphBuilder<State, E>();

  const start = g.add("start", new StartNode());
  const step = g.add("step", new StepNode(TICK_MS));

  g.on(start, "Empty", step)
    .on(start, "Valid", step)
    .on(start, "Invalid", start)
    .on(step, "Continue", step)
    // StartOutcome: IoError and StepOutcome: Done are unbound: the program ends.
    .entry(start);

  return g.build();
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
