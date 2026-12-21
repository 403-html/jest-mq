import { MessageQueue } from "../core/queue";
import { matcherHint, printReceived, printExpected } from "jest-matcher-utils";
import { matchesMessage } from "./matchesMessage";

export const toHavePublishedTimes = function (
  this: jest.MatcherContext,
  received: MessageQueue,
  expectedMessage: object,
  expectedCount: number,
) {
  const queue = received.getQueue();
  const allMessages = [
    ...queue.sentMessages,
    ...queue.receivedMessages,
    ...queue.deadLetterMessages,
  ];
  const matchingCount = allMessages.filter((message) =>
    matchesMessage(this.equals, message, expectedMessage),
  ).length;
  const pass = matchingCount === expectedCount;

  return {
    pass,
    message: () => {
      const hint = matcherHint(
        ".toHavePublishedTimes",
        "received",
        "expectedMessage, expectedCount",
      );
      const expectedStr = printExpected({
        message: expectedMessage,
        times: expectedCount,
      });
      const receivedStr = printReceived({
        message: expectedMessage,
        times: matchingCount,
      });
      const allMessagesStr = printReceived(allMessages);
      return `${hint}
      
      Expected message published times:
        ${expectedStr}
      Received:
        ${receivedStr}
      All messages:
        ${allMessagesStr}`;
    },
  };
};
