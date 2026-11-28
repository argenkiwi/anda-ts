import type { Node } from "anda";
import type { Console } from "../ports";
import type { Value } from "../value";

/** Starting value used when the user enters nothing. */
export const DEFAULT_START = 0;

export type StartOutcome = "Empty" | "Valid" | "Invalid" | "IoError";

/**
 * Prompts for the starting number.
 */
export class StartNode<S extends Value = Value>
  implements Node<S, Console, StartOutcome>
{
  async run(state: S, console: Console): Promise<[S, StartOutcome]> {
    console.write(`Enter a starting number [${DEFAULT_START}]: `);

    let line: string;
    try {
      line = await console.readLine();
    } catch (e) {
      console.writeLine(`Failed to read input: ${e}`);
      return [state, "IoError"];
    }

    const text = line.trim();
    if (text === "") {
      state.value = DEFAULT_START;
      return [state, "Empty"];
    }

    if (/^[+-]?\d+$/.test(text)) {
      const n = Number(text);
      if (Number.isSafeInteger(n)) {
        state.value = n;
        return [state, "Valid"];
      }
    }

    console.writeLine(`'${text}' is not a valid number, please try again.`);
    return [state, "Invalid"];
  }
}
