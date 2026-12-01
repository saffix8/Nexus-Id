import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import { AirUniversityPortalScraper, ScraperError } from "./portal-scraper";
import { buildCredential, loadIssuerPrivateKey } from "./credential-builder";
import { RecoveryIssuer, RecoveryIssuerError } from "@nexusid/sd-jwt/recovery";
import type { AUStudentData } from "./portal-scraper";
import * as fs from "fs";
import * as path from "path";

const router = Router();
const scraper = new AirUniversityPortalScraper();

// ── INPUT VALIDATION ───────────────────────────────────────────────────────────

const scrapeSchema = z.object({
  username: z.string().min(1, "Username is required").max(100),
  password: z.string().min(1, "Password is required").max(200),
  otp: z.string().length(6).optional(),
  user_public_key: z
    .string()
    .min(1, "User public key is required")
    .refine(
      (v) =>
        v.includes("BEGIN PUBLIC KEY") || v.includes("BEGIN RSA PUBLIC KEY"),
      "user_public_key must be a valid RSA public key in PEM format",
    ),
});

// ── ROUTES ─────────────────────────────────────────────────────────────────────

/**
 * POST /api/v1/credentials/au/scrape
 *
 * Scrapes the Air University student portal with the user's credentials.
 * The username and password are used ONCE and never stored, logged, or returned.
 */
router.post(
  "/scrape",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const parsed = scrapeSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: parsed.error.issues.map((e) => e.message).join(", "),
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const { username, password, otp, user_public_key } = parsed.data;

    // Security: username and password are destructured here and must not
    // appear in any log, error response, or stored variable after this point.

    try {
      // NOTE: logger intentionally does NOT log username
      console.info("[AU Scraper] Scraping for user: [REDACTED]");

      const studentData = await scraper.scrapeStudentData(
        username,
        password,
        otp,
      );

      // Overwrite locals (best-effort in JS — GC handles the rest)
      void username;
      void password;

      const credential = await buildCredential(studentData, user_public_key);

      res.status(200).json({
        success: true,
        data: { credential },
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      if (err instanceof ScraperError) {
        // Map scraper errors to actionable user-facing messages
        const messageMap: Record<ScraperError["code"], string> = {
          LOGIN_FAILED:
            "Login failed. Please check your student portal username and password.",
          OTP_REQUIRED:
            "An OTP is required. Please re-submit with the OTP sent to your registered mobile.",
          OTP_FAILED:
            "OTP verification failed. Please check the code and try again.",
          DATA_EXTRACTION_FAILED:
            "Your credentials were verified but we could not read your student profile. The portal may be temporarily unavailable.",
          NAVIGATION_FAILED:
            "Could not reach the Air University student portal. Please try again later.",
          TIMEOUT: "The portal took too long to respond. Please try again.",
        };

        res.status(400).json({
          success: false,
          // Return code so mobile app can decide to prompt for OTP
          error_code: err.code,
          error: messageMap[err.code] ?? "An unexpected error occurred.",
          timestamp: new Date().toISOString(),
        });
        return;
      }

      // Unknown error — pass to global handler, but strip any sensitive context
      const sanitized = new Error("Internal scraper error. Please try again.");
      next(sanitized);
    }
  },
);

// ── FR-037 ACCOUNT RECOVERY (API-011) ──────────────────────────────────────────
// /reverify signs in to the student portal again, directly from the NexusID
// portal (IF-001), and returns a signed confirmation. The username and
// password are used once, as in /scrape. The student record is kept in memory
// for the confirmation's 10 minutes, single use, for /reissue.

const recovery = new RecoveryIssuer<AUStudentData>({
  issuerDID: "au.edu.pk",
  keyId: "au-issuer-key-v1",
  category: "enrollment",
  privateKey: loadIssuerPrivateKey,
});

const reverifySchema = z.object({
  username: z.string().min(1, "Username is required").max(100),
  password: z.string().min(1, "Password is required").max(200),
  otp: z.string().length(6).optional(),
  account_id: z.string().uuid("Invalid account_id"),
});

const reissueSchema = z.object({
  confirmation: z.string().min(1, "confirmation is required").max(8192),
  user_public_key: scrapeSchema.shape.user_public_key,
});

router.post(
  "/reverify",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const parsed = reverifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: parsed.error.issues.map((e) => e.message).join(", "),
        timestamp: new Date().toISOString(),
      });
      return;
    }
    const { username, password, otp, account_id } = parsed.data;
    try {
      console.info("[AU Recovery] Re-verifying user: [REDACTED]");
      const studentData = await scraper.scrapeStudentData(username, password, otp);
      const data = await recovery.confirm(account_id, studentData);
      res.status(200).json({ success: true, data, timestamp: new Date().toISOString() });
    } catch (err) {
      if (err instanceof ScraperError) {
        // 401: the portal could not confirm the student (UC-007 5.E1)
        res.status(err.code === "LOGIN_FAILED" || err.code === "OTP_FAILED" ? 401 : 400).json({
          success: false,
          error_code: err.code,
          error:
            err.code === "OTP_REQUIRED"
              ? "An OTP is required. Please re-submit with the OTP sent to your registered mobile."
              : "Air University could not confirm your enrollment. Check your portal username and password.",
          timestamp: new Date().toISOString(),
        });
        return;
      }
      next(new Error("Internal scraper error. Please try again."));
    }
  },
);

router.post(
  "/reissue",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const parsed = reissueSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: parsed.error.issues.map((e) => e.message).join(", "),
        timestamp: new Date().toISOString(),
      });
      return;
    }
    try {
      const credential = await recovery.reissue(parsed.data.confirmation, (record) =>
        buildCredential(record, parsed.data.user_public_key),
      );
      res.status(200).json({ success: true, data: { credential }, timestamp: new Date().toISOString() });
    } catch (err) {
      if (err instanceof RecoveryIssuerError) {
        res.status(err.statusCode).json({
          success: false,
          error: err.message,
          code: err.code,
          timestamp: new Date().toISOString(),
        });
        return;
      }
      next(err);
    }
  },
);

/**
 * GET /.well-known/jwks.json
 *
 * Exposes the issuer's public key for credential verification.
 */
router.get(
  "/.well-known/jwks.json",
  async (_req: Request, res: Response): Promise<void> => {
  const keyPath = path.resolve(__dirname, "../.keys/.issuer-public-key.pem");

  if (!fs.existsSync(keyPath)) {
    res.status(503).json({ error: "Issuer key not yet provisioned." });
    return;
  }

  const pem = fs.readFileSync(keyPath, "utf-8");

  // RFC 7517 JWK (n/e). x5c is for X.509 certificate chains, not bare keys.
  const { importSPKI, exportJWK } = await import("jose");
  const { kty, n, e } = await exportJWK(
    await importSPKI(pem, "RS256", { extractable: true }),
  );
  res.json({
    keys: [{ kty, n, e, use: "sig", alg: "RS256", kid: "au-issuer-key-v1" }],
  });
});

export default router;
