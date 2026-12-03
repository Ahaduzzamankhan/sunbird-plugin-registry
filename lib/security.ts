import { createHash, timingSafeEqual } from "node:crypto";
import { IP_HASH_SALT } from "@/lib/config";

/** IPs are never stored; only a salted hash used for deduplication. */
export function hashIp(ip: string): string {
  return createHash("sha256").update(`${IP_HASH_SALT}:${ip}`).digest("hex").slice(0, 32);
}

export function dedupeId(parts: (string | number)[]): string {
  return createHash("sha256").update(parts.join("|")).digest("hex");
}

export function safeCompare(a: string, b: string): boolean {
  const bufferA = Buffer.from(a);
  const bufferB = Buffer.from(b);
  if (bufferA.length !== bufferB.length) return false;
  return timingSafeEqual(bufferA, bufferB);
}

export function requestId(): string {
  return createHash("sha256").update(`${Date.now()}-${Math.random()}`).digest("hex").slice(0, 16);
}
