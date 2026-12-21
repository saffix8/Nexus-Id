/**
 * Meridian scenario engine (browser side), shared by every demo page.
 *
 * Each page calls mountScenario(config) and gets the right-hand column:
 * option picker → summary → NexusID panel → action button → confirmation.
 *
 * 1. Asks Meridian's own server for a NexusID session (the server calls API-030
 *    with that site's API key — keys never reach this bundle).
 * 2. Renders the FR-032 integration snippet:
 *      <div id="nexusid-verify" data-session-id data-nonce data-platform data-condition>
 *    The NexusID extension's content script picks it up and mounts its UI in it.
 * 3. Polls the outcome through Meridian's server (API-031) every 2 s.
 *    VERIFIED unlocks the action; DECLINED / EXPIRED / FAILED offer "Try again",
 *    which opens a fresh session (sessions are single-use, BR-005).
 * 4. The action is accepted only after the server re-reads VERIFIED (FR-045).
 */

import "./style.css";
import "./meridian.css";

type Outcome = "PENDING" | "VERIFIED" | "DECLINED" | "EXPIRED" | "FAILED";
type PanelState =
  | "loading"
  | "pending"
  | "verified"
  | "declined"
  | "expired"
  | "failed"
  | "error"
  | "done";

export interface ScenarioOption {
  /** Predicate catalog code requested for this option. */
  predicate: string;
  title: string;
  detail: string;
  /** What the site asks, in the panel sub-heading. */
  ask: string;
  /** Rows of the summary card for this option. */
  summary?: Array<[label: string, value: string, total?: boolean]>;
  /** Overrides the config's action label for this option. */
  actionLabel?: string;
}

export interface ScenarioConfig {
  /** Server-side scenario id (server/shop-api.ts). */
  scenario: string;
  options: ScenarioOption[];
  pickerLabel?: string;
  summaryTitle?: string;
  actionLabel: string;
  actionHint: string;
  /** Shown above the button once verified. */
  unlockedHint: string;
  verifiedBanner: string;
  done: { title: string; body: string };
  declinedBody?: string;
  failedBody?: string;
}

interface Session {
  sessionId: string;
  nonce: string;
  platform: string;
  condition: string;
  conditionLabel: string;
  expiresAt: string;
}

interface OutcomeResponse {
  outcome: Outcome;
  conditionLabel: string;
  expiresAt: string | null;
  decidedAt: string | null;
}

const POLL_MS = 2000;
const REQUEST_TIMEOUT_MS = 8000;
const EXTENSION_GRACE_MS = 2500;

const STATUS_COPY: Record<PanelState, string> = {
  loading: "Starting a secure session…",
  pending: "Waiting for approval on your phone",
  verified: "Verified",
  declined: "Declined",
  expired: "Expired",
  failed: "Failed",
  error: "Could not start verification",
  done: "Verified",
};

class ShopApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function shopApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: { "content-type": "application/json", ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new ShopApiError(
      "Meridian could not be reached. Check your connection.",
      0,
    );
  }
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok)
    throw new ShopApiError(
      body.error ?? `Request failed (HTTP ${res.status})`,
      res.status,
    );
  return body;
}

const PANEL_HTML = `
<header class="nx-head">
  <span class="nx-mark" aria-hidden="true">
    <svg viewBox="0 0 24 24" width="16" height="16">
      <path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
      <path d="m8.5 12 2.5 2.5 4.5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  </span>
  <div>
    <h2 id="nx-title">Verify with NexusID</h2>
    <p class="nx-sub" id="nx-sub"></p>
  </div>
</header>
<div class="nx-status" role="status" aria-live="polite">
  <span class="nx-dot" aria-hidden="true"></span>
  <span class="nx-status-text" id="nx-status-text"></span>
  <span class="nx-countdown" id="nx-countdown"></span>
</div>
<div class="nx-slot" id="nx-slot"></div>
<div class="nx-banner" id="nx-banner" hidden>
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2" />
    <path d="m8 12 3 3 5-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
  <span id="nx-banner-text"></span>
</div>
<div class="nx-problem" id="nx-problem" hidden>
  <p class="nx-problem-title" id="nx-problem-title"></p>
  <p class="nx-problem-body" id="nx-problem-body"></p>
  <button type="button" class="nx-btn" id="nx-retry">Try again</button>
</div>
<p class="nx-privacy">Only the answer is shared. Never your data.</p>
<details class="nx-dev">
  <summary>What this page embeds</summary>
  <pre><code id="nx-snippet"></code></pre>
</details>`;

