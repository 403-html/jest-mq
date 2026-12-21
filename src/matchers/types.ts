/** Reads the side effects of a handler as plain data. */
type ReadState = () => unknown;
type Reset = () => unknown;

export type IdempotentOptions =
  | { state: ReadState; concurrent?: false }
  | { state: ReadState; concurrent: true; reset: Reset };

export interface AnyOrderOptions {
  state: ReadState;
  reset: Reset;
}

export interface QueueMatchers<R> {
  toBeInQueue(expectedMessage: object): R;
  toBeInDeadLetterQueue(expectedMessage: object): R;
  toHaveBeenAcked(expectedMessage: object): R;
  toHaveOnlyTypes(expectedTypes: string[]): R;
  toHavePublishedTimes(expectedMessage: object, expectedCount: number): R;
  toHaveQueueSize(expectedCount: number): R;
  toHaveDeadLetterQueueSize(expectedCount: number): R;
  toHaveReceived(expectedMessage: object): R;
  toBeIdempotent<M>(message: M, options: IdempotentOptions): Promise<void>;
  toHandleAnyOrder<M>(
    messages: readonly M[],
    options: AnyOrderOptions,
  ): Promise<void>;
}
