"use client";
// Authored by Hussain Abdullah

// SCR-016 Account Recovery (FR-037, UC-007, Fig. 5.16). Four steps:
//   1. Email + password (API-018 via /api/recovery). Wrong ones: inline error.
//   2. Re-verify with the issuer of each credential held. The values go from
//      this browser straight to the issuer (IF-001) — never to NexusID — and
//      each issuer answers with a signed confirmation.
//   3. API-028 with the confirmations: the old phone's key is revoked and a
//      single-use code (120 s, BR-002/BR-022) is shown for the new phone.
//   4. The new phone links and re-issues; the page confirms recovery.
// If the code runs out before the phone uses it, the confirmations are kept
// (they last 10 minutes) and only the password is asked again.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CircleAlert,
  CircleCheck,
  Copy,
  GraduationCap,
  IdCard,
  Loader2,
  School,
  Smartphone,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthField, AuthFrame } from "@/components/nexus/AuthFrame";
import { QRPanel, type QRScanStatus } from "@/components/nexus/QRPanel";
import { issuerPost, type AttributeCategory } from "@/lib/issuers";

type Envelope<T> = {
  success: boolean;
  data?: T;
  error?: string;
  code?: string;
};

interface Required {
  category: string;
  issuer_id: string;
}
interface Confirmation {
  confirmation: string;
  expires_at: string;
}
interface Challenge {
  challengeId: string;
  qrPayload: string;
  expiresAt: string;
}
interface Progress {
  state: string;
  deviceLinked?: boolean;
  credentialsExpected?: number;
  credentialsReissued?: number;
  completed?: boolean;
}

type Step = "password" | "reverify" | "qr" | "expired" | "done";

const CATEGORIES: AttributeCategory[] = ["identity", "education", "enrollment"];
const LABEL: Record<AttributeCategory, string> = {
  identity: "National identity · NADRA",
  education: "Education · HEC",
  enrollment: "Enrollment · Air University",
};
const ICON = { identity: IdCard, education: GraduationCap, enrollment: School };
const POLL_MS = 2000;

function ErrorLine({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="flex items-start gap-2 rounded-lg border border-danger/25 bg-danger/10 px-3 py-2.5 text-sm text-danger"
    >
      <CircleAlert
        className="mt-0.5 size-4 shrink-0"
        strokeWidth={1.75}
        aria-hidden="true"
      />
      {message}
    </p>
  );
}

async function post<T>(action: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/recovery?action=${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(
      "Can't reach the NexusID server. Check that it is running.",
    );
  }
  const json = (await res.json().catch(() => null)) as Envelope<T> | null;
  if (!res.ok || !json?.success || json.data === undefined) {
    const err = new Error(json?.error ?? `NexusID answered ${res.status}.`);
    (err as Error & { code?: string }).code = json?.code;
    throw err;
  }
  return json.data;
}

function live(c: Confirmation | undefined): c is Confirmation {
  return !!c && Date.parse(c.expires_at) > Date.now() + 15_000;
}

