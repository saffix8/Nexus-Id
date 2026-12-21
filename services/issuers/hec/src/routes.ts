import {
  Router,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import { z } from "zod";
import {
  hecClient,
  HECDegreeNotFoundError,
  HECClientError,
} from "./hec-client";
import {
  buildCredential,
  CredentialBuildError,
  loadIssuerPrivateKey,
} from "./credential-builder";
import { RecoveryIssuer, RecoveryIssuerError } from "@nexusid/sd-jwt/recovery";
import type { HECDegreeData } from "./hec-client";
import type { ApiResponse } from "@nexusid/types";
import type { SDJWTCredential } from "@nexusid/types";

export const router = Router();

// ─── Input schema ────────────────────────────────────────────────────────────

const verifyBodySchema = z.object({
  degree_number: z.string().min(1, "degree_number is required").max(100).trim(),
  university: z.string().min(1, "university is required").max(200).trim(),
  student_name: z.string().min(1, "student_name is required").max(200).trim(),
  user_public_key: z
    .string()
    .min(1, "user_public_key is required")
    .refine(
      (v) => v.includes("BEGIN") && v.includes("PUBLIC KEY"),
      "user_public_key must be a valid PEM-encoded RSA public key",
    ),
});

type VerifyBody = z.infer<typeof verifyBodySchema>;

// ─── POST /api/v1/credentials/hec/verify ─────────────────────────────────────

router.post(
  "/verify",
  async (
    req: Request<
      unknown,
      ApiResponse<{ credential: SDJWTCredential }>,
      VerifyBody
    >,
    res: Response<ApiResponse<{ credential: SDJWTCredential }>>,
    next: NextFunction,
  ) => {
    // 1. Validate input
    const parseResult = verifyBodySchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        success: false,
        error: parseResult.error.issues.map((i) => i.message).join("; "),
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const { degree_number, university, student_name, user_public_key } =
      parseResult.data;

    try {
      // 2. Verify with HEC API
      const { degree_details } = await hecClient.verifyDegree({
        degree_number,
        university,
        student_name,
      });

      // 3. Build SD-JWT credential
      const credential = await buildCredential(degree_details, user_public_key);

      // 4. Return credential to caller
      res.status(200).json({
        success: true,
        data: { credential },
        timestamp: new Date().toISOString(),
      });
    } catch (err: unknown) {
      if (err instanceof HECDegreeNotFoundError) {
        res.status(404).json({
          success: false,
          error: err.message,
          timestamp: new Date().toISOString(),
        });
        return;
      }

      if (err instanceof HECClientError) {
        const status = err.statusCode === 401 ? 502 : 502;
        res.status(status).json({
          success: false,
          error: `HEC verification service error: ${err.message}`,
          timestamp: new Date().toISOString(),
        });
        return;
      }

      if (err instanceof CredentialBuildError) {
        res.status(500).json({
          success: false,
          error: `Failed to issue credential: ${err.message}`,
          timestamp: new Date().toISOString(),
        });
        return;
      }

      next(err);
    }
  },
);

// ─── FR-037 account recovery (API-011) ───────────────────────────────────────
// /reverify checks the degree with HEC again, directly from the portal
// (IF-001), and returns a signed confirmation. The degree record is kept in
// memory for the confirmation's 10 minutes, single use, for /reissue.

const recovery = new RecoveryIssuer<HECDegreeData>({
  issuerDID: "hec.gov.pk",
  keyId: "hec-issuer-key-v1",
  category: "education",
  privateKey: loadIssuerPrivateKey,
});

const reverifySchema = z.object({
  degree_number: z.string().min(1, "degree_number is required").max(100).trim(),
  university: z.string().min(1, "university is required").max(200).trim(),
  student_name: z.string().min(1, "student_name is required").max(200).trim(),
  account_id: z.string().uuid("Invalid account_id"),
});

const reissueSchema = z.object({
  confirmation: z.string().min(1, "confirmation is required").max(8192),
  user_public_key: z
    .string()
    .min(1, "user_public_key is required")
    .refine(
      (v) => v.includes("BEGIN") && v.includes("PUBLIC KEY"),
      "user_public_key must be a valid PEM-encoded RSA public key",
    ),
});

function fail(res: Response, status: number, error: string, code?: string) {
  res.status(status).json({
    success: false,
    error,
    ...(code ? { code } : {}),
    timestamp: new Date().toISOString(),
  } as ApiResponse<never>);
}

router.post("/reverify", async (req: Request, res: Response, next: NextFunction) => {
  const parsed = reverifySchema.safeParse(req.body);
  if (!parsed.success) {
    fail(res, 400, parsed.error.issues.map((i) => i.message).join("; "));
    return;
  }
  const { account_id, ...degree } = parsed.data;
  try {
    const { degree_details } = await hecClient.verifyDegree(degree);
    const data = await recovery.confirm(account_id, degree_details);
    res.status(200).json({ success: true, data, timestamp: new Date().toISOString() });
  } catch (err) {
    if (err instanceof HECDegreeNotFoundError) {
      // 401: HEC could not confirm the identity (UC-007 5.E1)
      fail(res, 401, "HEC could not confirm this degree. Check the details and try again.");
      return;
    }
    if (err instanceof HECClientError) {
      fail(res, 502, `HEC verification service error: ${err.message}`);
      return;
    }
    next(err);
  }
});

router.post("/reissue", async (req: Request, res: Response, next: NextFunction) => {
  const parsed = reissueSchema.safeParse(req.body);
  if (!parsed.success) {
    fail(res, 400, parsed.error.issues.map((i) => i.message).join("; "));
    return;
  }
  try {
    const credential = await recovery.reissue(parsed.data.confirmation, (record) =>
      buildCredential(record, parsed.data.user_public_key),
    );
    res.status(200).json({ success: true, data: { credential }, timestamp: new Date().toISOString() });
  } catch (err) {
    if (err instanceof RecoveryIssuerError) {
      fail(res, err.statusCode, err.message, err.code);
      return;
    }
    if (err instanceof CredentialBuildError) {
      fail(res, 500, `Failed to issue credential: ${err.message}`);
      return;
    }
    next(err);
  }
});

// ─── GET /.well-known/jwks.json ───────────────────────────────────────────────
// Returns the HEC issuer's public key in JWK Set format so verifiers can
// validate credential signatures without contacting this service directly.

router.get("/.well-known/jwks.json", async (_req, res, next) => {
  try {
    const fs = await import("fs");
    const path = await import("path");
    const { importSPKI, exportJWK } = await import("jose");
    const { fileURLToPath } = await import("url");

    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    const keyPath = path.resolve(currentDir, "../.keys/.issuer-public-key.pem");

    let publicKeyPEM: string;
    if (process.env.HEC_ISSUER_PUBLIC_KEY) {
      publicKeyPEM = process.env.HEC_ISSUER_PUBLIC_KEY.replace(/\\n/g, "\n");
    } else if (fs.existsSync(keyPath)) {
      publicKeyPEM = fs.readFileSync(keyPath, "utf8");
    } else {
      res.status(503).json({ error: "Issuer public key not yet generated" });
      return;
    }

    const publicKey = await importSPKI(publicKeyPEM, "RS256");
    const jwk = await exportJWK(publicKey);

    res.status(200).json({
      keys: [
        {
          ...jwk,
          kty: "RSA",
          use: "sig",
          alg: "RS256",
          kid: "hec-issuer-key-v1",
        },
      ],
    });
  } catch (err) {
    next(err);
  }
});
