type Equals = (a: unknown, b: unknown) => boolean;

/** Ignores the message `id`, unless the expected message contains one. */
export function matchesMessage(
  equals: Equals,
  message: { id: unknown },
  expected: object,
): boolean {
  const comparesId =
    "asymmetricMatch" in expected ||
    ("id" in expected && expected.id !== undefined);
  return equals(comparesId ? message : { ...message, id: undefined }, expected);
}
