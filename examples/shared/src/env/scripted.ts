import type { Chance, Clock, Console } from "../ports";

/**
 * Deterministic environment for tests: input lines and dice rolls are
 * scripted up front, output is captured and sleeping is instant.
 */
export class ScriptedEnv implements Console, Clock, Chance {
  private inputQueue: string[];
  private rollsQueue: boolean[];
  output: string = "";
  slept: number = 0; // Total milliseconds requested to sleep

  /**
   * `input` is split into lines; each `Chance.roll` returns the next
   * value of `rolls`.
   */
  constructor(input: string, rolls: boolean[] = []) {
    // Match Rust's split_inclusive('\n')
    const lines = input.match(/[^\n]*\n|[^\n]+/g);
    this.inputQueue = lines ? [...lines] : [];
    this.rollsQueue = [...rolls];
  }

  lines(): string[] {
    if (this.output.length === 0) return [];
    const lines = this.output.split("\n");
    // If output ends with \n, split leaves an empty trailing string; pop it if empty
    if (lines.length > 0 && lines[lines.length - 1] === "") {
      lines.pop();
    }
    return lines;
  }

  write(text: string): void {
    this.output += text;
  }

  writeLine(text: string): void {
    this.output += text + "\n";
  }

  async readLine(): Promise<string> {
    return this.inputQueue.shift() ?? "";
  }

  async sleep(ms: number): Promise<void> {
    this.slept += ms;
  }

  roll(_probability: number): boolean {
    const next = this.rollsQueue.shift();
    if (next === undefined) {
      throw new Error("ScriptedEnv ran out of rolls");
    }
    return next;
  }
}
