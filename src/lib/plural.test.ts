import { expect, it } from "vitest";
import { plural } from "./plural";

it("picks the Russian plural form", () => {
  const f = (n: number) => plural(n, "заявка", "заявки", "заявок");
  expect([1, 3, 5, 11, 12, 21, 24, 111].map(f)).toEqual([
    "заявка", "заявки", "заявок", "заявок", "заявок", "заявка", "заявки", "заявок",
  ]);
});
