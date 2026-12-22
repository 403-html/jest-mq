# Changelog

## Unreleased

### Added

- `jest-mq/vitest`, registers the matchers for `expect` from Vitest 3, 4 and 5

### Changed

- The types of the matchers do not need `@types/jest`
- Node 20 and 22 are supported. Before, Node 24.12 was necessary

## v1.5.0

### Added

- `toBeIdempotent`, delivers a message two times and compares the state. With `concurrent: true`, it delivers the messages at the same time
- `toHandleAnyOrder`, delivers up to 5 messages in all orders and compares the state
- `deliver`, delivers messages to a handler with retries and dead letters
- `failOnce`, makes the first call of a dependency fail, before or after its work

### Changed

- New README structure: handler tests come first

### Fixed

- `ack` and `nack` accept the message type of your app, so `MessageQueue` matches a broker interface in strict TypeScript
- Matchers compare the contents of `Map` and `Set`. Before, all `Map` and `Set` values were equal

## v1.4.0

### Added

- `jest-mq/globals`, registers the matchers for `expect` from `@jest/globals`
- Message types can be a TypeScript `interface`

### Fixed

- `flush()` waits for messages that handlers publish, and reports their errors
- `publish()` keeps the `id` of the payload; before, a number replaced it. For untyped queues, the type of `id` is now `string | number`
- `toHavePublishedTimes` and `toHaveOnlyTypes` include dead-lettered messages
- `clear()` ignores handlers and errors from before the clear
- `expectMessage` works with Jest fake timers
- Handlers and `receiveMessage` get a copy, so they cannot change stored messages
- `receiveMessage("")` does not return messages of other types

## v1.2.2

### Added

- 5 new matchers: `toHaveReceived`, `toHaveBeenAcked`, `toHaveQueueSize`, `toHaveOnlyTypes`, `toHavePublishedTimes`
- `MessageQueueAdapter<T>` interface, structural contract for broker ports; keeps `jest-mq` out of production imports
- `peek(type?)` on `MessageQueue<T>`, reads without consuming
- `expectMessage({ queue, messageType, timeout? })` exported from package root
- Dedicated `ackedMessages` list, enables `toHaveBeenAcked` to distinguish explicit acks from `autoAck`

### Changed

- `getQueue()` return type now includes `ackedMessages`
- `clear()` now resets `ackedMessages`
- `.DS_Store` added to `.gitignore`

## v1.0.0

- Added handler tracking and async-safe dispatch in `MessageQueue`.
- Added `flush()` to await handlers and surface handler errors.
- Added local quality gate scripts and updated tests/snapshots.
