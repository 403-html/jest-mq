/**
 * Wraps a dependency of a handler, so that its first call fails. With `after`,
 * the function does its work first, as when the response is lost.
 */
export function failOnce<This, Args extends unknown[], Result>(
  fn: (this: This, ...args: Args) => Result,
  { after = false }: { after?: boolean } = {},
): (this: This, ...args: Args) => Result {
  let hasFailed = false;

  return function (this: This, ...args: Args): Result {
    if (hasFailed) return fn.apply(this, args);
    hasFailed = true;

    const error = new Error("failOnce: simulated failure");
    if (!after) {
      if (fn.constructor.name !== "AsyncFunction") throw error;
      return Promise.reject(error) as Result;
    }

    const result = fn.apply(this, args);
    if (!isPromiseLike(result)) throw error;
    return result.then(() => Promise.reject(error)) as Result;
  };
}

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return typeof (value as PromiseLike<unknown> | null)?.then === "function";
}
