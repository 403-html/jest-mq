import type { MatcherContext } from "./types";

/** Compares values as `toEqual` does, also the contents of Map and Set. */
export function equalValues(
  { equals, utils }: MatcherContext,
  actual: unknown,
  expected: unknown,
): boolean {
  return equals(actual, expected, [utils.iterableEquality]);
}

/** Ignores the message `id`, unless the expected message contains one. */
export function matchesMessage(
  context: MatcherContext,
  message: { id: unknown },
  expected: object,
): boolean {
  const comparesId =
    "asymmetricMatch" in expected ||
    ("id" in expected && expected.id !== undefined);
  return equalValues(
    context,
    comparesId ? message : { ...message, id: undefined },
    expected,
  );
}
