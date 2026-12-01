// services/backend/src/middleware/rate-limit.middleware.ts
//
// Per-Service-Provider request rate limit (NFR-019, RISK-006).
// Requests above SP_RATE_LIMIT_PER_MINUTE (default 60) in any rolling 60-second
// window are rejected with 429 Too Many Requests. The limit is keyed by the
// verifier that the API key resolved to (req.verifier.id), never by a client
// field or IP, so one provider cannot exhaust another provider's budget.
//
// In-memory sliding log: at most `limit` timestamps are kept per provider.
// Good for a single backend instance (the demo deployment); a multi-instance
// deployment would move this to a shared store.

import type { Request, Response, NextFunction } from "express";
import { failure } from "../lib/response.js";

const WINDOW_MS = 60_000;

function configuredLimit(): number {
  const n = Number(process.env.SP_RATE_LIMIT_PER_MINUTE);
  return Number.isInteger(n) && n > 0 ? n : 60;
}

const hits = new Map<string, number[]>();

/** Records a hit for `key`; returns ms until a slot frees up, or 0 if allowed. */
function take(key: string, limit: number, now: number): number {
  const log = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (log.length >= limit) {
    hits.set(key, log);
    return WINDOW_MS - (now - log[0]!);
  }
  log.push(now);
  hits.set(key, log);
  return 0;
}

/** Must run after req.verifier is set (see requireApiKey). */
export function verifierRateLimit(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const verifierId = req.verifier?.id;
  if (!verifierId) {
    next();
    return;
  }

  const limit = configuredLimit();
  const now = Date.now();
  const waitMs = take(verifierId, limit, now);
  const remaining = Math.max(0, limit - (hits.get(verifierId)?.length ?? 0));

  res.setHeader("X-RateLimit-Limit", String(limit));
  res.setHeader("X-RateLimit-Remaining", String(remaining));

  if (waitMs > 0) {
    res.setHeader("Retry-After", String(Math.ceil(waitMs / 1000)));
    res
      .status(429)
      .json(
        failure(
          `Rate limit exceeded: at most ${limit} requests per minute per Service Provider`,
        ),
      );
    return;
  }
  next();
}

/** Test hook: forget every recorded hit. */
export function resetVerifierRateLimit(): void {
  hits.clear();
}
