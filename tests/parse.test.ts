import { describe, expect, it } from "vitest";
import { parseRules } from "@/lib/gifts/parse";

const today = new Date(Date.UTC(2026, 11, 3)); // Thursday 3 Dec 2026

describe("parseRules", () => {
  it("reads a one-off request", () => {
    const p = parseRules('send Tolu $20 for her birthday on Friday "Happy birthday, sis"', today);
    expect(p).toMatchObject({ person: "Tolu", amount: "20", date: "2026-12-04", occasion: "birthday", message: "Happy birthday, sis" });
    expect(p.unknown).toEqual([]);
  });
  it("reads a dated occasion", () => {
    expect(parseRules("Mum's birthday 14 March, $25", today)).toMatchObject({ person: "Mum", amount: "25", date: "2027-03-14" });
  });
  it("reads Christmas", () => {
    expect(parseRules("Christmas for Ada, 15 dollars", today)).toMatchObject({ date: "2026-12-25", amount: "15" });
  });
  it("lists what it could not read", () => {
    expect(parseRules("something nice", today).unknown).toEqual(["person", "amount", "date"]);
  });
  it("reads today and tomorrow", () => {
    expect(parseRules("give Kemi $5 today", today).date).toBe("2026-12-03");
    expect(parseRules("give Kemi $5 tomorrow", today).date).toBe("2026-12-04");
  });
});
