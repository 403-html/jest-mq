import { MessageQueue } from "../core/queue";
import { matcherHint, printReceived, printExpected } from "jest-matcher-utils";
import { matchesMessage } from "./matchesMessage";
import type { MatcherContext } from "./types";

export const toHaveBeenAcked = function (
  this: MatcherContext,
  received: MessageQueue,
  expectedMessage: object,
) {
  const queue = received.getQueue();
  const wasAcked = queue.ackedMessages.some((message) =>
    matchesMessage(this, message, expectedMessage),
  );

  return {
    pass: wasAcked,
    message: () => {
      const hint = matcherHint(
        ".toHaveBeenAcked",
        "received",
        "expectedMessage",
      );
      const expectedStr = printReceived(expectedMessage);
      const receivedStr = printExpected(queue.ackedMessages);
      return `${hint}

      Expected message to be acked:
        ${expectedStr}
      Acked messages:
        ${receivedStr}`;
    },
  };
};
