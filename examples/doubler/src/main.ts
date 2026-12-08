#!/usr/bin/env bun
import { SystemEnv } from "anda-shared";
import { doublerGraph } from "./graph";
import { State } from "./state";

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
