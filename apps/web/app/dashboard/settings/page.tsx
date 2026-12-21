"use client";

// End User settings. Four grouped sections (DESIGN.md: grouped settings rows),
// each with its own loading, empty and error state (§7):
//   Account                 GET  /users/me
//   Paired browsers/devices API-026 list · API-027 revoke (FR-038) — PairedDevices
//   Push notifications      PUT  /users/me/push-preferences
//   Delete account          DELETE /users/me, then API-051 clears the session cookie

import { useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { BellOff, Loader2, Trash2, UserRound } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/nexus/EmptyState";
import { ErrorState } from "@/components/nexus/ErrorState";
import { OutcomeBadge } from "@/components/nexus/OutcomeBadge";
import { PageHeader } from "@/components/nexus/PageHeader";
import { PairedDevices } from "@/components/nexus/PairedDevices";
import { useNow } from "@/hooks/use-now";
import {
  useDeleteAccount,
  useMe,
  useUpdatePushPreferences,
  type Me,
  type PushPreferences,
} from "@/lib/userApi";

export default function SettingsPage() {
  const now = useNow();
  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader
        title="Settings"
        description="Your account, the browsers that can reach your phone, and which notifications you get."
      />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <div className="min-w-0 space-y-6">
          <AccountSection />
          <PushSection />
        </div>
        <div className="min-w-0 space-y-6">
          <PairedDevices now={now} />
          <DeleteAccountSection />
        </div>
      </div>
    </div>
  );
}

// ── Shared section chrome ────────────────────────────────────────────────────

function SectionHeader({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="space-y-1 border-b border-border-subtle p-4 sm:p-5">
      <h2 className="font-display text-base font-semibold text-foreground">
        {title}
      </h2>
      <p className="text-sm text-text-muted">{description}</p>
    </div>
  );
}

function RowsSkeleton({ rows }: { rows: number }) {
  return (
    <div className="space-y-4 p-4 sm:p-5" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center justify-between gap-4">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 w-40" />
        </div>
      ))}
    </div>
  );
}

// ── Account ──────────────────────────────────────────────────────────────────

function AccountSection() {
  const me = useMe();

  return (
    <Card className="flex flex-col">
      <SectionHeader
        title="Account"
        description="Who this wallet belongs to. Your credentials themselves stay on your phone."
      />
      {me.isLoading ? (
        <RowsSkeleton rows={4} />
      ) : me.isError ? (
        <ErrorState
          bare
          title="Couldn't load your account"
          message={(me.error as Error).message}
          onRetry={() => me.refetch()}
          retrying={me.isFetching}
        />
      ) : !me.data || (!me.data.name && !me.data.email) ? (
        <EmptyState
          bare
          icon={UserRound}
          title="No account details yet"
          description="This account was created from the NexusID app and has no name or email on file."
        />
      ) : (
        <AccountRows me={me.data} />
      )}
    </Card>
  );
}

