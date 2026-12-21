import { expect } from "@jest/globals";
import { queueMatchers } from "./matchers/definitions";
import type { QueueMatchers } from "./matchers/types";

declare module "expect" {
  interface Matchers<
    R extends void | Promise<void>,
    T = unknown,
  > extends QueueMatchers<R> {
    toHaveEmptyQueue(this: Matchers<R, T>): R;
  }
}

expect.extend(queueMatchers);
