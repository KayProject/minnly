import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

function key() {
  const hex = process.env.GIFT_SECRET_KEY;
  if (!hex || hex.length !== 64) throw new Error("GIFT_SECRET_KEY must be 32 bytes of hex");
  return Buffer.from(hex, "hex");
}

/** AES-256-GCM. Output: iv (12) | tag (16) | ciphertext. */
export function seal(plain: string): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]);
}

export function open(sealed: Buffer): string {
  const d = createDecipheriv("aes-256-gcm", key(), sealed.subarray(0, 12));
  d.setAuthTag(sealed.subarray(12, 28));
  return Buffer.concat([d.update(sealed.subarray(28)), d.final()]).toString("utf8");
}

export const token = (bytes = 32) => randomBytes(bytes).toString("base64url");