function AccountRows({ me }: { me: Me }) {
  const rows: { label: string; value: React.ReactNode }[] = [
    {
      label: "Name",
      value: me.name ?? <span className="text-text-faint">Not set</span>,
    },
    {
      label: "Email",
      value: me.email ?? <span className="text-text-faint">Not set</span>,
    },
    {
      label: "Member since",
      value: format(new Date(me.createdAt), "d MMM yyyy"),
    },
    {
      label: "Device key",
      value: <OutcomeBadge state={me.publicKey ? "paired" : "not-paired"} />,
    },
  ];
  return (
    <dl className="divide-y divide-border-subtle">
      {rows.map((r) => (
        <div
          key={r.label}
          className="flex items-center justify-between gap-4 px-4 py-3 sm:px-5"
        >
          <dt className="shrink-0 text-sm text-text-muted">{r.label}</dt>
          <dd className="min-w-0 truncate text-right text-sm text-foreground">
            {r.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

// ── Push notifications ───────────────────────────────────────────────────────

const PUSH_ROWS: {
  key: keyof PushPreferences;
  title: string;
  description: string;
}[] = [
  {
    key: "verificationRequests",
    title: "Verification requests",
    description:
      "When a site asks you to prove something. Off: open the app to see waiting requests.",
  },
  {
    key: "credentialRevoked",
    title: "Credential revoked",
    description:
      "When an issuer revokes one of your credentials. The app still shows it as revoked.",
  },
];

function PushSection() {
  const me = useMe();
  const update = useUpdatePushPreferences();

  function toggle(key: keyof PushPreferences, value: boolean) {
    update.mutate(
      { [key]: value },
      {
        onSuccess: () =>
          toast.success(value ? "Notifications on" : "Notifications off"),
        onError: (err) =>
          toast.error("Couldn't save", { description: (err as Error).message }),
      },
    );
  }

  return (
    <Card className="flex flex-col">
      <SectionHeader
        title="Push notifications"
        description="Choose what NexusID sends to your phone."
      />
      {me.isLoading ? (
        <RowsSkeleton rows={2} />
      ) : me.isError ? (
        <ErrorState
          bare
          title="Couldn't load your notification settings"
          message={(me.error as Error).message}
          onRetry={() => me.refetch()}
          retrying={me.isFetching}
        />
      ) : !me.data?.pushEnabled ? (
        <EmptyState
          bare
          icon={BellOff}
          title="No phone registered for push"
          description="Sign in on the NexusID app and allow notifications. Your choices appear here once it registers."
        />
      ) : (
        <ul className="divide-y divide-border-subtle">
          {PUSH_ROWS.map((row) => {
            const id = `push-${row.key}`;
            return (
              <li
                key={row.key}
                className="flex items-start gap-3 px-4 py-4 sm:px-5"
              >
                <Checkbox
                  id={id}
                  className="mt-0.5"
                  checked={me.data!.pushPreferences[row.key]}
                  disabled={update.isPending}
                  onCheckedChange={(v) => toggle(row.key, v === true)}
                  aria-describedby={`${id}-desc`}
                />
                <div className="min-w-0 space-y-1">
                  <Label
                    htmlFor={id}
                    className="text-sm font-medium text-foreground"
                  >
                    {row.title}
                  </Label>
                  <p id={`${id}-desc`} className="text-xs text-text-muted">
                    {row.description}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

// ── Delete account ───────────────────────────────────────────────────────────

function DeleteAccountSection() {
  const router = useRouter();
  const me = useMe();
  const remove = useDeleteAccount();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");

  const expected = me.data?.email ?? "DELETE";
  const matches = typed.trim().toLowerCase() === expected.toLowerCase();

  function onDelete() {
    remove.mutate(undefined, {
      onSuccess: () => {
        toast.success("Account deleted");
        router.replace("/auth/login");
        router.refresh();
      },
      onError: (err) =>
        toast.error("Couldn't delete your account", {
          description: (err as Error).message,
        }),
    });
  }

  return (
    <Card className="flex flex-col border-danger/25">
      <SectionHeader
        title="Delete account"
        description="Removes your account, paired browsers and credential records from NexusID. Sites keep their outcome log, which never held your data."
      />
      {me.isLoading ? (
        <div className="p-4 sm:p-5">
          <Skeleton className="h-9 w-36" />
        </div>
      ) : me.isError ? (
        <ErrorState
          bare
          title="Couldn't load your account"
          message={(me.error as Error).message}
          onRetry={() => me.refetch()}
          retrying={me.isFetching}
        />
      ) : (
        <div className="p-4 sm:p-5">
          <Button
            variant="destructive"
            className="gap-1.5"
            onClick={() => {
              setTyped("");
              setOpen(true);
            }}
          >
            <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
            Delete account
          </Button>
        </div>
      )}

      <AlertDialog
        open={open}
        onOpenChange={(v) => !remove.isPending && setOpen(v)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete your NexusID account?</AlertDialogTitle>
            <AlertDialogDescription>
              Paired browsers stop reaching your phone and you are signed out
              everywhere. This can&apos;t be undone. Credentials on your phone
              stay there until you remove the app.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <Label htmlFor="confirm-delete" className="text-sm text-text-muted">
              Type <span className="font-mono text-foreground">{expected}</span>{" "}
              to confirm
            </Label>
            <Input
              id="confirm-delete"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>
              Cancel
            </AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={!matches || remove.isPending}
              onClick={onDelete}
              className="gap-1.5"
            >
              {remove.isPending && (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              )}
              {remove.isPending ? "Deleting…" : "Delete account"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
