#!/usr/bin/env bun
import { SystemEnv } from "anda-shared";
import { countdownGraph } from "./graph";
import { State } from "./state";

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
