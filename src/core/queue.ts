import { copyPlain } from "./copy";
import { toError } from "./errors";

export type MessagePayload = Record<string, unknown> & {
  type?: string;
};

type MessageType<T> = "type" extends keyof T ? T["type"] : string | undefined;

// Payloads with an index signature do not declare the type of their `id`.
type MessageId<T> = string extends keyof T
  ? string | number
  : "id" extends keyof T
    ? undefined extends T["id"]
      ? NonNullable<T["id"]> | number
      : T["id"]
    : number;

/**
 * A queued message. It keeps the `id` of the payload. If the payload has no
 * `id`, the queue adds a number.
 */
export type Message<T extends object = MessagePayload> = T extends unknown
  ? Omit<T, "type" | "id"> & { type: MessageType<T>; id: MessageId<T> }
  : never;
export type MessageHandler<T extends object = MessagePayload> = (
  message: Message<T>,
) => Promise<void> | void;

const MAX_FLUSH_ROUNDS = 1000;

export class MessageQueue<T extends object = MessagePayload> {
  private sentMessages: Message<T>[] = [];
  private receivedMessages: Message<T>[] = [];
  private ackedMessages: Message<T>[] = [];
  private deadLetterMessages: Message<T>[] = [];
  private handlers: Map<string | undefined, MessageHandler<T>[]> = new Map();
  private messageCount: number = 0;
  private pendingHandlers: Set<Promise<void>> = new Set();
  private handlerErrors: Error[] = [];
  private settledListeners: Set<() => void> = new Set();
  // Payload ids can repeat, so each delivery has its own internal key.
  private deliveryKeys: WeakMap<object, number> = new WeakMap();
  private nextDeliveryKey: number = 0;
  private generation: number = 0;

  constructor(
    public name: string,
    private options: { autoDeadLetter?: boolean } = {},
  ) {
    if (!name) {
      throw new Error("Queue name is required");
    }
    if (name.length > 255) {
      throw new Error("Queue name is too long");
    }
    if (name.includes(" ")) {
      throw new Error("Queue name cannot contain spaces");
    }
  }

  getQueue(): {
    name: string;
    sentMessages: Message<T>[];
    receivedMessages: Message<T>[];
    ackedMessages: Message<T>[];
    deadLetterMessages: Message<T>[];
    handlers: Map<string | undefined, MessageHandler<T>[]>;
  } {
    return {
      name: this.name,
      sentMessages: [...this.sentMessages],
      receivedMessages: [...this.receivedMessages],
      ackedMessages: [...this.ackedMessages],
      deadLetterMessages: [...this.deadLetterMessages],
      handlers: new Map(this.handlers),
    };
  }

  clear(): void {
    this.sentMessages = [];
    this.receivedMessages = [];
    this.ackedMessages = [];
    this.deadLetterMessages = [];
    this.handlers.clear();
    this.messageCount = 0;
    this.pendingHandlers.clear();
    this.handlerErrors = [];
    this.generation++;
  }

  private copyMessage(message: Message<T>): Message<T> {
    const copy = copyPlain(message);
    this.deliveryKeys.set(copy, this.deliveryKeys.get(message)!);
    return copy;
  }

  private findSentIndex(message: T | Message<T>): number {
    const key = this.deliveryKeys.get(message);
    return this.sentMessages.findIndex((sent) =>
      key === undefined
        ? sent.id === (message as Message<T>).id
        : this.deliveryKeys.get(sent) === key,
    );
  }

