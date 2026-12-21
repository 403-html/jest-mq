import { queueMatchers } from "./definitions";
import type { QueueMatchers } from "./types";

declare global {
  namespace jest {
    interface Matchers<R> extends QueueMatchers<R> {
      toHaveEmptyQueue(): R;
    }
  }
}

expect.extend(queueMatchers);
