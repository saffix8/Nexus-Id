// Authored by Hussain Abdullah
// services/backend/src/routes/revocations.route.ts
//
// API-041 POST /api/v1/revocations (IF-008, FR-017, ALG-008).
// Authentication is the issuer signature only: header X-Issuer-Signature, a
// base64 RSA-SHA256 signature over the raw request body. The router reads the
// raw bytes itself, so it is mounted before the global JSON parser.

import express, {
  Router,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import { z } from "zod";
import {
  revocationService,
  RevocationError,
} from "../services/revocation.service.js";
import { success, failure } from "../lib/response.js";

const router = Router();

const IssuerRevocationSchema = z.object({
  issuer_code: z.string().min(1, "issuer_code is required").max(255),
  credential_id: z.string().uuid("credential_id must be a UUID"),
});

function parseJson(raw: Buffer): unknown {
  try {
    return JSON.parse(raw.toString("utf8"));
  } catch {
    return undefined;
  }
}

router.post(
  "/",
  express.raw({ type: "*/*", limit: "16kb" }),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const rawBody: Buffer = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.alloc(0);
      const parsed = IssuerRevocationSchema.safeParse(parseJson(rawBody));
      if (!parsed.success) {
        res
          .status(422)
          .json(
            failure(parsed.error.issues[0]?.message ?? "Validation failed"),
          );
        return;
      }

      const signature = req.get("x-issuer-signature");
      const result = await revocationService.acceptIssuerRevocation({
        rawBody,
        signature,
        body: parsed.data,
      });
      res.status(200).json(success(result));
    } catch (err) {
      if (err instanceof RevocationError) {
        res
          .status(err.statusCode)
          .json(failure(err.message, err.statusCode, { code: err.code }));
        return;
      }
      next(err);
    }
  },
);

export default router;
