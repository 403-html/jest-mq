import { Message, MessageQueue, type MessagePayload } from "./queue";

/**
 * Waits for a message of the given type and consumes it. Handlers of the
 * message finish first. Rejects after `timeout` ms.
 */
export async function expectMessage<T extends object = MessagePayload>({
  queue,
  messageType,
  timeout = 3000,
}: {
  queue: MessageQueue<T>;
  messageType: string;
  timeout?: number;
}): Promise<Message<T>> {
  return new Promise((resolve, reject) => {
    const tryReceive = (): boolean => {
      const message = queue.receiveMessage(messageType);
      if (!message) return false;
      stop();
      resolve(message);
      return true;
    };
    const timer = setTimeout(() => {
      if (tryReceive()) return;
      stop();
      reject(new Error(`Timeout waiting for message type: ${messageType}`));
    }, timeout);
    const unsubscribe = queue.onSettled(tryReceive);
    const stop = () => {
      clearTimeout(timer);
      unsubscribe();
    };

    if (!queue.hasPendingHandlers()) tryReceive();
  });
}
