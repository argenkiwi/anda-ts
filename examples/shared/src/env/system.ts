import * as readline from "node:readline/promises";
import type { Chance, Clock, Console } from "../ports";

/**
 * The real world: stdin, stdout, the system clock (Bun.sleep), and Math.random.
 */
export class SystemEnv implements Console, Clock, Chance {
  private rl?: readline.Interface;

  write(text: string): void {
    process.stdout.write(text);
  }

  writeLine(text: string): void {
    process.stdout.write(text + "\n");
  }

  async readLine(): Promise<string> {
    if (!this.rl) {
      this.rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
        terminal: false,
      });
    }
    try {
      const line = await this.rl.question("");
      return line + "\n";
    } catch {
      return "";
    }
  }

  async sleep(ms: number): Promise<void> {
    await Bun.sleep(ms);
  }

  roll(probability: number): boolean {
    return Math.random() < probability;
  }

  close(): void {
    this.rl?.close();
  }
}
