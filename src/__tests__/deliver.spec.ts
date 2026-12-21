import { deliver } from "..";

type Order = { id: string; items?: string[] };

describe("deliver", () => {
  it("delivers messages one after the other, in order", async () => {
    const log: string[] = [];
    const handler = async ({ id }: Order) => {
      log.push(`start ${id}`);
      await new Promise((resolve) => setTimeout(resolve, 1));
      log.push(`end ${id}`);
    };

    const result = await deliver(handler, [{ id: "1" }, { id: "2" }]);

    expect(log).toEqual(["start 1", "end 1", "start 2", "end 2"]);
    expect(result).toEqual({
      delivered: [{ id: "1" }, { id: "2" }],
      deadLetters: [],
    });
  });

  it("delivers a message again until the handler succeeds", async () => {
    const handler = jest
      .fn<Promise<void>, [Order]>()
      .mockRejectedValueOnce(new Error("first"))
      .mockResolvedValue(undefined);

    const result = await deliver(handler, [{ id: "1" }], { maxAttempts: 3 });

    expect(handler).toHaveBeenCalledTimes(2);
    expect(result.delivered).toEqual([{ id: "1" }]);
    expect(result.deadLetters).toEqual([]);
  });

  it("dead-letters a message after the last attempt and continues", async () => {
    const handler = ({ id }: Order) => {
      if (id === "bad") throw new Error("invalid order");
    };

    const result = await deliver(handler, [{ id: "bad" }, { id: "good" }], {
      maxAttempts: 3,
    });

    expect(result).toEqual({
      delivered: [{ id: "good" }],
      deadLetters: [
        { message: { id: "bad" }, attempts: 3, error: expect.any(Error) },
      ],
    });
    expect(result.deadLetters[0].error.message).toBe("invalid order");
  });

  it("makes one attempt by default", async () => {
    const handler = jest.fn(() => Promise.reject("not an Error object"));

    const result = await deliver(handler, [{ id: "1" }]);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(result.deadLetters[0].error).toEqual(
      new Error("not an Error object"),
    );
  });

  it("gives each attempt a new copy of the message", async () => {
    const seen: number[] = [];
    const message: Order = { id: "1", items: ["a"] };
    const handler = ({ items }: Order) => {
      seen.push(items!.length);
      items!.push("changed");
      throw new Error("again");
    };

    const result = await deliver(handler, [message], { maxAttempts: 2 });

    expect(seen).toEqual([1, 1]);
    expect(result.deadLetters[0].message).toEqual({ id: "1", items: ["a"] });
  });

  it.each([0, -1, 1.5, NaN, Infinity])(
    "rejects maxAttempts: %p",
    async (maxAttempts) => {
      await expect(
        deliver(() => {}, [{ id: "1" }], { maxAttempts }),
      ).rejects.toThrow("maxAttempts must be a positive integer");
    },
  );
});
