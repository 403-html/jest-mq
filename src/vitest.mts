import { expect } from "vitest";
import { queueMatchers } from "./matchers/definitions.js";
import type { QueueMatchers } from "./matchers/types.js";

// All Vitest versions build their Assertion type on Chai.Assertion.
declare global {
  namespace Chai {
    interface Assertion extends QueueMatchers<void> {
      toHaveEmptyQueue(): void;
    }
  }
}

expect.extend(queueMatchers);
