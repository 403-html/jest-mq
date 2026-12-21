import "../matchers";

type Event = { type: string; version: number };
const created: Event = { type: "created", version: 1 };
const paid: Event = { type: "paid", version: 2 };
const shipped: Event = { type: "shipped", version: 3 };

describe("toHandleAnyOrder", () => {
  let order: { status: string; version: number } | undefined;
  const state = () => order;
  const reset = () => void (order = undefined);

  const lastMessageWins = ({ type, version }: Event) => {
    order = { status: type, version };
  };
  const newestVersionWins = ({ type, version }: Event) => {
    if (!order || version > order.version) order = { status: type, version };
  };

  it("passes when each order gives the same state", async () => {
    const handler = jest.fn(newestVersionWins);

    await expect(handler).toHandleAnyOrder([created, paid, shipped], {
      state,
      reset,
    });

    const orders = new Set<string>();
    for (let start = 0; start < handler.mock.calls.length; start += 3) {
      const calls = handler.mock.calls.slice(start, start + 3);
      orders.add(calls.map(([event]) => event.version).join());
    }
    expect(orders.size).toBe(6);
  });

  it("names the order that gives a different state", async () => {
    await expect(
      expect(lastMessageWins).toHandleAnyOrder([created, paid], {
        state,
        reset,
      }),
    ).rejects.toThrowErrorMatchingSnapshot();
  });

  it("names the order in which the handler fails", async () => {
    const needsOrder = (event: Event) => {
      if (event.type === "paid" && !order) throw new Error("unknown order");
      newestVersionWins(event);
    };

    await expect(
      expect(needsOrder).toHandleAnyOrder([created, paid], { state, reset }),
    ).rejects.toThrowErrorMatchingSnapshot();
  });

  it("supports .not", async () => {
    await expect(lastMessageWins).not.toHandleAnyOrder([created, paid], {
      state,
      reset,
    });
    await expect(
      expect(newestVersionWins).not.toHandleAnyOrder([created, paid], {
        state,
        reset,
      }),
    ).rejects.toThrowErrorMatchingSnapshot();
  });

  it.each([
    ["one message", [created], { state, reset }, "2 to 5 messages"],
    ["six messages", Array(6).fill(paid), { state, reset }, "2 to 5 messages"],
    ["no reset", [created, paid], { state }, "`reset` must be a function"],
    [
      "state that never changes",
      [created, paid],
      { state: () => "wrong table", reset },
      "The messages did not change the state",
    ],
  ])("rejects a test with %s", async (_name, messages, options, error) => {
    await expect(
      expect(newestVersionWins).toHandleAnyOrder(messages, options as never),
    ).rejects.toThrow(error);
  });

  it("fails when the given order does not work", async () => {
    await expect(
      expect(() => {
        throw new Error("no database");
      }).not.toHandleAnyOrder([created, paid], { state, reset }),
    ).rejects.toThrow("The given order failed: no database");
  });
});
