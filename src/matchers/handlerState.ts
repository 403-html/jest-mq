import { deserialize, serialize } from "node:v8";
import { toError } from "../core/errors";
import { deliver, type Handler } from "../simulation/deliver";

/** Checks options at runtime, because JavaScript users have no type check. */
export function requireFunction(value: unknown, message: string): void {
  if (typeof value !== "function") throw new TypeError(message);
}

/** Reads the state and copies it, so that later changes do not affect it. */
export async function readState(state: () => unknown): Promise<unknown> {
  const value = await state();
  try {
    return deserialize(serialize(value));
  } catch (error) {
    throw new TypeError(
      `\`state\` must return plain data: ${toError(error).message}`,
    );
  }
}

/** Delivers messages that must work, or the test proves nothing. */
export async function deliverOrThrow<M>(
  handler: Handler<M>,
  messages: readonly M[],
  subject: string,
): Promise<void> {
  const [failure] = (await deliver(handler, messages)).deadLetters;
  if (!failure) return;
  throw new Error(`${subject} failed: ${failure.error.message}`, {
    cause: failure.error,
  });
}

export function requireChange(hasChanged: boolean, subject: string): void {
  if (hasChanged) return;
  throw new Error(
    `${subject} did not change the state, so this test proves nothing. Does \`state\` read the side effect of the handler?`,
  );
}
