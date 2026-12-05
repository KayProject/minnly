import { describe, expect, it } from "vitest";
import { pinParams } from "@/lib/chain/read";

const f = { block: 100n, at: 1_000 };
const tx = { to: "0x0000000000000000000000000000000000000001", data: "0x" };

describe("reads after an agent transaction", () => {
  it("never read below the confirmed block", () => {
    expect(pinParams("eth_call", [tx, "latest"], 90n, f, 2_000)).toEqual([tx, "0x64"]);
    expect(pinParams("eth_estimateGas", [tx], 90n, f, 2_000)).toEqual([tx, "0x64"]);
    expect(pinParams("eth_getTransactionCount", ["0xabc", "pending"], 99n, f, 2_000)).toEqual(["0xabc", "0x64"]);
    expect(pinParams("eth_getStorageAt", ["0xabc", "0x0"], 50n, f, 2_000)).toEqual(["0xabc", "0x0", "0x64"]);
  });
  it("still see newer blocks from others", () => {
    expect(pinParams("eth_call", [tx, "latest"], 120n, f, 2_000)).toEqual([tx, "0x78"]);
  });
  it("leave explicit blocks, other methods and old floors alone", () => {
    expect(pinParams("eth_call", [tx, "0x10"], 90n, f, 2_000)).toEqual([tx, "0x10"]);
    expect(pinParams("eth_sendRawTransaction", ["0xdead"], 90n, f, 2_000)).toEqual(["0xdead"]);
    expect(pinParams("eth_call", [tx, "latest"], 90n, f, 1_000 + 61_000)).toEqual([tx, "latest"]);
    expect(pinParams("eth_call", [tx, "latest"], 90n, null, 2_000)).toEqual([tx, "latest"]);
  });
});
