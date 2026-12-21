import { deliver, failOnce } from "..";

describe("failOnce", () => {
  it("fails before the first call and then works", async () => {
    const charge = jest.fn(async (amount: number) => `paid ${amount}`);
    const flaky = failOnce(charge);

    await expect(async () => flaky(5)).rejects.toThrow("simulated failure");
    expect(charge).not.toHaveBeenCalled();

    await expect(flaky(5)).resolves.toBe("paid 5");
    await expect(flaky(6)).resolves.toBe("paid 6");
  });

  it("fails after the first call when `after` is true", async () => {
    const charge = jest.fn(async (amount: number) => `paid ${amount}`);
    const flaky = failOnce(charge, { after: true });

    await expect(flaky(5)).rejects.toThrow("simulated failure");
    expect(charge).toHaveBeenCalledWith(5);

    await expect(flaky(5)).resolves.toBe("paid 5");
  });

  it.each([{ after: true }, { after: false }])(
    "throws immediately for a function that is not async: %p",
    (options) => {
      const flaky = failOnce((value: number) => value * 2, options);

      expect(() => flaky(2)).toThrow("simulated failure");
      expect(flaky(2)).toBe(4);
    },
  );

  it("returns a rejected promise for an async function", async () => {
    const flaky = failOnce(async () => "ok");

    await expect(flaky().catch(() => "caught")).resolves.toBe("caught");
  });

  it("shows the real error when the function itself fails", async () => {
    const flaky = failOnce(() => Promise.reject(new Error("card declined")), {
      after: true,
    });

    await expect(flaky()).rejects.toThrow("card declined");
  });

  it("keeps `this`", async () => {
    const account = {
      balance: 10,
      add(amount: number) {
        return (this.balance += amount);
      },
    };
    account.add = failOnce(account.add);

    expect(() => account.add(5)).toThrow("simulated failure");
    expect(account.add(5)).toBe(15);
  });

  it("finds a consumer that pays two times after a lost response", async () => {
    const payments: string[] = [];
    const charge = failOnce(async (id: string) => void payments.push(id), {
      after: true,
    });

    const result = await deliver((id: string) => charge(id), ["order-1"], {
      maxAttempts: 2,
    });

    expect(result.deadLetters).toEqual([]);
    expect(payments).toEqual(["order-1", "order-1"]);
  });
});
