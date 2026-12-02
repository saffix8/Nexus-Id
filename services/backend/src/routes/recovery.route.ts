// Authored by Hussain Abdullah
// services/backend/src/routes/recovery.route.ts
//
// /api/v1/recovery — FR-037 Account Recovery via Re-Issuance (IF-003).
//   GET  /requirements  portal JWT  categories to re-verify, and with which issuer
//   POST /confirm       portal JWT  API-028 signed issuer confirmations → QR
//   POST /devices       code        API-029 new phone registers its key
// Logic lives in recovery.service.ts. Validation errors are 400 here, as on
// the other account routes (SRS §5.3).

import {
  Router,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import { z } from "zod";
import { verifyJWT } from "../middleware/auth.middleware.js";
import { success, failure } from "../lib/response.js";
import {
  recoveryService,
  RecoveryError,
} from "../services/recovery.service.js";

const router = Router();

const ConfirmSchema = z
  .object({
    confirmations: z
      .array(z.string().min(1).max(8192))
      .min(1, "Send at least one issuer confirmation")
      .max(8),
  })
  .strict();

const DeviceSchema = z
  .object({
    challenge: z.string().min(1, "challenge is required").max(256),
    public_key: z
      .string()
      .min(1, "public_key is required")
      .max(4096)
      .refine(
        (v) =>
          /^-----BEGIN PUBLIC KEY-----[\s\S]+-----END PUBLIC KEY-----\s*$/.test(
            v.trim(),
          ),
        "public_key must be a PEM public key",
      ),
    signature: z.string().min(1, "signature is required").max(2048),
    push_token: z.string().min(1, "push_token is required").max(4096),
    device_info: z.record(z.string(), z.unknown()).optional().default({}),
  })
  .strict();

function handle(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof RecoveryError) {
    res
      .status(err.statusCode)
      .json(failure(err.message, err.statusCode, { code: err.code }));
    return;
  }
  next(err);
}

router.get(
  "/requirements",
  verifyJWT,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const required = await recoveryService.requiredCategories(req.user!.sub);
      res.status(200).json(success({ required }));
    } catch (err) {
      handle(err, res, next);
    }
  },
);

// API-028
router.post(
  "/confirm",
  verifyJWT,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = ConfirmSchema.safeParse(req.body);
      if (!parsed.success) {
        res
          .status(400)
          .json(
            failure(parsed.error.issues[0]?.message ?? "Validation failed"),
          );
        return;
      }
      const result = await recoveryService.confirm(
        req.user!,
        parsed.data.confirmations,
      );
      res.status(200).json(success(result));
    } catch (err) {
      handle(err, res, next);
    }
  },
);

// API-029 — unauthenticated: the single-use code is the credential.
router.post(
  "/devices",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = DeviceSchema.safeParse(req.body);
      if (!parsed.success) {
        res
          .status(400)
          .json(
            failure(parsed.error.issues[0]?.message ?? "Validation failed"),
          );
        return;
      }
      const d = parsed.data;
      const result = await recoveryService.registerDevice({
        challenge: d.challenge,
        publicKey: d.public_key,
        signature: d.signature,
        pushToken: d.push_token,
        deviceInfo: d.device_info,
      });
      res.status(201).json(success(result));
    } catch (err) {
      handle(err, res, next);
    }
  },
);

export default router;
