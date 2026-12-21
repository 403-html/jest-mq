import { copyPlain } from "../core/copy";
import { toError } from "../core/errors";

export type Handler<M> = (message: M) => unknown;

export interface DeadLetter<M> {
  message: M;
  attempts: number;
  error: Error;
}

export interface DeliveryResult<M> {
  delivered: M[];
  deadLetters: DeadLetter<M>[];
}

/**
 * Delivers messages to a handler one after the other. Tries a failed message
 * again immediately, and dead-letters it after `maxAttempts`.
 */
export async function deliver<M>(
  handler: Handler<M>,
  messages: readonly M[],
  { maxAttempts = 1 }: { maxAttempts?: number } = {},
): Promise<DeliveryResult<M>> {
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    throw new RangeError("maxAttempts must be a positive integer");
  }

  const result: DeliveryResult<M> = { delivered: [], deadLetters: [] };
  for (const message of messages) {
    const error = await attempt(handler, message, maxAttempts);
    if (error) {
      result.deadLetters.push({ message, attempts: maxAttempts, error });
    } else {
      result.delivered.push(message);
    }
  }
  return result;
}

async function attempt<M>(
  handler: Handler<M>,
  message: M,
  maxAttempts: number,
): Promise<Error | undefined> {
  let lastError: Error | undefined;
  for (let count = 0; count < maxAttempts; count++) {
    try {
      await handler(copyPlain(message));
      return undefined;
    } catch (error) {
      lastError = toError(error);
    }
  }
  return lastError;
}
