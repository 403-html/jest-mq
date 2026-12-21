/** Copies plain objects and arrays. Other values (Date, class instances) stay shared. */
export function copyPlain<V>(value: V, seen = new Map<unknown, unknown>()): V {
  if (typeof value !== "object" || value === null) return value;
  if (seen.has(value)) return seen.get(value) as V;

  if (Array.isArray(value)) {
    const list: unknown[] = [];
    seen.set(value, list);
    value.forEach((item, index) => (list[index] = copyPlain(item, seen)));
    return list as V;
  }

  // Compare by depth, because Jest runs tests in a realm with its own Object.
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== null && Object.getPrototypeOf(prototype) !== null) {
    return value;
  }

  const copy = { ...value } as Record<string, unknown>;
  seen.set(value, copy);
  for (const key of Object.keys(copy)) copy[key] = copyPlain(copy[key], seen);
  return copy as V;
}
