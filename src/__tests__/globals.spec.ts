import { describe, expect, it } from "@jest/globals";
import "../globals";
import { MessageQueue } from "..";

describe("jest-mq/globals", () => {
  it("adds the matchers to the expect of @jest/globals", () => {
    const queue = new MessageQueue("test");
    queue.publish({ type: "a" });

    expect(queue).toBeInQueue({ type: "a" });
    expect(queue).not.toHaveEmptyQueue();
  });
});
