import "../matchers";
import { expectMessage, MessageQueue } from "..";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface OrderCreated {
  type: "order.created";
  id: string;
  items: { sku: string }[];
}
const order: OrderCreated = {
  type: "order.created",
  id: "order-1",
  items: [{ sku: "a" }],
};

describe("flush with chained messages", () => {
  it("waits for messages that handlers publish", async () => {
    const queue = new MessageQueue("test");
    const done = jest.fn();
    queue.subscribe("first", () => void queue.publish({ type: "second" }));
    queue.subscribe("second", () => wait(10).then(done));

    queue.publish({ type: "first" });
    await queue.flush();

    expect(done).toHaveBeenCalledTimes(1);
  });

  it("reports errors of chained handlers", async () => {
    const queue = new MessageQueue("test");
    queue.subscribe("first", () => void queue.publish({ type: "second" }));
    queue.subscribe("second", async () => {
      await wait(10);
      throw new Error("chained");
    });

    queue.publish({ type: "first" });

    await expect(queue.flush()).rejects.toMatchObject({
      errors: [new Error("chained")],
    });
  });

  it("stops when a handler publishes its own type forever", async () => {
    const queue = new MessageQueue("test");
    queue.subscribe("loop", () => void queue.publish({ type: "loop" }));

    queue.publish({ type: "loop" });

    await expect(queue.flush()).rejects.toThrow("flush() stopped after");
  });
});

describe("message id", () => {
  it("keeps the payload id and returns the message count", () => {
    const queue = new MessageQueue<OrderCreated>("test");

    expect(queue.publish(order)).toBe(0);

    const id: string = queue.peek()!.id;
    expect(id).toBe("order-1");
  });

  it("compares the id only when the expected message has one", () => {
    const queue = new MessageQueue("test");
    queue.publish({ type: "a", id: "1" });

    expect(queue).toBeInQueue({ type: "a" });
    expect(queue).toBeInQueue({ type: "a", id: "1" });
    expect(queue).toBeInQueue(expect.objectContaining({ id: "1" }));
    expect(queue).not.toBeInQueue({ type: "a", id: "2" });
  });

  it("acks the correct delivery when two messages have the same id", () => {
    const queue = new MessageQueue("test");
    queue.publish({ type: "a", id: "same", n: 1 });
    queue.publish({ type: "b", id: "same", n: 2 });

    queue.ack(queue.peek("b")!);

    expect(queue).toHaveBeenAcked({ type: "b", n: 2 });
    expect(queue).toBeInQueue({ type: "a", n: 1 });
  });

  it("acks a copied message by its id", () => {
    const queue = new MessageQueue("test");
    queue.publish({ type: "a" });

    queue.ack({ ...queue.peek()! });

    expect(queue).toHaveEmptyQueue();
  });
});

describe("message isolation", () => {
  it("keeps the stored message when others change their copy", async () => {
    const queue = new MessageQueue<OrderCreated>("test");
    const payload = { ...order, items: [{ sku: "a" }] };
    const second = jest.fn();
    queue.subscribe("order.created", (message) => {
      message.items[0].sku = "changed";
    });
    queue.subscribe("order.created", second);

    queue.publish(payload);
    payload.items[0].sku = "changed";
    await queue.flush();
    queue.peek()!.items[0].sku = "changed";

    expect(second).toHaveBeenCalledWith(order);
    expect(queue).toBeInQueue(order);
  });

  it("supports class instances and circular payloads", () => {
    class Money {
      constructor(private amount: number) {}
      format() {
        return `${this.amount} EUR`;
      }
    }
    const node: Record<string, unknown> = { price: new Money(5) };
    node.self = node;
    const queue = new MessageQueue("test");

    queue.publish({ type: "a", node });

    const received = queue.receiveMessage()!.node as typeof node;
    expect((received.price as Money).format()).toBe("5 EUR");
    expect(received.self).toBe(received);
  });
});

describe("Map and Set payloads", () => {
  it("compares their contents", () => {
    const queue = new MessageQueue("test");
    queue.publish({
      type: "a",
      tags: new Set(["x"]),
      stock: new Map([["s", 1]]),
    });

    const expected = (tag: string, count: number) => ({
      type: "a",
      tags: new Set([tag]),
      stock: new Map([["s", count]]),
    });
    expect(queue).toBeInQueue(expected("x", 1));
    expect(queue).not.toBeInQueue(expected("y", 1));
    expect(queue).not.toBeInQueue(expected("x", 2));
    expect(queue).toHavePublishedTimes(expected("y", 1), 0);
  });
});

describe("clear", () => {
  it("ignores handlers and errors from before the clear", async () => {
    const queue = new MessageQueue("test", { autoDeadLetter: true });
    const notStarted = jest.fn();
    queue.subscribe("slow", async () => {
      await wait(10);
      throw new Error("old");
    });
    queue.publish({ type: "slow" });
    await Promise.resolve();
    queue.subscribe("late", notStarted);
    queue.publish({ type: "late" });

    queue.clear();
    queue.publish({ type: "new" });
    await wait(20);

    await expect(queue.flush()).resolves.toBeUndefined();
    expect(queue).toBeInQueue({ type: "new" });
    expect(notStarted).not.toHaveBeenCalled();
  });
});

describe("dead letters in matchers", () => {
  it("counts dead-lettered messages as published", () => {
    const queue = new MessageQueue("test");
    queue.publish({ type: "bad" });
    queue.nack(queue.peek()!);

    expect(queue).toHavePublishedTimes({ type: "bad" }, 1);
    expect(queue).not.toHaveOnlyTypes(["good"]);
  });
});

describe("receiveMessage", () => {
  it("uses an empty string as a type", () => {
    const queue = new MessageQueue("test");
    queue.publish({ type: "a" });

    expect(queue.receiveMessage("")).toBeUndefined();
  });
});

describe("expectMessage", () => {
  afterEach(() => jest.useRealTimers());

  it("works with fake timers", async () => {
    jest.useFakeTimers();
    const queue = new MessageQueue("test");
    queue.publish({ type: "early" });
    const early = expectMessage({ queue, messageType: "early" });
    const late = expectMessage({ queue, messageType: "late" });
    const never = expectMessage({ queue, messageType: "never", timeout: 50 });
    queue.publish({ type: "late" });

    await expect(early).resolves.toMatchObject({ type: "early" });
    await expect(late).resolves.toMatchObject({ type: "late" });
    jest.advanceTimersByTime(50);
    await expect(never).rejects.toThrow("Timeout waiting");
    expect(jest.getTimerCount()).toBe(0);
  });

  it("lets a handler ack the message first", async () => {
    const queue = new MessageQueue("test");
    queue.subscribe("a", async (message) => {
      await wait(5);
      queue.ack(message);
    });
    queue.publish({ type: "a" });

    await expect(
      expectMessage({ queue, messageType: "a", timeout: 30 }),
    ).rejects.toThrow("Timeout waiting");
    expect(queue).toHaveBeenAcked({ type: "a" });
  });
});
