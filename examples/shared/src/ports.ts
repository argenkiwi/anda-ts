export interface Console {
  /** Writes text as-is (no newline). */
  write(text: string): void;
  /** Writes text followed by a newline. */
  writeLine(text: string): void;
  /** Reads one line, including or excluding newline. Returns empty string at end of input. */
  readLine(): Promise<string>;
}

export interface Clock {
  /** Sleep for duration in milliseconds. */
  sleep(ms: number): Promise<void>;
}

export interface Chance {
  /** Returns `true` with the given probability (0.0 <= probability <= 1.0). */
  roll(probability: number): boolean;
}
