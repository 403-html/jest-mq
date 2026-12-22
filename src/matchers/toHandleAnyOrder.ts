import { diff, matcherHint, stringify } from "jest-matcher-utils";
import { deliver, type Handler } from "../simulation/deliver";
import {
  deliverOrThrow,
  readState,
  requireChange,
  requireFunction,
} from "./handlerState";
import { equalValues } from "./matchesMessage";
import type { AnyOrderOptions, MatcherContext, MatcherResult } from "./types";

const MAX_MESSAGES = 5;

export const toHandleAnyOrder = async function <M>(
  this: MatcherContext,
  handler: Handler<M>,
  messages: readonly M[],
  options: AnyOrderOptions,
): Promise<MatcherResult> {
  checkArguments(handler, messages, options);
  const [given, ...others] = permutations(messages);

  await options.reset();
  const before = await readState(options.state);
  await deliverOrThrow(handler, given, "The given order");
  const expected = await readState(options.state);
  requireChange(!equalValues(this, before, expected), "The messages");

  const hint = matcherHint("toHandleAnyOrder", "handler", "messages, options", {
    isNot: this.isNot,
  });
  for (const order of others) {
    await options.reset();
    const [failure] = (await deliver(handler, order)).deadLetters;
    const state = await readState(options.state);
    if (!failure && equalValues(this, expected, state)) continue;

    const reason = failure
      ? `The handler failed: ${failure.error.message}`
      : `The state is different from the state after the given order:

${diff(expected, state)}`;
    return {
      pass: false,
      message: () => `${hint}

Expected the same state for each order, but this order does not work:
${order.map((message) => `  ${stringify(message)}`).join("\n")}

${reason}`,
    };
  }

  return {
    pass: true,
    message: () => `${hint}

Expected one or more orders to give a different state, but all orders gave the same state.`,
  };
};

function checkArguments(
  handler: unknown,
  messages: readonly unknown[],
  options: AnyOrderOptions,
): void {
  requireFunction(handler, "toHandleAnyOrder expects a handler function");
  requireFunction(options?.state, "`state` must be a function");
  requireFunction(options.reset, "`reset` must be a function");
  if (messages.length < 2 || messages.length > MAX_MESSAGES) {
    throw new RangeError(
      `toHandleAnyOrder needs 2 to ${MAX_MESSAGES} messages, but got ${messages.length}`,
    );
  }
}

/** The first permutation is the given order. */
function permutations<M>(items: readonly M[]): M[][] {
  if (items.length < 2) return [[...items]];
  return items.flatMap((item, index) =>
    permutations(items.filter((_item, other) => other !== index)).map(
      (rest) => [item, ...rest],
    ),
  );
}