const LOCK_SVG = `
<span class="lock" aria-hidden="true">
  <svg class="lock-closed" viewBox="0 0 24 24" width="18" height="18">
    <rect x="5" y="11" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" fill="none" stroke="currentColor" stroke-width="2" />
  </svg>
  <svg class="lock-open" viewBox="0 0 24 24" width="18" height="18">
    <rect x="5" y="11" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2" />
    <path d="M8 11V7a4 4 0 0 1 7.5-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
  </svg>
</span>`;

const DONE_SVG = `
<svg viewBox="0 0 24 24" width="36" height="36" aria-hidden="true">
  <circle cx="12" cy="12" r="10" fill="#DCFCE7" />
  <path d="m7.5 12.5 3 3 6-7" fill="none" stroke="#15803D" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
</svg>`;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function mountScenario(cfg: ScenarioConfig): void {
  const host = document.getElementById("flow");
  if (!host) throw new Error("#flow missing");
  host.classList.add("checkout");

  let option = cfg.options[0]!;
  let session: Session | null = null;
  /** Bumped on every new session so late responses from an old one are ignored. */
  let generation = 0;
  let pollTimer: number | undefined;
  let countdownTimer: number | undefined;
  let extensionTimer: number | undefined;
  let pollFailures = 0;

  // ── Build the column ──────────────────────────────────────────────────────
  const picker = el("fieldset", "card picker");
  const summary = el("div", "card summary");
  const panel = el("section", "nx");
  panel.id = "nx-panel";
  panel.setAttribute("aria-labelledby", "nx-title");
  panel.innerHTML = PANEL_HTML;
  const actionBtn = el("button", "order-btn");
  actionBtn.type = "button";
  actionBtn.disabled = true;
  actionBtn.innerHTML = `${LOCK_SVG}<span class="order-label"></span>`;
  const actionLabel = actionBtn.querySelector<HTMLElement>(".order-label")!;
  const hint = el("p", "order-hint");
  hint.id = "order-hint";
  actionBtn.setAttribute("aria-describedby", "order-hint");
  const done = el("div", "card confirmation");
  done.hidden = true;
  done.tabIndex = -1;
  done.innerHTML = `${DONE_SVG}<div><h2></h2><p></p></div>`;

  if (cfg.options.length > 1) host.append(picker);
  host.append(summary, panel, actionBtn, hint, done);

  const q = <T extends HTMLElement>(id: string): T =>
    panel.querySelector<T>(`#${id}`)!;
  const statusText = q("nx-status-text");
  const countdown = q("nx-countdown");
  const slot = q("nx-slot");
  const banner = q("nx-banner");
  const problem = q("nx-problem");
  const problemTitle = q("nx-problem-title");
  const problemBody = q("nx-problem-body");
  const snippet = q("nx-snippet");
  const sub = q("nx-sub");
  q("nx-banner-text").textContent = cfg.verifiedBanner;

  // ── Option picker + summary ───────────────────────────────────────────────
  function renderSummary(): void {
    summary.replaceChildren();
    summary.append(el("h2", undefined, cfg.summaryTitle ?? "Summary"));
    const dl = el("dl");
    for (const [label, value, total] of option.summary ?? []) {
      const row = el("div", total ? "total" : undefined);
      row.append(el("dt", undefined, label), el("dd", undefined, value));
      dl.append(row);
    }
    summary.append(dl);
    summary.hidden = !option.summary?.length;
  }

  function renderPicker(): void {
    picker.replaceChildren();
    picker.append(el("legend", undefined, cfg.pickerLabel ?? "Choose one"));
    for (const o of cfg.options) {
      const label = el("label", "pick");
      const input = el("input");
      input.type = "radio";
      input.name = "option";
      input.value = o.predicate;
      input.checked = o === option;
      input.addEventListener("change", () => {
        if (option === o) return;
        option = o;
        refreshOption();
        void startSession();
      });
      const text = el("span", "pick-text");
      text.append(
        el("strong", undefined, o.title),
        el("small", undefined, o.detail),
      );
      label.append(input, text);
      picker.append(label);
    }
  }

  function refreshOption(): void {
    sub.textContent = option.ask;
    renderSummary();
    actionLabel.textContent = option.actionLabel ?? cfg.actionLabel;
  }

  // ── Rendering ─────────────────────────────────────────────────────────────
  function setState(state: PanelState): void {
    panel.dataset.state = state;
    statusText.textContent = STATUS_COPY[state];

    const terminalProblem =
      state === "declined" ||
      state === "expired" ||
      state === "failed" ||
      state === "error";
    problem.hidden = !terminalProblem;
    banner.hidden = !(state === "verified" || state === "done");

    if (state !== "pending") {
      stopCountdown();
      countdown.textContent = "";
    }

    const unlocked = state === "verified";
    actionBtn.disabled = !unlocked;
    actionBtn.classList.toggle("unlocked", unlocked || state === "done");
    hint.textContent = unlocked
      ? cfg.unlockedHint
      : state === "done"
        ? ""
        : cfg.actionHint;
    hint.classList.remove("danger");
  }

  function showProblem(title: string, body: string): void {
    problemTitle.textContent = title;
    problemBody.textContent = body;
  }

  function renderSnippet(s: Session): void {
    snippet.textContent = [
      '<div id="nexusid-verify"',
      `     data-session-id="${s.sessionId}"`,
      `     data-nonce="${s.nonce}"`,
      `     data-platform="${s.platform}"`,
      `     data-condition="${s.condition}"></div>`,
    ].join("\n");
  }

  /** Builds the FR-032 element. A fresh node each time so the content script sees it as new. */
  function mountIntegration(s: Session): void {
    slot.replaceChildren();

    const node = el("div");
    node.id = "nexusid-verify";
    node.dataset.sessionId = s.sessionId;
    node.dataset.nonce = s.nonce;
    node.dataset.platform = s.platform;
    node.dataset.condition = s.condition;

    // Shown only until the extension replaces the element's content.
    const fallback = el(
      "p",
      "nx-fallback",
      "Looking for the NexusID extension…",
    );
    node.append(fallback);
    slot.append(node);

    window.clearTimeout(extensionTimer);
    extensionTimer = window.setTimeout(() => {
      if (node.contains(fallback)) {
        fallback.textContent =
          "NexusID extension not found in this browser. Install it and pair your phone, then reload this page.";
        fallback.classList.add("missing");
      }
    }, EXTENSION_GRACE_MS);
  }

  // ── Countdown ─────────────────────────────────────────────────────────────
  function stopCountdown(): void {
    window.clearInterval(countdownTimer);
    countdownTimer = undefined;
  }

  function startCountdown(expiresAt: string): void {
    stopCountdown();
    const end = Date.parse(expiresAt);
    if (Number.isNaN(end)) return;

    const tick = () => {
      const left = Math.max(0, Math.round((end - Date.now()) / 1000));
      const m = Math.floor(left / 60);
      const s = String(left % 60).padStart(2, "0");
      countdown.textContent = left > 0 ? `${m}:${s}` : "0:00";
      countdown.classList.toggle("warn", left <= 30);
      if (left === 0) stopCountdown();
    };
    tick();
    countdownTimer = window.setInterval(tick, 1000);
  }

  // ── Polling (API-031 through Meridian's server) ───────────────────────────
  function stopPolling(): void {
    window.clearTimeout(pollTimer);
    pollTimer = undefined;
  }

  function schedulePoll(delay = POLL_MS): void {
    stopPolling();
    pollTimer = window.setTimeout(poll, delay);
  }

  async function poll(): Promise<void> {
    if (!session) return;
    const gen = generation;
    const id = session.sessionId;

    try {
      const o = await shopApi<OutcomeResponse>(
        `/shop-api/session/${encodeURIComponent(id)}/outcome?scenario=${encodeURIComponent(cfg.scenario)}`,
      );
      if (gen !== generation) return;
      pollFailures = 0;
      applyOutcome(o);
    } catch (err) {
      if (gen !== generation) return;
      pollFailures += 1;
      if (pollFailures >= 3) {
        statusText.textContent = "Connection lost, retrying…";
      }
      if (
        err instanceof ShopApiError &&
        (err.status === 404 || err.status === 401)
      ) {
        setState("failed");
        showProblem("Verification could not be checked", err.message);
        return;
      }
      schedulePoll(POLL_MS * Math.min(pollFailures, 3));
    }
  }

  function applyOutcome(o: OutcomeResponse): void {
    switch (o.outcome) {
      case "PENDING":
        if (panel.dataset.state !== "pending") setState("pending");
        else statusText.textContent = STATUS_COPY.pending;
        schedulePoll();
        return;

      case "VERIFIED":
        stopPolling();
        setState("verified");
        return;

      case "DECLINED":
        stopPolling();
        setState("declined");
        showProblem(
          "Request declined",
          cfg.declinedBody ??
            "The request was declined on the phone, so nothing was confirmed.",
        );
        return;

      case "EXPIRED":
        stopPolling();
        setState("expired");
        showProblem(
          "Request expired",
          "There was no answer from your phone in time. Start a new request to try again.",
        );
        return;

      case "FAILED":
      default:
        stopPolling();
        setState("failed");
        showProblem(
          "Verification failed",
          cfg.failedBody ??
            "NexusID could not confirm this from your phone, for example because no matching credential is in your wallet. Nothing can proceed with this request.",
        );
    }
  }

  // ── Session lifecycle ─────────────────────────────────────────────────────
  async function startSession(): Promise<void> {
    generation += 1;
    const gen = generation;
    session = null;
    pollFailures = 0;
    stopPolling();
    window.clearTimeout(extensionTimer);
    slot.replaceChildren();
    snippet.textContent = "";
    setState("loading");

    try {
      const s = await shopApi<Session>("/shop-api/session", {
        method: "POST",
        body: JSON.stringify({
          scenario: cfg.scenario,
          predicate: option.predicate,
        }),
      });
      if (gen !== generation) return;
      session = s;
      renderSnippet(s);
      mountIntegration(s);
      setState("pending");
      startCountdown(s.expiresAt);
      schedulePoll();
    } catch (err) {
      if (gen !== generation) return;
      setState("error");
      showProblem(
        "Could not start verification",
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  async function complete(): Promise<void> {
    if (!session || actionBtn.disabled) return;
    const id = session.sessionId;
    actionBtn.disabled = true;
    actionBtn.classList.add("busy");
    actionLabel.textContent = "Working…";

    try {
      // Meridian's server re-checks API-031 before accepting.
      const { reference } = await shopApi<{ reference: string }>(
        "/shop-api/complete",
        {
          method: "POST",
          body: JSON.stringify({ scenario: cfg.scenario, sessionId: id }),
        },
      );
      setState("done");
      actionBtn.hidden = true;
      hint.hidden = true;
      picker.querySelectorAll("input").forEach((i) => (i.disabled = true));
      done.querySelector("h2")!.textContent = cfg.done.title;
      const body = done.querySelector("p")!;
      body.replaceChildren(
        ...cfg.done.body
          .split("{ref}")
          .flatMap((part, i, all) =>
            i < all.length - 1
              ? [
                  document.createTextNode(part),
                  el("strong", undefined, reference),
                ]
              : [document.createTextNode(part)],
          ),
      );
      done.hidden = false;
      done.focus();
      const current = document.querySelector(".steps li.current");
      current?.classList.replace("current", "done");
      current?.removeAttribute("aria-current");
      const last = document.querySelector(".steps li:last-child");
      last?.classList.add("current");
      last?.setAttribute("aria-current", "step");
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      actionLabel.textContent = option.actionLabel ?? cfg.actionLabel;
      if (
        err instanceof ShopApiError &&
        (err.status === 403 || err.status === 409)
      ) {
        // The server would not accept this verification: start over.
        setState("failed");
        showProblem("Not accepted", message);
      } else {
        actionBtn.disabled = false;
        hint.textContent = message;
        hint.classList.add("danger");
      }
    } finally {
      actionBtn.classList.remove("busy");
    }
  }

  // ── Wiring ────────────────────────────────────────────────────────────────
  q<HTMLButtonElement>("nx-retry").addEventListener(
    "click",
    () => void startSession(),
  );
  actionBtn.addEventListener("click", () => void complete());

  // The extension announces outcomes on the page (FR-017). Not trusted —
  // it only makes us ask our server right away instead of waiting for the next poll.
  document.addEventListener("nexusid:result", () => {
    if (session && panel.dataset.state === "pending") schedulePoll(0);
  });

  document.addEventListener("visibilitychange", () => {
    if (
      document.visibilityState === "visible" &&
      session &&
      panel.dataset.state === "pending"
    )
      schedulePoll(0);
  });

  renderPicker();
  refreshOption();
  void startSession();
}
