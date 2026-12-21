import { MessageQueue } from "../core/queue";
import { matcherHint, printReceived, printExpected } from "jest-matcher-utils";
import { matchesMessage } from "./matchesMessage";

export const toBeInQueue = function (
  this: jest.MatcherContext,
  received: MessageQueue,
  expectedMessage: object,
) {
  const queue = received.getQueue();
  const messageIsInQueue = queue.sentMessages.some((message) =>
    matchesMessage(this.equals, message, expectedMessage),
  );

  return {
    pass: messageIsInQueue,
    message: () => {
      const hint = matcherHint(".toBeInQueue", "received", "expectedMessage");
      const expectedStr = printExpected(expectedMessage);
      const receivedStr = printReceived(queue.sentMessages);
      return `${hint}
      
      Expected message to be in queue:
        ${expectedStr}
      Received:
        ${receivedStr}`;
    },
  };
};
