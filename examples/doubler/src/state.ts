import type { Value } from "anda-shared";

/**
 * State of the doubler program. Shared nodes only see `current` (through
 * `Value`); `original` is doubler-only state.
 */
export class State implements Value {
  constructor(public original: number = 0, public current: number = 0) {}

  get value(): number {
    return this.current;
  }

  set value(v: number) {
    this.current = v;
  }
}
