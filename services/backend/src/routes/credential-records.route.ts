// Authored by Hussain Abdullah
// services/backend/src/routes/credential-records.route.ts
//
// IF-002 credential records, device JWT:
//   API-014 POST /api/v1/credential-records                     (FR-007)
//   API-015 POST /api/v1/credential-records/revocation-status  (FR-018, ALG-004)
//   API-016 POST /api/v1/credential-records/:id/invalidate      (FR-013)
// A credential ID here is the credential's signed `jti`, the ID the issuer,
// the wallet and every proof share.

import {
  Router,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import { z } from "zod";
import { verifyJWT } from "../middleware/auth.middleware.js";
import {
  revocationService,
  RevocationError,
} from "../services/revocation.service.js";
import {
  credentialsService,
  CredentialsError,
} from "../services/credentials.service.js";
import { success, failure } from "../lib/response.js";
import { recoveryService } from "../services/recovery.service.js";

const router = Router();
router.use(verifyJWT);

function handleError(err: unknown, res: Response, next: NextFunction): void {
  if (err instanceof RevocationError || err instanceof CredentialsError) {
    res
      .status(err.statusCode)
      .json(failure(err.message, err.statusCode, { code: err.code }));
    return;
  }
  next(err);
}

// Strict: a body carrying anything beyond metadata — an attribute value, a
// disclosure — is refused, not silently stored or dropped (BR-011).
const RegisterRecordSchema = z
  .object({
    credential_id: z.string().uuid("credential_id must be a UUID"),
    issuer_id: z.string().min(1).max(200),
    category: z.enum(["identity", "education", "enrollment", "employment"]),
    expires_at: z
      .string()
      .refine((v) => !Number.isNaN(Date.parse(v)), "expires_at must be an ISO time"),
  })
  .strict();

router.post(
  "/",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = RegisterRecordSchema.safeParse(req.body);
      if (!parsed.success) {
        res
          .status(422)
          .json(
            failure(parsed.error.issues[0]?.message ?? "Validation failed"),
          );
        return;
      }
      const data = await credentialsService.registerCredentialRecord(
        req.user!.sub,
        parsed.data,
      );
      // FR-037 — the last re-issued credential completes a recovery.
      await recoveryService.onCredentialRegistered(req.user!.sub);
      res.status(201).json(success(data));
    } catch (err) {
      handleError(err, res, next);
    }
  },
);

const RevocationStatusSchema = z.object({
  credential_ids: z
    .array(z.string().uuid("credential_ids must be UUIDs"))
    .max(100, "at most 100 credential_ids"),
});

router.post(
  "/revocation-status",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = RevocationStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        res
          .status(422)
          .json(
            failure(parsed.error.issues[0]?.message ?? "Validation failed"),
          );
        return;
      }
      const data = await revocationService.revocationStatus(
        parsed.data.credential_ids,
      );
      res.status(200).json(success(data));
    } catch (err) {
      handleError(err, res, next);
    }
  },
);

const InvalidateParamsSchema = z.object({
  id: z.string().uuid("id must be a UUID"),
});

router.post(
  "/:id/invalidate",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = InvalidateParamsSchema.safeParse(req.params);
      if (!parsed.success) {
        res
          .status(422)
          .json(
            failure(parsed.error.issues[0]?.message ?? "Validation failed"),
          );
        return;
      }
      const data = await revocationService.invalidateOnAttributeUpdate(
        req.user!.sub,
        parsed.data.id,
      );
      res.status(200).json(success(data));
    } catch (err) {
      handleError(err, res, next);
    }
  },
);

export default router;
