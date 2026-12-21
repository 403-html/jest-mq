import { toBeIdempotent } from "./toBeIdempotent";
import { toHandleAnyOrder } from "./toHandleAnyOrder";
import { toBeInQueue } from "./toBeInQueue";
import { toBeInDeadLetterQueue } from "./toBeInDeadLetterQueue";
import { toHaveEmptyQueue } from "./toHaveEmptyQueue";
import { toHaveBeenAcked } from "./toHaveBeenAcked";
import { toHaveOnlyTypes } from "./toHaveOnlyTypes";
import { toHavePublishedTimes } from "./toHavePublishedTimes";
import { toHaveQueueSize } from "./toHaveQueueSize";
import { toHaveDeadLetterQueueSize } from "./toHaveDeadLetterQueueSize";
import { toHaveReceived } from "./toHaveReceived";

export const queueMatchers = {
  toBeInQueue,
  toBeInDeadLetterQueue,
  toHaveEmptyQueue,
  toHaveBeenAcked,
  toHaveOnlyTypes,
  toHavePublishedTimes,
  toHaveQueueSize,
  toHaveDeadLetterQueueSize,
  toHaveReceived,
  toBeIdempotent,
  toHandleAnyOrder,
};
