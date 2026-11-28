import type { Value } from "anda-shared";

/**
 * Shared state passed through every node of the counter program.
 */
export class State implements Value {
  constructor(public count: number = 0) {}

  get value(): number {
    return this.count;
  }

  set value(v: number) {
    this.count = v;
  }
}
