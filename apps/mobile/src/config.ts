// Backend base URL. 10.0.2.2 is the host machine from the Android emulator.
// On a real phone set API_URL to the laptop's LAN IP (DEMO_BUILD.md §5).
export const API_BASE_URL = (
  process.env.API_URL ?? 'http://10.0.2.2:4000/api/v1'
).replace(/\/$/, '');

// IF-001: the phone reaches each Credential Issuer directly, never through the
// backend (BR-010, BR-011). One issuer per attribute category; ports match the
// issuer map in CLAUDE.md. Override per issuer, or ISSUER_HOST for a real phone.
const ISSUER_HOST = (process.env.ISSUER_HOST ?? 'http://10.0.2.2').replace(
  /\/$/,
  '',
);

export const ISSUER_URLS = {
  identity: (process.env.NADRA_ISSUER_URL ?? `${ISSUER_HOST}:4001`).replace(
    /\/$/,
    '',
  ),
  education: (process.env.HEC_ISSUER_URL ?? `${ISSUER_HOST}:4002`).replace(
    /\/$/,
    '',
  ),
  enrollment: (process.env.AU_ISSUER_URL ?? `${ISSUER_HOST}:4003`).replace(
    /\/$/,
    '',
  ),
} as const;
