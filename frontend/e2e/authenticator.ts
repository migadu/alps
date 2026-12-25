import { createHmac } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect } from "./fixtures";

/**
 * The code an authenticator app shows for `secret` (RFC 6238: HMAC-SHA-1, six
 * digits, a 30 second step), `stepsAway` steps from now. Worked out here as an
 * app works it out, from nothing but the setup key the dialog shows.
 */
export function appCode(secret: string, stepsAway = 0): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const letter of secret.replace(/\s+/g, "").toUpperCase()) {
    const value = alphabet.indexOf(letter);
    if (value < 0) throw new Error(`not a setup key: ${secret}`);
    bits += value.toString(2).padStart(5, "0");
  }
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000) + stepsAway));
  const mac = createHmac("sha1", key).update(counter).digest();
  const at = mac[mac.length - 1] & 0x0f;
  return String((mac.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/** Verify the signed-in test account and keep its codes for later switches. */
export async function enrolAuthenticator(page: Page): Promise<string[]> {
  const headers = { Origin: new URL(page.url()).origin };
  const begin = await page.request.post("/settings/2fa/totp/begin", { headers, data: {} });
  expect(begin.ok()).toBeTruthy();
  const code = appCode((await begin.json()).secret);
  const finish = await page.request.post("/settings/2fa/totp/finish", { headers, data: { code } });
  expect(finish.ok()).toBeTruthy();
  return (await finish.json()).recovery_codes;
}
