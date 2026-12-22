# jest-mq

![npm](https://img.shields.io/npm/v/jest-mq)
![ci](https://img.shields.io/github/actions/workflow/status/403-html/jest-mq/ci.yml?branch=main)
![node](https://img.shields.io/badge/node-20%2B-green)

**Prove that your message consumer survives duplicates, retries and reordered messages. No broker is necessary.**

Message brokers such as RabbitMQ, Kafka and SQS can deliver a message more than one time, or in a different order. Most unit tests deliver each message one time, in the correct order. `jest-mq` simulates the difficult cases in milliseconds.

It works in Jest and Vitest, and with each handler that is a function. You do not have to change your code or add an adapter.

## Quick start

```sh
npm install --save-dev jest-mq
```

```ts
import "jest-mq/matchers";

type Payment = { orderId: string; amount: number };

let charges: Payment[] = [];

const handlePayment = async (payment: Payment) => {
  charges.push(payment);
};

it("charges the customer one time", async () => {
  await expect(handlePayment).toBeIdempotent(
    { orderId: "1", amount: 10 },
    { state: () => charges },
  );
});
```

This test fails, because the handler does not look for duplicates:

```text
Expected the handler to be idempotent, but the second delivery changed the state:

  Array [
    Object {
      "amount": 10,
      "orderId": "1",
    },
+   Object {
+     "amount": 10,
+     "orderId": "1",
+   },
  ]
```

## Contents

- [Setup](#setup)
- [Test your handler](#test-your-handler)
  - [Duplicate messages](#duplicate-messages)
  - [Reordered messages](#reordered-messages)
  - [Retries and invalid messages](#retries-and-invalid-messages)
  - [Failures in the middle of the work](#failures-in-the-middle-of-the-work)
  - [Use your real client](#use-your-real-client)
- [Test with an in-memory queue](#test-with-an-in-memory-queue)
- [Queue matchers](#queue-matchers)
- [Limits](#limits)
- [License](#license)

## Setup

Import the matchers one time in your setup file. Select the import for your test runner:

| Test runner | Import |
|---|---|
| Jest | `import "jest-mq/matchers";` |
| Jest, with `expect` from `@jest/globals` or `injectGlobals: false` | `import "jest-mq/globals";` |
| Vitest 3, 4 or 5 | `import "jest-mq/vitest";` |

This is an example for Vitest:

```ts
// vitest.setup.ts
import "jest-mq/vitest";
```

```ts
// vitest.config.ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { setupFiles: ["./vitest.setup.ts"] },
});
```

`deliver`, `failOnce`, `MessageQueue` and `expectMessage` do not need a setup.

## Test your handler

These tools call your handler directly. Each delivery gets a new copy of the message.

Two options occur in many examples:

- `state` reads the side effects of the handler, for example the rows in a fake database. It must return plain data. It can be async.
- `reset` removes the side effects. It can be async.

### Duplicate messages

`toBeIdempotent(message, { state })` delivers the message two times. It passes when the second delivery does not change the state.

```ts
await expect(handlePayment).toBeIdempotent(message, {
  state: () => db.charges.all(),
});
```

Set `concurrent: true` to deliver the two messages at the same time. This finds handlers that do a check first and then insert:

```ts
await expect(handlePayment).toBeIdempotent(message, {
  state: () => db.charges.all(),
  reset: () => db.clear(),
  concurrent: true,
});
```

If one of the parallel deliveries fails, `jest-mq` delivers it again one time, as a broker does.

### Reordered messages

`toHandleAnyOrder(messages, { state, reset })` delivers the messages in all possible orders. It passes when each order gives the same state as the given order. Use 2 to 5 messages.

```ts
await expect(handleOrder).toHandleAnyOrder([created, paid, shipped], {
  state: () => db.orders.get("1"),
  reset: () => db.clear(),
});
```

An order also fails when the handler throws an error.

### Retries and invalid messages

`deliver(handler, messages, { maxAttempts })` delivers the messages one after the other. When the handler fails, it tries the message again immediately. After the last attempt, the message is a dead letter. The default for `maxAttempts` is `1`.

```ts
import { deliver } from "jest-mq";

const result = await deliver(handleOrder, [invalidOrder, validOrder], {
  maxAttempts: 3,
});

expect(result.delivered).toEqual([validOrder]);
expect(result.deadLetters).toEqual([
  { message: invalidOrder, attempts: 3, error: expect.any(Error) },
]);
```

`deliver` does not throw when a handler fails. Always check `deadLetters`.

### Failures in the middle of the work

`failOnce(fn)` wraps a dependency of your handler, so that the first call fails. All other calls work.

```ts
import { deliver, failOnce } from "jest-mq";

const charge = failOnce(payments.charge, { after: true });
const handler = createPaymentHandler({ charge });

const result = await deliver(handler, [message], { maxAttempts: 2 });

expect(result.deadLetters).toEqual([]);
expect(payments.all()).toHaveLength(1);
```

| Option | What the first call does |
|---|---|
| `after: false` (default) | It fails before it does the work. |
| `after: true` | It does the work and then fails, as when the response is lost. |

If `fn` uses `this`, bind it first: `failOnce(payments.charge.bind(payments))`.

### Use your real client

Write a small function that calls your handler in the same way as the client does. This is an example for KafkaJS:

```ts
const handler = (message: KafkaMessage) =>
  eachMessage({ topic: "orders", partition: 0, message });

await expect(handler).toBeIdempotent(message, { state });
```

### Tests that prove nothing

A test must be able to fail. Thus the matchers throw an error, also with `.not`, when:

- the first delivery fails
- the first delivery does not change the state
- `state` returns data that `jest-mq` cannot copy, for example functions

## Test with an in-memory queue

Use `MessageQueue` when you want to test the code that publishes and subscribes. Your application needs its own small broker interface. `MessageQueue` has the same shape, so you can use it in tests without a cast. Do not import `jest-mq` in production code.

```ts
// app/order.ts
export type Broker<T> = {
  publish: (message: T) => Promise<number> | number;
  subscribe: (
    messageType: string | undefined,
    handler: (message: T) => Promise<void> | void,
  ) => () => void;
  ack: (message: T) => void;
};

export type OrderCreated = { type: "order.created"; orderId: string };

export const publishOrder = (broker: Broker<OrderCreated>, orderId: string) =>
  broker.publish({ type: "order.created", orderId });
```

```ts
// app/order.test.ts
import { MessageQueue } from "jest-mq";
import { publishOrder, type OrderCreated } from "./order";

it("publishes order.created", async () => {
  const queue = new MessageQueue<OrderCreated>("orders");

  await publishOrder(queue, "order-123");

  expect(queue).toBeInQueue({ type: "order.created", orderId: "order-123" });
});
```

### `MessageQueue<T>`

| Method | Description |
|---|---|
| `publish(message)` | Adds a message and calls the subscribed handlers. Returns the number of the message in this queue, from `0`. |
| `subscribe(type, handler)` | Adds a handler for a message type. Use `undefined` for all types. Returns a function that removes the handler. |
| `flush()` | Waits for all handlers, also for messages that handlers publish. Throws an `AggregateError` if a handler failed. |
| `receiveMessage(type?, autoAck?)` | Removes and returns the first message of the type. With `autoAck: false`, the message stays in the queue. |
| `peek(type?)` | Returns the first message of the type. The message stays in the queue. |
| `ack(message)` | Acknowledges a message and removes it from the queue. |
| `nack(message)` | Moves a message to the dead letter queue. |
| `clear()` | Removes all messages, handlers and errors. |

- If a message has no `id`, the queue adds a number. If it has an `id`, the queue keeps it.
- A handler does not remove its message from the queue. Call `ack(message)` in the handler.
- Handlers and `receiveMessage` get a copy. A change to the copy does not change the queue.

### Dead letter queue

Set `autoDeadLetter: true` to move a message to the dead letter queue when its handler fails:

```ts
const queue = new MessageQueue<Order>("orders", { autoDeadLetter: true });

queue.subscribe("order.created", async (message) => {
  if (!message.orderId) throw new Error("invalid message");
});
queue.publish({ type: "order.created" });

await expect(queue.flush()).rejects.toThrow();
expect(queue).toBeInDeadLetterQueue({ type: "order.created" });
```

### `expectMessage({ queue, messageType, timeout? })`

Waits for a message of the type, removes it from the queue and returns it. The handlers of the message finish first. It rejects after `timeout` milliseconds (default: `3000`). It works with fake timers.

```ts
import { expectMessage } from "jest-mq";

const message = await expectMessage({ queue, messageType: "order.created" });
expect(message.orderId).toBe("order-123");
```

## Queue matchers

These matchers examine a `MessageQueue`. They compare the `id` only when the expected message has an `id`.

| Matcher | Passes when |
|---|---|
| `toBeInQueue(message)` | The message is in the queue, and nobody consumed it. |
| `toHaveEmptyQueue()` | The queue has no messages that wait. |
| `toHaveQueueSize(n)` | `n` messages wait in the queue. |
| `toHaveReceived(message)` | The message was consumed, with `autoAck` or with `ack()`. |
| `toHaveBeenAcked(message)` | The message was acknowledged with `ack()`. `autoAck` is not sufficient. |
| `toHaveOnlyTypes(types)` | Each published message has one of these types. |
| `toHavePublishedTimes(message, n)` | The message was published exactly `n` times. |
| `toBeInDeadLetterQueue(message)` | The message is in the dead letter queue. |
| `toHaveDeadLetterQueueSize(n)` | The dead letter queue has `n` messages. |

`toHaveOnlyTypes` and `toHavePublishedTimes` include messages that wait, consumed messages and dead letters.

## Limits

`jest-mq` is for unit tests. It is not a broker emulator.

- It does not simulate partitions, consumer groups, visibility timeouts or network behavior.
- `concurrent: true` finds races only at the points where your handler waits (`await`). A fake database does not show the locks and transactions of a real database.

For these cases, add a small number of integration tests with a real broker and a real database.

## License

[MIT](LICENSE)
