import { createHmac } from "node:crypto";

// Codes of an authenticator app (RFC 6238: SHA-1, 30 seconds, 6 digits),
// for the e2e tests of the operator page (KRB-287). No dependency: a few
// lines of node:crypto.

const STEP_SECONDS = 30;

function base32ToBuffer(secret: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of secret.replace(/=+$/, "").replace(/\s+/g, "").toUpperCase()) {
    const value = alphabet.indexOf(char);
    if (value < 0) throw new Error(`Not a base32 character: ${char}`);
    bits += value.toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

/** The time step a code belongs to. */
export function totpStep(at = Date.now()): number {
  return Math.floor(at / 1000 / STEP_SECONDS);
}

/** The 6-digit code of `secret` for the given time step. */
export function totpCode(secret: string, step = totpStep()): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = createHmac("sha1", base32ToBuffer(secret)).update(counter).digest();
  const offset = hmac.readUInt8(hmac.length - 1) & 0x0f;
  const value = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return value.toString().padStart(6, "0");
}

/** Waits for the next time step, so a code is never used twice. */
export async function nextTotpStep(after: number): Promise<number> {
  while (totpStep() <= after) await new Promise((resolve) => setTimeout(resolve, 500));
  return totpStep();
}
