import { MessageQueue } from "../core/queue";
import { matcherHint, printReceived, printExpected } from "jest-matcher-utils";
import { matchesMessage } from "./matchesMessage";
import type { MatcherContext } from "./types";

export const toHavePublishedTimes = function (
  this: MatcherContext,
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
    matchesMessage(this, message, expectedMessage),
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
