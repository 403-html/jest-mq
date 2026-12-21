import "../matchers";

type Payment = { orderId: string };
const message: Payment = { orderId: "1" };
const tick = () => new Promise((resolve) => setTimeout(resolve, 1));

describe("toBeIdempotent", () => {
  let charges: string[];
  const state = () => charges;
  const reset = () => void (charges = []);
  beforeEach(reset);

  const chargeAlways = async ({ orderId }: Payment) => {
    charges.push(orderId);
  };
  const chargeOnce = async ({ orderId }: Payment) => {
    if (!charges.includes(orderId)) charges.push(orderId);
  };
  // The check and the insert are two steps, so parallel deliveries can race.
  const checkThenInsert = async ({ orderId }: Payment) => {
    const exists = charges.includes(orderId);
    await tick();
    if (!exists) charges.push(orderId);
  };

  it("passes when the second delivery changes nothing", async () => {
    await expect(chargeOnce).toBeIdempotent(message, { state });
  });

  it("shows the state change of the second delivery", async () => {
    await expect(
      expect(chargeAlways).toBeIdempotent(message, { state }),
    ).rejects.toThrowErrorMatchingSnapshot();
  });

  it("supports .not", async () => {
    await expect(chargeAlways).not.toBeIdempotent(message, { state });
    reset();
    await expect(
      expect(chargeOnce).not.toBeIdempotent(message, { state }),
    ).rejects.toThrowErrorMatchingSnapshot();
  });

  it("compares Map and Set state, not only references", async () => {
    const visits = new Map<string, Set<number>>();
    const visit = ({ orderId }: Payment) => {
      const set = visits.get(orderId) ?? new Set();
      visits.set(orderId, set.add(set.size));
    };

    await expect(visit).not.toBeIdempotent(message, { state: () => visits });
  });

  it("waits for async state", async () => {
    await expect(chargeOnce).toBeIdempotent(message, {
      state: async () => {
        await tick();
        return charges;
      },
    });
  });

  it("fails when the second delivery throws", async () => {
    const throwOnDuplicate = ({ orderId }: Payment) => {
      if (charges.includes(orderId)) throw new Error("duplicate key");
      charges.push(orderId);
    };

    await expect(
      expect(throwOnDuplicate).toBeIdempotent(message, { state }),
    ).rejects.toThrow("The second delivery failed: duplicate key");
  });

  it("gives each delivery a new copy of the message", async () => {
    const seen: string[] = [];
    await expect(async (payment: Payment) => {
      seen.push(payment.orderId);
      await chargeOnce(payment);
      payment.orderId = "changed";
    }).toBeIdempotent(message, { state });

    expect(seen).toEqual(["1", "1"]);
  });

  describe("concurrent", () => {
    it("finds a check-then-insert race", async () => {
      await expect(checkThenInsert).toBeIdempotent(message, { state });
      reset();
      await expect(checkThenInsert).not.toBeIdempotent(message, {
        state,
        reset,
        concurrent: true,
      });
    });

    it("delivers a message again when one parallel delivery fails", async () => {
      const uniqueKey = async ({ orderId }: Payment) => {
        const exists = charges.includes(orderId);
        await tick();
        if (exists) return;
        if (charges.includes(orderId)) throw new Error("duplicate key");
        charges.push(orderId);
      };

      await expect(uniqueKey).toBeIdempotent(message, {
        state,
        reset,
        concurrent: true,
      });
    });

    it("needs `reset`", async () => {
      await expect(
        expect(chargeOnce).toBeIdempotent(message, {
          state,
          concurrent: true,
        } as never),
      ).rejects.toThrow("`reset` must be a function");
    });
  });

  describe("tests that prove nothing are errors, also with .not", () => {
    it.each([
      ["no state", chargeOnce, {}, "`state` must be a function"],
      ["no handler", "text", { state }, "expects a handler function"],
      [
        "state that never changes",
        chargeOnce,
        { state: () => "wrong table" },
        "The first delivery did not change the state",
      ],
      [
        "state with functions",
        chargeOnce,
        { state: () => ({ read: () => charges }) },
        "`state` must return plain data",
      ],
      [
        "a handler that always fails",
        () => Promise.reject(new Error("no database")),
        { state },
        "The first delivery failed: no database",
      ],
    ])("%s", async (_name, handler, options, error) => {
      await expect(
        expect(handler).toBeIdempotent(message, options as never),
      ).rejects.toThrow(error);
      await expect(
        expect(handler).not.toBeIdempotent(message, options as never),
      ).rejects.toThrow(error);
    });
  });
});