  private processHandlers(messageWithId: Message<T>): void {
    const generation = this.generation;
    const isCurrent = () => generation === this.generation;
    const typedHandlers = this.handlers.get(messageWithId.type) || [];
    const defaultHandlers =
      messageWithId.type === undefined
        ? []
        : this.handlers.get(undefined) || [];
    const handlers = [...typedHandlers, ...defaultHandlers];

    const processing = Promise.all(
      handlers.map((handler) =>
        Promise.resolve()
          .then(() =>
            isCurrent() ? handler(this.copyMessage(messageWithId)) : undefined,
          )
          .catch((error) => {
            if (!isCurrent()) return;
            this.handlerErrors.push(toError(error));
            if (this.options.autoDeadLetter) {
              this.nack(messageWithId);
            }
          }),
      ),
    ).then(() => undefined);

    this.pendingHandlers.add(processing);
    void processing.then(() => {
      this.pendingHandlers.delete(processing);
      this.settledListeners.forEach((listener) => listener());
    });
  }

  publish(message: T): number {
    const count = this.messageCount++;
    const payload = copyPlain({ ...message }) as {
      type?: string;
      id?: unknown;
    };
    const messageWithId = {
      ...payload,
      type: payload.type,
      id: payload.id ?? count,
    } as Message<T>;
    this.deliveryKeys.set(messageWithId, this.nextDeliveryKey++);
    this.sentMessages.push(messageWithId);
    this.processHandlers(messageWithId);
    return count;
  }

  receiveMessage(messageType?: string, autoAck = true): Message<T> | undefined {
    const messageIndex = this.sentMessages.findIndex(
      (sent) => messageType === undefined || sent.type === messageType,
    );
    if (messageIndex === -1) {
      return undefined;
    }

    const message = this.sentMessages[messageIndex];

    if (autoAck) {
      this.sentMessages.splice(messageIndex, 1);
      this.receivedMessages.push(message);
    }

    return this.copyMessage(message);
  }

  ack(message: T | Message<T>): void {
    const messageIndex = this.findSentIndex(message);
    if (messageIndex === -1) {
      return;
    }
    const [ackedMessage] = this.sentMessages.splice(messageIndex, 1);
    this.receivedMessages.push(ackedMessage);
    this.ackedMessages.push(ackedMessage);
  }

  nack(message: T | Message<T>): void {
    const idx = this.findSentIndex(message);
    if (idx === -1) return;
    const [msg] = this.sentMessages.splice(idx, 1);
    this.deadLetterMessages.push(msg);
  }

  peek(messageType?: string): Message<T> | undefined {
    return this.receiveMessage(messageType, false);
  }

  subscribe(
    messageType: string | undefined,
    handler: MessageHandler<T>,
  ): () => void {
    if (!this.handlers.has(messageType)) {
      this.handlers.set(messageType, []);
    }
    this.handlers.get(messageType)?.push(handler);

    return () => this.offMessage(messageType, handler);
  }

  private offMessage(
    messageType: string | undefined,
    handler: MessageHandler<T>,
  ): void {
    if (this.handlers.has(messageType)) {
      const handlersForType = this.handlers.get(messageType)!;
      this.handlers.set(
        messageType,
        handlersForType.filter((other) => other !== handler),
      );
    }
  }

  /**
   * Calls the listener when the handlers of a message finish.
   * @internal
   */
  onSettled(listener: () => void): () => void {
    this.settledListeners.add(listener);
    return () => this.settledListeners.delete(listener);
  }

  /** @internal */
  hasPendingHandlers(): boolean {
    return this.pendingHandlers.size > 0;
  }

  async flush(): Promise<void> {
    // Handlers can publish more messages, so repeat until none are pending.
    for (let round = 0; this.pendingHandlers.size > 0; round++) {
      if (round === MAX_FLUSH_ROUNDS) {
        this.handlers.clear(); // Stops the loop, or Jest cannot continue.
        throw new Error(
          `flush() stopped after ${MAX_FLUSH_ROUNDS} rounds. Does a handler publish its own message type?`,
        );
      }
      await Promise.all(this.pendingHandlers);
    }
    if (this.handlerErrors.length > 0) {
      const errors = this.handlerErrors;
      this.handlerErrors = [];
      throw new AggregateError(errors, "One or more message handlers failed");
    }
  }
}
