import { beforeEach, describe, expect, it } from "vitest";
import "../vitest.mjs";
import { deliver, expectMessage, failOnce, MessageQueue } from "../index.js";

interface Order {
  type: string;
  id: string;
}
const order: Order = { type: "order.created", id: "1" };
const other: Order = { type: "order.created", id: "2" };

describe("queue matchers", () => {
  let queue: MessageQueue<Order>;
  beforeEach(() => {
    queue = new MessageQueue<Order>("orders");
  });

  it("examines messages that wait", () => {
    expect(queue).toHaveEmptyQueue();
    queue.publish(order);

    expect(queue).toBeInQueue(order);
    expect(queue).toBeInQueue(expect.objectContaining({ id: "1" }));
    expect(queue).not.toBeInQueue(other);
    expect(queue).not.toHaveEmptyQueue();
    expect(queue).toHaveQueueSize(1);
    expect(queue).toHaveOnlyTypes(["order.created"]);
    expect(queue).toHavePublishedTimes(order, 1);
  });

  it("examines consumed messages and dead letters", () => {
    queue.publish(order);
    queue.publish(other);
    queue.ack(queue.peek()!);
    queue.nack(queue.peek()!);

    expect(queue).toHaveReceived(order);
    expect(queue).toHaveBeenAcked(order);
    expect(queue).not.toHaveBeenAcked(other);
    expect(queue).toBeInDeadLetterQueue(other);
    expect(queue).toHaveDeadLetterQueueSize(1);
  });

  it("compares the contents of Map", () => {
    const stock = new MessageQueue("stock");
    stock.publish({ items: new Map([["a", 1]]) });

    expect(stock).not.toBeInQueue({ items: new Map([["a", 2]]) });
  });

  it("shows the expected and the received message", () => {
    queue.publish(other);

    expect(() => expect(queue).toBeInQueue(order)).toThrow(
      /Expected message to be in queue:[^]*"id": "1"[^]*Received:[^]*"id": "2"/,
    );
  });
});

describe("handler matchers", () => {
  let orders: Order[];
  const state = () => orders;
  const reset = () => void (orders = []);
  beforeEach(reset);

  const saveAlways = async (message: Order) => void orders.push(message);
  const saveOnce = async (message: Order) => {
    if (!orders.some(({ id }) => id === message.id)) orders.push(message);
  };

  it("supports toBeIdempotent", async () => {
    await expect(saveOnce).toBeIdempotent(order, { state });
    reset();
    await expect(saveAlways).not.toBeIdempotent(order, { state });
    reset();
    await expect(
      expect(saveAlways).toBeIdempotent(order, { state }),
    ).rejects.toThrow("the second delivery changed the state");
  });

  it("supports toHandleAnyOrder", async () => {
    await expect(saveAlways).not.toHandleAnyOrder([order, other], {
      state,
      reset,
    });
  });

  it("supports deliver, failOnce and expectMessage", async () => {
    const result = await deliver(failOnce(saveOnce), [order], {
      maxAttempts: 2,
    });
    expect(result.deadLetters).toEqual([]);

    const queue = new MessageQueue<Order>("orders");
    queue.publish(order);
    await expect(
      expectMessage({ queue, messageType: "order.created" }),
    ).resolves.toEqual(order);
  });
});
