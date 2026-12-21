// services/backend/src/lib/demo-log.ts
//
// Dev-only hand-off to the Demo Console (apps/demo-console, :3002).
//
// Some demo values exist in plain form only at the moment they are created:
// the QR pairing / sign-in code is stored hashed (CON-007), and the submitted
// proof is reduced to a hash (BR-015). When DEMO_CONSOLE_LOG=1 (set by
// dev-start.sh) and NODE_ENV is not production, they are written as one line to
// stdout (.dev-logs/backend.log), the same way the NADRA sandbox prints its OTP:
//
//   [DEMO] <KIND> <json>
//
// Nothing is written to the database. Never enable this in production.

export type DemoLogKind = "QR" | "PROOF";

export function demoLogEnabled(): boolean {
  return (
    process.env.DEMO_CONSOLE_LOG === "1" &&
    process.env.NODE_ENV !== "production"
  );
}

export function demoLog(
  kind: DemoLogKind,
  data: Record<string, unknown>,
): void {
  if (!demoLogEnabled()) return;
  try {
    console.log(
      `[DEMO] ${kind} ${JSON.stringify({ ...data, at: new Date().toISOString() })}`,
    );
  } catch {
    // Never let a demo aid break a request.
  }
}
