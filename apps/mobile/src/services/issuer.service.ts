// Authored by Hussain Abdullah
/**
 * issuer.service.ts
 * NexusID Mobile — IF-001 Issuance API client (API-003 … API-006).
 *
 * Attribute values go from this phone straight to the Credential Issuer
 * registered for their category (BR-010) and never to the backend server
 * (BR-011, BR-015). This client has no backend base URL and no auth token on
 * purpose: nothing it sends can reach the backend.
 *
 * Platform-free (axios only, no React Native imports) so the same code runs in
 * the tests that prove the routing.
 */

import axios, { type AxiosError } from 'axios';
import type { CredentialType, SDJWTCredential } from '@nexusid/types';
import { ISSUER_URLS } from '../config';

/** Categories whose attributes the user types in; employment is LinkedIn OAuth. */
export type AttributeCategory = keyof typeof ISSUER_URLS;

/** The issuer DID that signs each category's credentials (credential `issuer`). */
export const ISSUER_DID: Record<AttributeCategory, string> = {
  identity: 'nadra.gov.pk',
  education: 'hec.gov.pk',
  enrollment: 'au.edu.pk',
};

/** Path prefix of each issuer's IF-001 routes. */
const ROUTE_PREFIX: Record<AttributeCategory, string> = {
  identity: '/api/v1/credentials/nadra',
  education: '/api/v1/credentials/hec',
  enrollment: '/api/v1/credentials/au',
};

export function isAttributeCategory(c: CredentialType): c is AttributeCategory {
  return c in ISSUER_URLS;
}

/** The issuer answered and refused (FR-006 AC4, FR-014 AC3). Carries its reason. */
export class IssuerRejectedError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'IssuerRejectedError';
  }
}

/** The issuer could not be reached. */
export class IssuerUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IssuerUnavailableError';
  }
}

/**
 * Interaction the issuer may need while issuing: the NADRA one-time code, the
 * Air University portal password (never stored on the device). Returning null
 * cancels.
 */
export interface IssuancePrompts {
  otp?: (ctx: { category: AttributeCategory }) => Promise<string | null>;
  secret?: (ctx: {
    category: AttributeCategory;
    field: string;
  }) => Promise<string | null>;
}

export class IssuanceCancelledError extends Error {
  constructor() {
    super('Issuance was cancelled.');
    this.name = 'IssuanceCancelledError';
  }
}

class IssuerService {
  /** The single place an IF-001 URL is built: category → its own issuer only. */
  urlFor(category: AttributeCategory, path: string): string {
    return `${ISSUER_URLS[category]}${ROUTE_PREFIX[category]}${path}`;
  }

  private async post<T>(
    category: AttributeCategory,
    path: string,
    body: unknown,
    timeout = 30_000,
  ): Promise<T> {
    try {
      const res = await axios.post<unknown>(this.urlFor(category, path), body, {
        timeout,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
      });
      const data = res.data as {
        success?: boolean;
        data?: T;
        error?: string;
        code?: string;
      } | null;
      if (data && typeof data === 'object' && 'success' in data) {
        if (data.success === false)
          throw new IssuerRejectedError(
            String(data.error ?? 'The issuer refused the request.'),
            res.status,
            data.code,
          );
        return data.data as T;
      }
      return data as T;
    } catch (err) {
      if (err instanceof IssuerRejectedError) throw err;
      const ax = err as AxiosError<{
        error?: string;
        message?: string;
        code?: string;
      }>;
      if (ax.response) {
        const d = ax.response.data;
        throw new IssuerRejectedError(
          d?.error ??
            d?.message ??
            `The issuer refused the request (${ax.response.status}).`,
          ax.response.status,
          d?.code,
        );
      }
      throw new IssuerUnavailableError(
        'Could not reach the issuer. Check your connection and try again.',
      );
    }
  }

  /** API-003: NADRA checks CNIC + phone and sends a one-time code. */
  async nadraVerify(
    cnic: string,
    phone: string,
  ): Promise<{ session_id: string }> {
    return this.post('identity', '/verify', { cnic, phone });
  }

  /** API-004: completes national identity issuance, bound to `publicKeyPem`. */
  async nadraVerifyOtp(
    sessionId: string,
    otp: string,
    publicKeyPem: string,
  ): Promise<{ credential: SDJWTCredential }> {
    return this.post('identity', '/verify-otp', {
      session_id: sessionId,
      otp,
      user_public_key: publicKeyPem,
    });
  }

  /** API-005: education credential. */
  async hecVerify(
    body: { degree_number: string; university: string; student_name: string },
    publicKeyPem: string,
  ): Promise<{ credential: SDJWTCredential }> {
    return this.post('education', '/verify', {
      ...body,
      user_public_key: publicKeyPem,
    });
  }

  /** API-006: enrollment credential. The password is used for this call only. */
  async auScrape(
    body: { username: string; password: string; otp?: string },
    publicKeyPem: string,
  ): Promise<{ credential: SDJWTCredential }> {
    return this.post(
      'enrollment',
      '/scrape',
      { ...body, user_public_key: publicKeyPem },
      60_000,
    );
  }

  /**
   * FR-037 / UC-007 step 9: the issuer checks its own recovery confirmation
   * and signs a new credential bound to this phone's new key. No attribute
   * value is sent: the issuer kept the record it re-verified.
   */
  async reissueForRecovery(
    category: AttributeCategory,
    confirmation: string,
    publicKeyPem: string,
  ): Promise<SDJWTCredential> {
    return (
      await this.post<{ credential: SDJWTCredential }>(category, '/reissue', {
        confirmation,
        user_public_key: publicKeyPem,
      })
    ).credential;
  }

  /**
   * Issue (or re-issue, FR-014) a credential of `category` from the stored
   * attributes, bound to `publicKeyPem`. Each branch talks to that category's
   * issuer only (BR-010, BR-013).
   */
  async issue(
    category: AttributeCategory,
    attributes: Record<string, string>,
    publicKeyPem: string,
    prompts: IssuancePrompts = {},
  ): Promise<SDJWTCredential> {
    switch (category) {
      case 'identity': {
        const { session_id } = await this.nadraVerify(
          attributes.cnic ?? '',
          attributes.phone ?? '',
        );
        const otp = await prompts.otp?.({ category });
        if (!otp) throw new IssuanceCancelledError();
        return (await this.nadraVerifyOtp(session_id, otp, publicKeyPem))
          .credential;
      }
      case 'education':
        return (
          await this.hecVerify(
            {
              degree_number: attributes.degree_number ?? '',
              university: attributes.university ?? '',
              student_name: attributes.student_name ?? '',
            },
            publicKeyPem,
          )
        ).credential;
      case 'enrollment': {
        const password = await prompts.secret?.({
          category,
          field: 'password',
        });
        if (!password) throw new IssuanceCancelledError();
        return (
          await this.auScrape(
            { username: attributes.username ?? '', password },
            publicKeyPem,
          )
        ).credential;
      }
    }
  }
}

export { IssuerService };
export const issuerService = new IssuerService();
