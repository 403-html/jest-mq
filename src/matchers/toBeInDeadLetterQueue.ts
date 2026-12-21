import { MessageQueue } from "../core/queue";
import { matcherHint, printReceived, printExpected } from "jest-matcher-utils";
import { matchesMessage } from "./matchesMessage";

export const toBeInDeadLetterQueue = function (
  this: jest.MatcherContext,
  received: MessageQueue,
  expectedMessage: object,
) {
  const queue = received.getQueue();
  const messageIsInDLQ = queue.deadLetterMessages.some((message) =>
    matchesMessage(this.equals, message, expectedMessage),
  );

  return {
    pass: messageIsInDLQ,
    message: () => {
      const hint = matcherHint(
        ".toBeInDeadLetterQueue",
        "received",
        "expectedMessage",
      );
      const expectedStr = printExpected(expectedMessage);
      const receivedStr = printReceived(queue.deadLetterMessages);
      return `${hint}

      Expected message to be in dead letter queue:
        ${expectedStr}
      Received:
        ${receivedStr}`;
    },
  };
};
