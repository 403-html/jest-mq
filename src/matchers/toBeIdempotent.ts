import { diff, matcherHint } from "jest-matcher-utils";
import { deliver, type Handler } from "../simulation/deliver";
import {
  deliverOrThrow,
  readState,
  requireChange,
  requireFunction,
} from "./handlerState";
import { equalValues } from "./matchesMessage";
import type { IdempotentOptions, MatcherContext, MatcherResult } from "./types";

export const toBeIdempotent = async function <M>(
  this: MatcherContext,
  handler: Handler<M>,
  message: M,
  options: IdempotentOptions,
): Promise<MatcherResult> {
  checkArguments(handler, options);

  const before = await readState(options.state);
  await deliverOrThrow(handler, [message], "The first delivery");
  const once = await readState(options.state);
  requireChange(!equalValues(this, before, once), "The first delivery");

  const failed = await deliverDuplicate(handler, message, options);
  const hint = matcherHint("toBeIdempotent", "handler", "message, options", {
    isNot: this.isNot,
  });
  if (failed) {
    return {
      pass: false,
      message: () => `${hint}

The second delivery failed: ${failed.message}`,
    };
  }

  const twice = await readState(options.state);
  return {
    pass: equalValues(this, once, twice),
    message: () =>
      this.isNot
        ? `${hint}

Expected the second delivery to change the state, but it did not.`
        : `${hint}

Expected the handler to be idempotent, but the second delivery changed the state:

${diff(once, twice)}`,
  };
};

function checkArguments(handler: unknown, options: IdempotentOptions): void {
  requireFunction(handler, "toBeIdempotent expects a handler function");
  requireFunction(options?.state, "`state` must be a function");
  if (options.concurrent) {
    requireFunction(options.reset, "`reset` must be a function");
  }
}

async function deliverDuplicate<M>(
  handler: Handler<M>,
  message: M,
  options: IdempotentOptions,
): Promise<Error | undefined> {
  if (options.concurrent) {
    await options.reset();
    return deliverInParallel(handler, message);
  }
  return (await deliver(handler, [message])).deadLetters[0]?.error;
}

/** A broker sends a failed delivery again, so each failure gets one retry. */
async function deliverInParallel<M>(
  handler: Handler<M>,
  message: M,
): Promise<Error | undefined> {
  const results = await Promise.all([
    deliver(handler, [message]),
    deliver(handler, [message]),
  ]);
  const retry = results.flatMap((result) =>
    result.deadLetters.map((deadLetter) => deadLetter.message),
  );
  return (await deliver(handler, retry)).deadLetters[0]?.error;
}