export default function RecoverPage() {
  const [step, setStep] = useState<Step>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [required, setRequired] = useState<Required[]>([]);
  const [confirmations, setConfirmations] = useState<
    Partial<Record<AttributeCategory, Confirmation>>
  >({});
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [copied, setCopied] = useState(false);

  const held = required
    .map((r) => r.category)
    .filter((c): c is AttributeCategory =>
      CATEGORIES.includes(c as AttributeCategory),
    );
  const shown: AttributeCategory[] = held.length > 0 ? held : CATEGORIES;
  const ready =
    held.length > 0
      ? held.every((c) => live(confirmations[c]))
      : CATEGORIES.some((c) => live(confirmations[c]));

  const confirm = useCallback(
    async (set: Partial<Record<AttributeCategory, Confirmation>>) => {
      setBusy(true);
      setError(null);
      try {
        const list = Object.values(set)
          .filter(live)
          .map((c) => c.confirmation);
        const data = await post<Challenge>("confirm", { confirmations: list });
        setChallenge(data);
        setProgress(null);
        setStep("qr");
      } catch (err) {
        const code = (err as Error & { code?: string }).code;
        // Expired, reused or refused confirmations: re-verify again.
        if (code === "INVALID_CONFIRMATION" || code === "CONFIRMATION_USED") {
          setConfirmations({});
        }
        if (code === "PASSWORD_LOGIN_REQUIRED") setStep("password");
        else setStep("reverify");
        setError((err as Error).message);
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const data = await post<{ accountId: string; required: Required[] }>(
        "login",
        {
          email: email.trim().toLowerCase(),
          password,
        },
      );
      setPassword("");
      setAccountId(data.accountId);
      setRequired(data.required);
      // A code ran out earlier: the confirmations still stand, show a new code.
      const kept = Object.fromEntries(
        Object.entries(confirmations).filter(([, c]) => live(c)),
      ) as Partial<Record<AttributeCategory, Confirmation>>;
      if (Object.keys(kept).length > 0 && data.required.length === 0) {
        setBusy(false);
        await confirm(kept);
        return;
      }
      setStep("reverify");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // API-024 poll while the code or the re-issuance is in progress.
  useEffect(() => {
    if (step !== "qr" || !challenge) return;
    let cancelled = false;
    const tick = async () => {
      try {
        const p = await post<Progress>("status", {
          challengeId: challenge.challengeId,
        });
        if (cancelled) return;
        setProgress(p);
        if (p.completed) setStep("done");
        else if (p.state === "EXPIRED") setStep("expired");
      } catch {
        /* transient; the next tick retries */
      }
    };
    const id = setInterval(tick, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [step, challenge]);

  const qrStatus: QRScanStatus = progress?.deviceLinked ? "paired" : "waiting";

  if (step === "done") {
    return (
      <AuthFrame
        title="Account recovered"
        description="Your new phone is now your NexusID device."
      >
        <div className="grid gap-4 text-sm text-text-muted">
          <p className="flex items-start gap-2 text-foreground">
            <CircleCheck
              className="mt-0.5 size-4 shrink-0 text-success"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            Recovery complete. Your old phone&apos;s key is revoked, so it can
            no longer sign in or share proofs.
          </p>
          {progress?.credentialsExpected ? (
            <p>
              {progress.credentialsReissued} of {progress.credentialsExpected}{" "}
              credentials were issued again to your new phone.
            </p>
          ) : null}
          <p>We sent a confirmation to your email address.</p>
          <Button asChild className="w-full">
            <Link href="/auth/login">Sign in</Link>
          </Button>
        </div>
      </AuthFrame>
    );
  }

  if (step === "qr" || step === "expired") {
    return (
      <AuthFrame
        size="lg"
        title="Link your new phone"
        description="Your old phone's key is revoked. Open NexusID on the new phone, choose “Recover your account” and use this code."
      >
        <div className="grid gap-6 md:grid-cols-[auto_1fr] md:items-start">
          <QRPanel
            value={step === "expired" ? null : (challenge?.qrPayload ?? null)}
            ttlSeconds={120}
            status={qrStatus}
            onExpire={() => {
              if (!progress?.deviceLinked) setStep("expired");
            }}
            showSteps={false}
            doneLabel="Phone linked"
            qrLabel="NexusID account recovery QR code"
          />
          <div className="grid gap-4 text-sm text-text-muted">
            {step === "expired" ? (
              <>
                <ErrorLine message="This code expired before a phone used it. Your re-verification still counts for a few minutes: enter your password to get a new code." />
                <Button onClick={() => setStep("password")}>
                  Show a new code
                </Button>
              </>
            ) : progress?.deviceLinked ? (
              <p
                className="flex items-center gap-2 text-foreground"
                aria-live="polite"
              >
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Phone linked. Issuing your credentials again (
                {progress.credentialsReissued ?? 0} of{" "}
                {progress.credentialsExpected ?? 0})…
              </p>
            ) : (
              <>
                <p className="flex items-center gap-2">
                  <Smartphone
                    className="size-4"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  The code works once and expires after 2 minutes.
                </p>
                <p>
                  No camera on the phone? Copy the code and paste it in the app.
                </p>
                <Button
                  variant="outline"
                  className="gap-2"
                  onClick={async () => {
                    if (!challenge) return;
                    await navigator.clipboard.writeText(challenge.qrPayload);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                >
                  <Copy
                    className="size-4"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  {copied ? "Copied" : "Copy code"}
                </Button>
              </>
            )}
          </div>
        </div>
      </AuthFrame>
    );
  }

  if (step === "reverify" && accountId) {
    return (
      <AuthFrame
        size="lg"
        title="Re-verify your identity"
        description={
          held.length > 0
            ? "Confirm each credential you held with its issuer. What you enter goes straight to the issuer, never to NexusID."
            : "Confirm your identity with at least one issuer. What you enter goes straight to the issuer, never to NexusID."
        }
      >
        <div className="grid gap-4">
          {error && <ErrorLine message={error} />}
          {shown.map((category) => (
            <IssuerCard
              key={category}
              category={category}
              accountId={accountId}
              done={live(confirmations[category])}
              onConfirmed={(c) =>
                setConfirmations((prev) => ({ ...prev, [category]: c }))
              }
            />
          ))}
          <Button
            className="w-full"
            disabled={!ready || busy}
            onClick={() => void confirm(confirmations)}
          >
            {busy && (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            )}
            Continue
          </Button>
        </div>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame
      title="Recover your account"
      description="Lost your phone? Sign in with your email and password, re-verify with your issuer, then link a new phone."
      footer={
        <Link href="/auth/login/password" className="hover:text-foreground">
          Back to sign in
        </Link>
      }
    >
      <form onSubmit={signIn} noValidate className="grid gap-5">
        {error && <ErrorLine message={error} />}
        <AuthField id="email" label="Email">
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </AuthField>
        <AuthField id="password" label="Password">
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </AuthField>
        <Button type="submit" className="w-full" disabled={busy}>
          {busy && (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          )}
          {busy ? "Checking…" : "Continue"}
        </Button>
      </form>
    </AuthFrame>
  );
}

// ─── One issuer's re-verification form (IF-001, API-011) ─────────────────────

function IssuerCard({
  category,
  accountId,
  done,
  onConfirmed,
}: {
  category: AttributeCategory;
  accountId: string;
  done: boolean;
  onConfirmed: (c: Confirmation) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const Icon = ICON[category];

  const field = (
    name: string,
    label: string,
    type = "text",
    placeholder?: string,
  ) => (
    <AuthField id={`${category}-${name}`} label={label}>
      <Input
        id={`${category}-${name}`}
        type={type}
        placeholder={placeholder}
        autoComplete="off"
        value={values[name] ?? ""}
        onChange={(e) => setValues((v) => ({ ...v, [name]: e.target.value }))}
      />
    </AuthField>
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (category === "identity" && !sessionId) {
        const { session_id } = await issuerPost<{ session_id: string }>(
          "identity",
          "/verify",
          {
            cnic: values.cnic ?? "",
            phone: values.phone ?? "",
          },
        );
        setSessionId(session_id);
        return;
      }
      const body =
        category === "identity"
          ? { session_id: sessionId, otp: values.otp ?? "" }
          : category === "education"
            ? {
                degree_number: values.degree_number ?? "",
                university: values.university ?? "",
                student_name: values.student_name ?? "",
              }
            : {
                username: values.username ?? "",
                password: values.password ?? "",
              };
      const c = await issuerPost<Confirmation>(category, "/reverify", {
        ...body,
        account_id: accountId,
      });
      setValues({});
      onConfirmed(c);
    } catch (err) {
      // UC-007 5.E1 — the issuer could not confirm: recovery stays refused.
      setError((err as Error).message);
      if (category === "identity") setSessionId(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="grid gap-4 rounded-lg border border-border bg-inset p-4"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-sm font-medium text-foreground">
          <Icon
            className="size-4 text-text-muted"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          {LABEL[category]}
        </span>
        {done && (
          <span className="flex items-center gap-1.5 text-xs text-success">
            <CircleCheck
              className="size-3.5"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            Confirmed
          </span>
        )}
      </div>
      {!done && (
        <>
          {error && <ErrorLine message={error} />}
          {category === "identity" &&
            (sessionId ? (
              field(
                "otp",
                "One-time code sent to your phone number",
                "text",
                "6 digits",
              )
            ) : (
              <>
                {field("cnic", "CNIC", "text", "12345-1234567-1")}
                {field(
                  "phone",
                  "Phone number registered with NADRA",
                  "tel",
                  "03001234567",
                )}
              </>
            ))}
          {category === "education" && (
            <>
              {field("degree_number", "Degree number")}
              {field("university", "University")}
              {field("student_name", "Name on the degree")}
            </>
          )}
          {category === "enrollment" && (
            <>
              {field("username", "Student portal username")}
              {field("password", "Student portal password", "password")}
            </>
          )}
          <Button type="submit" variant="secondary" disabled={busy}>
            {busy && (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            )}
            {category === "identity" && !sessionId ? "Send code" : "Re-verify"}
          </Button>
        </>
      )}
    </form>
  );
}
