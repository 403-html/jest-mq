export interface QueueMatchers<R> {
  toBeInQueue(expectedMessage: object): R;
  toBeInDeadLetterQueue(expectedMessage: object): R;
  toHaveBeenAcked(expectedMessage: object): R;
  toHaveOnlyTypes(expectedTypes: string[]): R;
  toHavePublishedTimes(expectedMessage: object, expectedCount: number): R;
  toHaveQueueSize(expectedCount: number): R;
  toHaveDeadLetterQueueSize(expectedCount: number): R;
  toHaveReceived(expectedMessage: object): R;
}
