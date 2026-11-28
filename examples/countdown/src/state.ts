import type { Value } from "anda-shared";

/**
 * Shared state passed through every node of the countdown program.
 */
export class State implements Value {
  constructor(public remaining: number = 0) {}

  get value(): number {
    return this.remaining;
  }

  set value(v: number) {
    this.remaining = v;
  }
}
