import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

/**
 * AES-256-GCM for the Substack session cookie at rest.
 * COOKIE_ENCRYPTION_KEY must be 64 hex chars (32 bytes), e.g. from:
 *   openssl rand -hex 32
 */

function key(): Buffer {
  const hex = process.env.COOKIE_ENCRYPTION_KEY;
  if (!hex || hex.length !== 64) {
    throw new Error("COOKIE_ENCRYPTION_KEY env var must be 64 hex chars (openssl rand -hex 32)");
  }
  return Buffer.from(hex, "hex");
}

export function encrypt(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return [iv.toString("base64"), enc.toString("base64"), cipher.getAuthTag().toString("base64")].join(".");
}

export function decrypt(payload: string): string {
  const [iv, data, tag] = payload.split(".").map((p) => Buffer.from(p, "base64"));
  const decipher = createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}
