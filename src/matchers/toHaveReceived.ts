import { MessageQueue } from "../core/queue";
import { matcherHint, printReceived, printExpected } from "jest-matcher-utils";
import { matchesMessage } from "./matchesMessage";
import type { MatcherContext } from "./types";

export const toHaveReceived = function (
  this: MatcherContext,
  received: MessageQueue,
  expectedMessage: object,
) {
  const queue = received.getQueue();
  const wasReceived = queue.receivedMessages.some((message) =>
    matchesMessage(this, message, expectedMessage),
  );

  return {
    pass: wasReceived,
    message: () => {
      const hint = matcherHint(
        ".toHaveReceived",
        "received",
        "expectedMessage",
      );
      const expectedStr = printReceived(expectedMessage);
      const receivedStr = printExpected(queue.receivedMessages);
      return `${hint}
      
      Expected message to be received:
        ${expectedStr}
      Received messages:
        ${receivedStr}`;
    },
  };
};
