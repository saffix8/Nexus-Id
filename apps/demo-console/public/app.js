// NexusID Demo Console — browser side. Plain ES module, no build step.
// Everything rendered from server data goes through textContent (h()), never innerHTML.

// ─── Tiny helpers ─────────────────────────────────────────────────────────────

const $ = (sel) => document.querySelector(sel);

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "dataset") Object.assign(el.dataset, v);
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

const PREDICATES = {
  AGE_OVER_18: "Age over 18",
  AGE_OVER_21: "Age over 21",
  NATIONALITY_PAKISTANI: "Pakistani national",
  DEGREE_BACHELOR_OR_HIGHER: "Bachelor's degree or higher",
  CGPA_AT_LEAST_2_0: "CGPA at least 2.0",
  CGPA_AT_LEAST_3_0: "CGPA at least 3.0",
  CGPA_AT_LEAST_3_5: "CGPA at least 3.5",
  ENROLLED_CURRENT: "Currently enrolled",
  EMPLOYMENT_ACTIVE: "Currently employed",
};

const pad = (n) => String(n).padStart(2, "0");
const clock = (d) => {
  if (!d) return "—";
  const t = new Date(d);
  return `${pad(t.getHours())}:${pad(t.getMinutes())}:${pad(t.getSeconds())}`;
};
function ago(d) {
  if (!d) return "—";
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 0) return "now";
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(d).toLocaleDateString();
}
const short = (s, n = 8) =>
  s ? (s.length > n * 2 + 1 ? `${s.slice(0, n)}…${s.slice(-4)}` : s) : "—";

let toastTimer;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 1800);
}

async function copy(text, what = "Copied") {
  try {
    await navigator.clipboard.writeText(text);
    toast(`${what} to clipboard`);
  } catch {
    toast("Copy failed. Select the text and press Ctrl+C");
  }
}

/** Monospace value that copies itself on click. */
const copyable = (value, display = value, label = "Copied") =>
  value
    ? h(
        "span",
        {
          class: "mono copyable",
          title: `Click to copy\n${value}`,
          onclick: () => copy(value, label),
        },
        display,
      )
    : h("span", { class: "faint" }, "—");

async function api(path, init) {
  const res = await fetch(path, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
  return body;
}
const post = (path, body) =>
  api(path, {
    method: "POST",
    headers: { "content-type": "application/json", "x-demo-console": "1" },
    body: JSON.stringify(body ?? {}),
  });

// ─── Status pills (DESIGN.md §3.2) ────────────────────────────────────────────

const TONE = {
  VERIFIED: "success",
  VALID: "success",
  ACTIVE: "success",
  PAIRED: "success",
  APPROVED: "success",
  CONSUMED: "muted",
  UP: "success",
  MATCH: "success",
  DISCLOSED: "success",
  COMPLETED: "success",
  FAILED: "danger",
  ERROR: "danger",
  "NOT SEEDED": "danger",
  DOWN: "danger",
  MISMATCH: "danger",
  HIGH: "danger",
  EXPIRED: "warning",
  MEDIUM: "warning",
  UNREACHABLE: "warning",
  DECLINED: "muted",
  REJECTED: "muted",
  REVOKED: "muted",
  LOW: "muted",
  OPTIONAL: "muted",
  DISMISSED: "muted",
  PENDING: "pending",
  RELAYED: "pending",
  WAITING: "pending",
  REVIEWED: "muted",
};
const pill = (label) => {
  const L = String(label ?? "—").toUpperCase();
  return h("span", { class: `pill ${TONE[L] ?? "muted"}` }, L);
};

const predCell = (code) =>
  code
    ? h(
        "span",
        { class: "pred" },
        PREDICATES[code] ?? code,
        h("span", { class: "code-chip" }, code),
      )
    : h("span", { class: "faint" }, "—");

// ─── Countdown rings, ticked once a second ────────────────────────────────────

function countdown(expiresAt, totalSec) {
  const el = h("span", {
    class: "cd",
    dataset: { exp: new Date(expiresAt).getTime(), total: totalSec },
  });
  tickOne(el);
  return el;
}
function tickOne(el) {
  const exp = Number(el.dataset.exp);
  const total = Number(el.dataset.total) || 120;
  const left = Math.max(0, Math.round((exp - Date.now()) / 1000));
  const r = 9;
  const c = 2 * Math.PI * r;
  const frac = Math.min(1, left / total);
  el.className = `cd ${left === 0 ? "done" : left <= 10 ? "dang" : left <= 30 ? "warn" : ""}`;
  el.replaceChildren(
    svgRing(r, c, c * (1 - frac)),
    document.createTextNode(
      left === 0 ? "expired" : `${Math.floor(left / 60)}:${pad(left % 60)}`,
    ),
  );
}
function svgRing(r, c, offset) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("width", "22");
  svg.setAttribute("height", "22");
  svg.setAttribute("viewBox", "0 0 22 22");
  svg.setAttribute("aria-hidden", "true");
  for (const [cls, extra] of [
    ["track", {}],
    ["bar", { "stroke-dasharray": c, "stroke-dashoffset": offset }],
  ]) {
    const circ = document.createElementNS(ns, "circle");
    Object.entries({
      cx: 11,
      cy: 11,
      r,
      fill: "none",
      "stroke-width": 2.5,
      class: cls,
      ...extra,
    }).forEach(([k, v]) => circ.setAttribute(k, v));
    svg.append(circ);
  }
  return svg;
}
setInterval(() => document.querySelectorAll(".cd").forEach(tickOne), 1000);

function table(columns, rows, { empty = "Nothing yet.", rowClass } = {}) {
  if (!rows.length) return h("div", { class: "empty" }, empty);
  return h(
    "div",
    { class: "tbl-wrap" },
    h(
      "table",
      {},
      h(
        "thead",
        {},
        h(
          "tr",
          {},
          columns.map((c) => h("th", {}, c.label)),
        ),
      ),
      h(
        "tbody",
        {},
        rows.map((r) =>
          h(
            "tr",
            { class: rowClass?.(r) },
            columns.map((c) => h("td", {}, c.render(r))),
          ),
        ),
      ),
    ),
  );
}

// ─── Tabs ─────────────────────────────────────────────────────────────────────

let activeTab = "demo";
function showTab(name) {
  activeTab = name;
  document
    .querySelectorAll(".tabs button")
    .forEach((b) =>
      b.setAttribute("aria-selected", String(b.dataset.tab === name)),
    );
  document
    .querySelectorAll(".tab")
    .forEach((s) => (s.hidden = s.id !== `tab-${name}`));
  history.replaceState(null, "", `#${name}`);
  if (name === "stack") loadJwks();
  if (name === "logs") loadLogs(true);
  if (name === "phone") loadPhone().then(() => refreshScreen());
}
document
  .querySelectorAll(".tabs button")
  .forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));
document.addEventListener("click", (e) => {
  const g = e.target.closest("[data-goto]");
  if (g) showTab(g.dataset.goto);
});

// ─── State polling (A + B) ────────────────────────────────────────────────────

let state = null;
const seenSessions = new Set();
let firstLoad = true;

async function loadState() {
  try {
    state = await api("/api/state");
    $("#refresh").textContent = `updated ${clock(state.now)}`;
    const banner = $("#db-banner");
    banner.hidden = !state.dbError;
    if (state.dbError)
      banner.textContent = `Database unreachable: ${state.dbError}. Start it with: docker start nexusid-postgres`;
    renderDemo();
    renderActivity();
    renderAccounts();
    renderProofPicks();
    firstLoad = false;
  } catch (err) {
    $("#refresh").textContent = `console offline (${err.message})`;
  }
}

// ── A1 OTP ─────────────────────────────────────────────────────

function renderOtp() {
  const [latest, ...older] = state.otps;
  const main = $("#otp-main");
  if (!latest) {
    main.className = "empty";
    main.textContent =
      "No OTP yet. Add a NADRA credential (CNIC → Send code) and it appears here. Needs NADRA started by bash dev-start.sh.";
    $("#otp-older").hidden = true;
    return;
  }
  const expired = new Date(latest.expiresAt).getTime() < Date.now();
  main.className = "";
  main.replaceChildren(
    h(
      "div",
      {
        class: `otp ${expired ? "expired" : ""}`,
        title: "Click to copy",
        onclick: () => copy(latest.otp, "OTP copied"),
      },
      latest.otp,
    ),
    h(
      "div",
      { class: "meta" },
      countdown(latest.expiresAt, 300),
      h(
        "span",
        {},
        "session ",
        h("span", { class: "mono" }, short(latest.sessionId)),
      ),
      latest.approximate
        ? h("span", { class: "faint" }, "(expiry estimated)")
        : null,
    ),
    h(
      "button",
      { class: "btn primary", onclick: () => copy(latest.otp, "OTP copied") },
      "Copy OTP",
    ),
  );
  $("#otp-older").hidden = older.length === 0;
  $("#otp-list").replaceChildren(
    ...older.map((o) =>
      h(
        "li",
        {},
        copyable(o.otp),
        h(
          "span",
          { class: "faint mono" },
          `${short(o.sessionId)} · exp ${clock(o.expiresAt)}`,
        ),
      ),
    ),
  );
}

// ── A2 / A3 QR links ───────────────────────────────────────────

function qrState(q) {
  const s = state.db?.challengeStatus?.[q.challengeId];
  const expired = new Date(q.expiresAt).getTime() < Date.now();
  if (s && s.status !== "pending") return { label: s.status.toUpperCase(), user: s.user, live: false };
  return { label: expired ? "EXPIRED" : "PENDING", user: null, live: !expired };
}

/** Latest browser that is paired right now (device_pairings.status = paired). */
const activePairing = () => (state.db?.pairings ?? []).find((r) => r.status === "paired") ?? null;

function extensionHint() {
  if (extState === "missing")
    return h(
      "div",
      { class: "warnbox" },
      h("b", {}, "The NexusID extension is not active in this browser. "),
      "Open chrome://extensions → Developer mode → Load unpacked → apps/extension, then reload this page. Use the same Chrome profile for the extension, this console and the End User dashboard.",
    );
  return null;
}

function renderQr(purpose, sel) {
  const q = state.qr.find((x) => x.purpose === purpose);
  const main = $(sel);
  main.className = "";
  const parts = [];

  if (purpose === "PAIRING") {
    const ap = activePairing();
    parts.push(
      h(
        "div",
        { class: "meta" },
        ap ? pill("Paired") : pill("Not paired"),
        ap
          ? h("span", {}, h("b", {}, ap.user ?? "?"), ap.browserLabel ? ` · ${ap.browserLabel}` : "", ` · ${ago(ap.pairedAt)}`)
          : h("span", { class: "muted" }, "No browser is paired, so requests cannot reach the dashboard or phone."),
      ),
    );
  }

  if (!q) {
    parts.push(
      h(
        "div",
        { class: "empty" },
        purpose === "PAIRING"
          ? "No pairing code yet. Open the extension popup → Pair device (or New code). The link appears here within 2 s."
          : "No sign-in code yet. Open localhost:3000/auth/login and the link appears here.",
      ),
    );
    main.replaceChildren(...parts.filter(Boolean), ...(purpose === "PAIRING" && extensionHint() ? [extensionHint()] : []));
    return;
  }

  const st = qrState(q);
  parts.push(
    h(
      "div",
      { class: "meta" },
      pill(st.live ? "Code live" : st.label === "PENDING" ? "Expired" : st.label === "EXPIRED" ? "Expired" : `Used · ${st.label}`),
      st.live ? countdown(q.expiresAt, 120) : null,
      st.user ? h("span", {}, "by ", h("b", {}, st.user)) : null,
      q.browserLabel ? h("span", {}, q.browserLabel) : null,
      h("span", { class: "faint" }, `created ${clock(q.at)}`),
    ),
    h("div", { class: `link-box ${st.live ? "" : "dead"}` }, q.qrPayload),
  );

  if (st.live) {
    const phoneReady = Boolean(phone?.device?.appInstalled);
    parts.push(
      h(
        "div",
        { class: "row wrap" },
        h("button", { class: "btn primary", onclick: () => copy(q.qrPayload, "Link copied") }, "Copy link"),
        h("a", { class: "btn", href: q.qrPayload, target: "_blank", rel: "noopener" }, "Open in new tab"),
        phoneReady
          ? h(
              "button",
              { class: "btn", title: "Types the link into the focused field on the phone (Scan → Paste code)", onclick: () => phoneAction("type-link", { text: q.qrPayload }) },
              "Type on phone",
            )
          : null,
      ),
      h(
        "p",
        { class: "faint" },
        purpose === "PAIRING"
          ? "Web: open the link in the tab where the End User is signed in → Pair → Approve. Phone: Scan → Paste code → tap the box → Type on phone → Pair."
          : "Open in a browser where the End User is signed in (holds the device key) → Sign in. Or on the phone: Scan → Paste code.",
      ),
    );
  } else {
    parts.push(
      h(
        "div",
        { class: "warnbox" },
        st.label === "PENDING" || st.label === "EXPIRED"
          ? purpose === "PAIRING"
            ? "This code expired (codes live 120 s, single use). In the extension popup click New code; the fresh link replaces this one automatically."
            : "This code expired. Reload localhost:3000/auth/login for a fresh one."
          : purpose === "PAIRING"
            ? "This code was already used. To pair another browser, click Pair device / New code in its extension popup."
            : "This code was already used for a sign-in.",
      ),
    );
  }
  main.replaceChildren(...parts.filter(Boolean), ...(purpose === "PAIRING" && extensionHint() ? [extensionHint()] : []));
}

// ── A4 static accounts ─────────────────────────────────────────

function renderAccountsStatic() {
  const group = (title, pairs) =>
    h(
      "div",
      { class: "kv-group" },
      h("h4", {}, title),
      h(
        "dl",
        { class: "kv" },
        pairs.flatMap(([k, v]) => [
          h("dt", {}, k),
          h("dd", {}, typeof v === "string" ? v : v),
        ]),
      ),
    );
  const users = (state?.db?.users ?? [])
    .filter((u) => u.email && u.hasDeviceKey)
    .slice(0, 4);
  $("#accounts-static").replaceChildren(
    group("Service Provider: Shop A", [
      [
        "Portal login",
        copyable(
          "http://localhost:3000/auth/provider-login",
          "localhost:3000/auth/provider-login",
        ),
      ],
      ["Email", copyable("shop-a@nexusid.demo")],
      ["Password", copyable("ShopA-Demo-2026")],
      ["API key", copyable("nxk_shop_a_demo_key_2026")],
      ["Shop site", copyable("http://localhost:3001", "localhost:3001")],
    ]),
    group("End User", [
      [
        "Sign in",
        copyable(
          "http://localhost:3000/auth/login",
          "localhost:3000/auth/login",
        ),
      ],
      ["Demo account", copyable("admin@nexusid.com")],
      [
        "With device key",
        users.length
          ? h(
              "span",
              {},
              users.map((u, i) => [i ? ", " : "", copyable(u.email)]),
            )
          : h("span", { class: "faint" }, "none yet"),
      ],
    ]),
    group("Sandbox issuer inputs", [
      [
        "NADRA",
        "any CNIC like 12345-1234567-1, phone 03001234567 → OTP shows above. DOB 2000-01-15 → Age over 18 / 21, Pakistani",
      ],
      [
        "HEC",
        "any name, degree number, university → BS Computer Science (Bachelor's or higher)",
      ],
      [
        "Air University",
        "any username / password → Simulated Test Student, CGPA 3.45, Active",
      ],
      [
        "LinkedIn",
        "Connect → sandbox consent page → Allow → Currently employed",
      ],
    ]),
  );
}

// ── B1/B2 sessions ─────────────────────────────────────────────

function sessionLabel(s) {
  if (s.result?.outcome) return s.result.outcome;
  if (s.status === "pending" && new Date(s.expiresAt).getTime() < Date.now())
    return "EXPIRED";
  if (s.status === "pending" && s.relayedAt) return "RELAYED";
  if (s.status === "rejected") return "DECLINED";
  return s.status;
}

function sessionColumns(full) {
  const cols = [
    {
      label: "Created",
      render: (s) =>
        h(
          "span",
          { title: new Date(s.createdAt).toLocaleString() },
          clock(s.createdAt),
        ),
    },
    { label: "Verifier", render: (s) => s.verifier ?? "—" },
    { label: "Predicate", render: (s) => predCell(s.predicate) },
    {
      label: "Outcome",
      render: (s) => {
        const L = sessionLabel(s);
        const live = ["PENDING", "RELAYED"].includes(String(L).toUpperCase());
        return h(
          "span",
          { class: "row", style: "margin:0" },
          pill(L),
          live ? countdown(s.expiresAt, 120) : null,
        );
      },
    },
    { label: "Session", render: (s) => copyable(s.id, short(s.id)) },
  ];
  if (!full) return cols;
  return [
    ...cols,
    { label: "Nonce", render: (s) => copyable(s.nonce, short(s.nonce, 6)) },
    {
      label: "User",
      render: (s) => s.user ?? h("span", { class: "faint" }, "—"),
    },
    { label: "Issuer", render: (s) => s.result?.issuer ?? "—" },
    {
      label: "Proof hash",
      render: (s) =>
        copyable(s.result?.proofHash, short(s.result?.proofHash, 6)),
    },
    {
      label: "Took",
      render: (s) => {
        const end = s.result?.verifiedAt ?? s.completedAt ?? s.rejectedAt;
        return end
          ? `${((new Date(end) - new Date(s.createdAt)) / 1000).toFixed(1)} s`
          : "—";
      },
    },
  ];
}

function renderActivity() {
  const d = state.db;
  if (!d) return;
  const fresh = (s) => {
    const isNew = !firstLoad && !seenSessions.has(`${s.id}:${sessionLabel(s)}`);
    return isNew ? "fresh" : null;
  };
  const kp = [
    ["Sessions", d.counts.sessions],
    ["Verified", d.counts.verified],
    ["Used nonces", d.counts.usedNonces],
    ["Active pairings", d.counts.activePairings],
    ["Credentials", d.counts.credentials],
    ["Users", d.counts.users],
  ];
  $("#kpis").replaceChildren(
    ...kp.map(([l, n]) =>
      h(
        "div",
        { class: "kpi" },
        h("div", { class: "eyebrow" }, l),
        h("div", { class: "n" }, n),
      ),
    ),
  );

  $("#sessions").replaceChildren(
    table(sessionColumns(true), d.sessions, {
      empty: "No sessions yet.",
      rowClass: fresh,
    }),
  );
  $("#sessions-mini").replaceChildren(
    table(sessionColumns(false), d.sessions.slice(0, 6), {
      empty: "No sessions yet. Open Shop A or use the test request above.",
      rowClass: fresh,
    }),
  );
  d.sessions.forEach((s) => seenSessions.add(`${s.id}:${sessionLabel(s)}`));

  const f = $("#audit-filter").value.trim().toLowerCase();
  const audit = d.audit.filter(
    (a) => !f || a.eventType.toLowerCase().includes(f),
  );
  $("#audit").replaceChildren(
    table(
      [
        {
          label: "Time",
          render: (a) =>
            h(
              "span",
              { title: new Date(a.createdAt).toLocaleString() },
              clock(a.createdAt),
            ),
        },
        {
          label: "Event",
          render: (a) => h("span", { class: "mono" }, a.eventType),
        },
        {
          label: "Request",
          render: (a) => copyable(a.requestId, short(a.requestId)),
        },
        {
          label: "Metadata",
          render: (a) =>
            a.metadata && Object.keys(a.metadata).length
              ? h(
                  "span",
                  {
                    class: "mono trunc",
                    title: JSON.stringify(a.metadata, null, 2),
                  },
                  JSON.stringify(a.metadata),
                )
              : h("span", { class: "faint" }, "—"),
        },
      ],
      audit,
      { empty: f ? "No matching events." : "No audit events yet." },
    ),
  );

  $("#nonces").replaceChildren(
    table(
      [
        { label: "Used", render: (n) => clock(n.usedAt) },
        {
          label: "Nonce",
          render: (n) => copyable(n.nonce, short(n.nonce, 10)),
        },
      ],
      d.nonces,
      { empty: "No nonces consumed yet." },
    ),
  );

  $("#fraud").replaceChildren(
    table(
      [
        { label: "Time", render: (x) => clock(x.createdAt) },
        {
          label: "Risk",
          render: (x) =>
            h(
              "span",
              { class: "row", style: "margin:0" },
              pill(x.riskLevel ?? "—"),
              x.riskScore ?? "",
            ),
        },
        {
          label: "Request",
          render: (x) => copyable(x.requestId, short(x.requestId)),
        },
        { label: "Status", render: (x) => pill(x.status) },
      ],
      d.fraud,
      {
        empty:
          "No fraud flags. The ML service is not wired into the verification flow yet (designed, next sprint).",
      },
    ),
  );
}

// ── B4/B5/B7/B8 accounts ───────────────────────────────────────

function renderAccounts() {
  const d = state.db;
  if (!d) return;
  $("#users").replaceChildren(
    table(
      [
        {
          label: "Email",
          render: (u) =>
            u.email ?? h("span", { class: "faint" }, "device-only account"),
        },
        { label: "Name", render: (u) => u.name ?? "—" },
        {
          label: "Device key",
          render: (u) =>
            u.hasDeviceKey
              ? h(
                  "span",
                  { class: "row", style: "margin:0" },
                  pill("Valid"),
                  h("span", { class: "mono" }, u.keyFingerprint),
                )
              : pill("None"),
        },
        {
          label: "Device",
          render: (u) =>
            u.device ?? h("span", { class: "faint" }, "web / unknown"),
        },
        { label: "Push", render: (u) => (u.hasPushToken ? "yes" : "no") },
        { label: "Credentials", render: (u) => u.counts.credentials },
        { label: "Pairings", render: (u) => u.counts.pairings },
        { label: "Sessions", render: (u) => u.counts.verificationRequests },
        { label: "Key updated", render: (u) => ago(u.updatedAt) },
        { label: "ID", render: (u) => copyable(u.id, short(u.id)) },
      ],
      d.users,
      { empty: "No users yet." },
    ),
  );

  $("#credentials").replaceChildren(
    table(
      [
        { label: "User", render: (c) => c.user ?? "—" },
        {
          label: "Issuer",
          render: (c) =>
            h(
              "span",
              { class: "pred" },
              c.issuerName,
              h("span", { class: "code-chip" }, c.issuerDid),
            ),
        },
        { label: "Type", render: (c) => c.credentialType },
        {
          label: "Status",
          render: (c) => {
            const exp = new Date(c.expiresAt).getTime() < Date.now();
            return pill(
              c.status === "active" ? (exp ? "Expired" : "Valid") : c.status,
            );
          },
        },
        {
          label: "Server holds",
          render: (c) =>
            c.metadataKeys.length
              ? h(
                  "span",
                  { class: "mono trunc", title: c.metadataKeys.join(", ") },
                  c.metadataKeys.join(", "),
                )
              : h("span", { class: "faint" }, "—"),
        },
        { label: "Issued", render: (c) => ago(c.issuedAt) },
        {
          label: "Expires",
          render: (c) => new Date(c.expiresAt).toLocaleDateString(),
        },
        { label: "jti", render: (c) => copyable(c.jti, short(c.jti)) },
      ],
      d.credentials,
      { empty: "No credentials registered." },
    ),
  );

  $("#pairings").replaceChildren(
    table(
      [
        { label: "Created", render: (r) => clock(r.createdAt) },
        { label: "Browser", render: (r) => r.browserLabel ?? "—" },
        { label: "User", render: (r) => r.user ?? "—" },
        {
          label: "Status",
          render: (r) => {
            const L =
              r.status === "pending" && new Date(r.expiresAt) < Date.now()
                ? "Expired"
                : r.status;
            return h(
              "span",
              { class: "row", style: "margin:0" },
              pill(L),
              L === "pending" ? countdown(r.expiresAt, 120) : null,
            );
          },
        },
        {
          label: "Paired",
          render: (r) => (r.pairedAt ? ago(r.pairedAt) : "—"),
        },
      ],
      d.pairings,
      { empty: "No pairings yet." },
    ),
  );

  $("#signins").replaceChildren(
    table(
      [
        { label: "Created", render: (r) => clock(r.createdAt) },
        { label: "Browser", render: (r) => r.browserLabel ?? "—" },
        { label: "User", render: (r) => r.user ?? "—" },
        {
          label: "Status",
          render: (r) => {
            const L =
              r.status === "pending" && new Date(r.expiresAt) < Date.now()
                ? "Expired"
                : r.status;
            return h(
              "span",
              { class: "row", style: "margin:0" },
              pill(L),
              L === "pending" ? countdown(r.expiresAt, 120) : null,
            );
          },
        },
      ],
      d.signIns,
      { empty: "No QR sign-ins yet." },
    ),
  );
}

function renderDemo() {
  renderOtp();
  renderQr("PAIRING", "#pair-main");
  renderQr("SIGN_IN", "#signin-main");
  renderAccountsStatic();
  renderPredicates();
  renderTest();
}

$("#audit-filter").addEventListener("input", () => state && renderActivity());

// ─── Extension presence probe ─────────────────────────────────────────────────
// The content script flags every #nexusid-verify element it sees (data-nexusid-processed).
// An empty one only gets a validation message: no backend call. Hidden, removed after.

let extState = "checking"; // checking | active | missing
function probeExtension() {
  if (document.getElementById("nexusid-verify")) return; // a test request is mounted
  extState = "checking";
  renderExtChip();
  const probe = h("div", { id: "nexusid-verify", "aria-hidden": "true" });
  const box = h("div", { hidden: true }, probe);
  document.body.append(box);
  setTimeout(() => {
    extState = probe.dataset.nexusidProcessed ? "active" : "missing";
    box.remove();
    renderExtChip();
    if (state) renderDemo();
  }, 2500);
}
function renderExtChip() {
  const chip = $("#ext-chip");
  chip.className = `pill ${extState === "active" ? "success" : extState === "missing" ? "danger" : "muted"}`;
  chip.textContent = extState === "active" ? "Extension active" : extState === "missing" ? "Extension not found" : "Extension …";
  chip.title =
    extState === "missing"
      ? "The NexusID content script did not run on this page. Load apps/extension unpacked in this Chrome profile, then reload. Click to re-check."
      : "Click to re-check";
}
$("#ext-chip").addEventListener("click", probeExtension);

// ─── D3 test verification request ─────────────────────────────────────────────

const predSelect = $("#test-predicate");
let predSig = "";
function renderPredicates() {
  const allowed = state?.shopA?.predicates ?? ["AGE_OVER_18"];
  const sig = allowed.join();
  if (sig === predSig) return;
  predSig = sig;
  const keep = predSelect.value;
  predSelect.replaceChildren(
    ...Object.entries(PREDICATES).map(([code, label]) =>
      h(
        "option",
        { value: code, disabled: !allowed.includes(code) },
        `${label} · ${code}${allowed.includes(code) ? "" : " (not enabled for Shop A)"}`,
      ),
    ),
  );
  predSelect.value = allowed.includes(keep) ? keep : allowed[0] ?? "AGE_OVER_18";
}

let testPoll = null;
let test = null; // { session, el, outcome }

function step(ok, title, detail) {
  const icon = ok === true ? "✓" : ok === false ? "✗" : "…";
  return h(
    "li",
    { class: `step ${ok === true ? "ok" : ok === false ? "bad" : "wait"}` },
    h("span", { class: "ic", "aria-hidden": "true" }, icon),
    h("div", {}, h("div", {}, title), detail ? h("div", { class: "faint" }, detail) : null),
  );
}

function renderTest() {
  if (!test) return;
  const s = test.session;
  const row = state?.db?.sessions.find((x) => x.id === s.sessionId);
  const picked = Boolean(test.el.dataset.nexusidProcessed);
  const age = (Date.now() - test.started) / 1000;
  const outcome = test.outcome ?? "PENDING";
  const done = outcome !== "PENDING";
  const ap = activePairing();

  let relay;
  if (row?.relayedAt) relay = step(true, "Relayed to the paired account (API-032)", `routed to ${row.user ?? "the paired user"}`);
  else if (done) relay = step(null, "Relayed to the paired account (API-032)", "not relayed");
  else if (!picked && age > 3) relay = step(false, "Relayed to the paired account (API-032)", "Nothing to relay: the extension did not see the request.");
  // The extension's own verdict for THIS browser (device_pairings can't tell which browser holds a token).
  else if (/not paired/i.test(test.el.innerText))
    relay = step(
      false,
      "Relayed to the paired account (API-032)",
      "The extension in this browser is not paired (another browser may be). Popup → New code → open the console's pairing link in the signed-in tab → Pair, then start a new request.",
    );
  else if (!ap && age > 3)
    relay = step(false, "Relayed to the paired account (API-032)", "No browser is paired. Pair first (Extension pairing card above), then start a new request.");
  else if (age > 8) relay = step(false, "Relayed to the paired account (API-032)", "The extension saw it but did not relay. Open its popup: is it Paired? If not, pair again.");
  else relay = step(null, "Relayed to the paired account (API-032)");

  $("#test-result").replaceChildren(
    h(
      "div",
      { class: "meta" },
      pill(outcome),
      !done ? countdown(s.expiresAt, 120) : null,
      h("span", {}, "session ", copyable(s.sessionId, short(s.sessionId))),
      h("span", {}, "nonce ", copyable(s.nonce, short(s.nonce, 6))),
    ),
    h(
      "ol",
      { class: "steps" },
      step(true, "Session created by Shop A's server (API-030)", `${PREDICATES[s.predicate] ?? s.predicate} · ${s.predicate}`),
      picked
        ? step(true, "Extension picked it up on this page (FR-032)")
        : step(age > 3 ? false : null, "Extension picked it up on this page (FR-032)", age > 3 ? "The NexusID extension is not active in this browser (see the red chip at the top)." : null),
      relay,
      done
        ? step(outcome === "VERIFIED", `Decision: ${outcome}`, "server-confirmed through API-031")
        : step(null, "Waiting for the End User", row?.relayedAt ? "Approve it at localhost:3000/dashboard/requests or on the phone (Fingerprint button at the top)." : null),
    ),
  );
}

$("#test-start").addEventListener("click", async () => {
  const btn = $("#test-start");
  btn.disabled = true;
  clearInterval(testPoll);
  $("#test-slot").replaceChildren();
  document.getElementById("nexusid-verify")?.parentElement?.remove(); // a probe still running
  try {
    const s = await post("/api/actions/session", { predicate: predSelect.value });
    // The FR-032 element. A fresh node so the content script sees it as new.
    const el = h(
      "div",
      {
        id: "nexusid-verify",
        dataset: {
          sessionId: s.sessionId,
          nonce: s.nonce,
          platform: "Shop A",
          condition: s.predicateLabel ?? PREDICATES[s.predicate] ?? s.predicate,
        },
      },
      h("p", { class: "muted small", style: "margin:0" }, "Waiting for the NexusID extension to pick this up…"),
    );
    $("#test-slot").append(el);
    test = { session: s, el, outcome: "PENDING", started: Date.now() };
    renderTest();
    testPoll = setInterval(async () => {
      try {
        const o = await api(`/api/session/${s.sessionId}`);
        test.outcome = o.outcome;
        renderTest();
        if (o.outcome !== "PENDING") {
          clearInterval(testPoll);
          toast(`Server-confirmed outcome: ${o.outcome}`);
        }
      } catch {
        renderTest();
      }
    }, 2000);
  } catch (err) {
    test = null;
    $("#test-result").replaceChildren(h("div", { class: "warnbox" }, `Could not create a session: ${err.message}`));
  } finally {
    btn.disabled = false;
  }
});

// ─── Phone / emulator ─────────────────────────────────────────────────────────

let phone = null;

async function phoneAction(action, extra = {}) {
  try {
    const r = await post("/api/mobile/action", { action, ...extra });
    if (r.message) toast(r.message);
    if (autoMirror()) setTimeout(() => refreshScreen(true), 600);
    return r;
  } catch (err) {
    toast(err.message);
    return null;
  }
}

async function startService(name) {
  if (name === "emulator") {
    const ok = await confirmDialog(
      "Start the Android emulator?",
      "Cold-boots NexusID_Lite (about a minute, heavy on this laptop). Don't run a Gradle build at the same time. bash dev-stop.sh stops it.",
    );
    if (!ok) return;
  }
  try {
    const r = await post("/api/mobile/start", { name });
    toast(r.message);
  } catch (err) {
    toast(err.message);
  }
  setTimeout(loadPhone, 1500);
}

const yes = (v, a = "Yes", b = "No") => pill(v ? a : b);

async function loadPhone() {
  try {
    phone = await api("/api/mobile");
  } catch {
    phone = null;
  }
  const d = phone?.device;
  // Top-bar fingerprint button: available on every tab while an emulator is connected.
  $("#finger-top").hidden = !d?.emulator;
  renderPhone();
}

function renderPhone() {
  const d = phone?.device;
  const st = $("#phone-status");
  if (!phone) return st.replaceChildren(h("div", { class: "empty" }, "Console offline."));
  const rows = [
    ["adb", phone.adb ? pill("Found") : h("span", { class: "faint" }, phone.error ?? "not found")],
    [
      "Device",
      d
        ? h("span", {}, pill("Connected"), " ", h("span", { class: "mono" }, `${d.model ?? ""} ${d.serial}`))
        : h("span", { class: "row", style: "margin:0" }, pill("None"), h("button", { class: "btn sm", onclick: () => startService("emulator") }, "Start emulator")),
    ],
    ["NexusID app", d ? yes(d.appInstalled, "Installed", "Not installed") : "—"],
    ["App running", d ? h("span", { class: "row", style: "margin:0" }, yes(d.appRunning, "Running", "Stopped"), d.appPid ? h("span", { class: "faint mono" }, `pid ${d.appPid}`) : null) : "—"],
    ["Booted", d ? yes(d.booted, "Ready", "Booting…") : "—"],
    [
      "Metro (JS bundler)",
      phone.metro
        ? pill("Up")
        : h("span", { class: "row", style: "margin:0" }, pill("Down"), h("button", { class: "btn sm", onclick: () => startService("metro") }, "Start Metro")),
    ],
  ];
  st.replaceChildren(h("dl", { class: "kv" }, rows.flatMap(([k, v]) => [h("dt", {}, k), h("dd", {}, v)])));
  if (d && !d.appInstalled)
    st.append(h("div", { class: "warnbox" }, "Install the app: bash apps/mobile/scripts/build-apk.sh install"));
  document.querySelectorAll("[data-phone]").forEach((b) => {
    b.disabled = !d || (b.dataset.needsEmu === "1" && !d.emulator) || (b.dataset.needsApp === "1" && !d.appInstalled);
  });
  const live = state?.qr?.find((x) => x.purpose === "PAIRING" && qrState(x).live);
  $("#phone-link").disabled = !d || !live;
  $("#phone-link").title = live ? live.qrPayload : "No live pairing code. Click New code in the extension popup first.";
}

document.querySelectorAll("[data-phone]").forEach((b) => b.addEventListener("click", () => phoneAction(b.dataset.phone)));
$("#finger-top").addEventListener("click", () => phoneAction("finger"));
$("#phone-link").addEventListener("click", () => {
  const live = state?.qr?.find((x) => x.purpose === "PAIRING" && qrState(x).live);
  if (live) phoneAction("type-link", { text: live.qrPayload });
});

// Screen mirror. Opt-in: every capture forces a GPU readback inside the emulator, which on
// this laptop's 2-core AVD is slow (seconds) and can push system_server into ANRs. The
// emulator has its own window anyway; this is for showing the phone on the projector.
const screenImg = $("#phone-screen");
let screenTimer = null;
let screenBusy = false;
const autoMirror = () => $("#mirror-auto").checked;

function refreshScreen(force = false) {
  clearTimeout(screenTimer);
  const has = Boolean(phone?.device);
  $("#phone-screen-empty").hidden = has && screenImg.src !== "";
  if (!has || screenBusy) return;
  if (!force && (!autoMirror() || activeTab !== "phone" || document.hidden)) return;
  screenBusy = true;
  $("#mirror-meta").textContent = "capturing…";
  screenImg.src = `/api/mobile/screen.png?t=${Date.now()}`;
}
const nextFrame = (ok) => {
  screenBusy = false;
  $("#mirror-meta").textContent = ok ? `snapshot ${clock(new Date())}` : "capture failed (emulator busy)";
  screenImg.hidden = !ok;
  $("#phone-screen-empty").hidden = ok;
  if (autoMirror()) screenTimer = setTimeout(refreshScreen, ok ? 3000 : 5000);
};
screenImg.addEventListener("load", () => nextFrame(true));
screenImg.addEventListener("error", () => nextFrame(false));
$("#mirror-snap").addEventListener("click", () => refreshScreen(true));
$("#mirror-auto").addEventListener("change", () => refreshScreen());
screenImg.addEventListener("click", (e) => {
  const r = screenImg.getBoundingClientRect();
  const x = Math.round(((e.clientX - r.left) / r.width) * screenImg.naturalWidth);
  const y = Math.round(((e.clientY - r.top) / r.height) * screenImg.naturalHeight);
  phoneAction("tap", { x, y });
});

// ─── C1 health ────────────────────────────────────────────────────────────────

async function loadHealth() {
  try {
    const list = await api("/api/health");
    const required = list.filter((s) => !s.optional);
    const up = required.filter((s) => s.ok).length;
    const sum = $("#stack-summary");
    sum.className = `pill ${up === required.length ? "success" : up === 0 ? "danger" : "warning"}`;
    sum.textContent = `${up}/${required.length} services up`;
    sum.title = list
      .map((s) => `${s.ok ? "✓" : "✗"} ${s.label} :${s.port}`)
      .join("\n");
    $("#health").replaceChildren(
      ...list.map((s) =>
        h(
          "div",
          { class: "svc" },
          h(
            "div",
            { class: "top" },
            h("span", { class: "name" }, s.label),
            pill(s.ok ? "Up" : s.optional ? "Optional" : "Down"),
          ),
          h(
            "div",
            { class: "sub" },
            `:${s.port}${s.ok ? ` · ${s.ms} ms` : ""}`,
          ),
          !s.ok && s.error ? h("div", { class: "err" }, s.error) : null,
          s.name !== "postgres"
            ? h(
                "div",
                { class: "sub" },
                h(
                  "span",
                  {
                    class: "link",
                    role: "button",
                    tabindex: 0,
                    onclick: () => openLog(s.name),
                  },
                  "View log →",
                ),
              )
            : null,
        ),
      ),
    );
  } catch {
    $("#stack-summary").textContent = "Console offline";
  }
}

// ─── C2 issuer keys ───────────────────────────────────────────────────────────

async function loadJwks() {
  const out = $("#jwks");
  try {
    const rows = await api("/api/jwks");
    out.replaceChildren(
      table(
        [
          {
            label: "Issuer",
            render: (r) =>
              h(
                "span",
                { class: "pred" },
                r.name,
                h("span", { class: "code-chip" }, r.issuerId),
              ),
          },
          {
            label: "Check",
            render: (r) =>
              pill(
                !r.registrySeeded
                  ? "Not seeded"
                  : !r.reachable
                    ? "Unreachable"
                    : r.match
                      ? "Match"
                      : "Mismatch",
              ),
          },
          {
            label: "Live JWKS key",
            render: (r) =>
              r.liveFingerprint
                ? h("span", { class: "mono" }, r.liveFingerprint)
                : h("span", { class: "faint" }, r.error ?? "—"),
          },
          {
            label: "Registry key",
            render: (r) =>
              r.registryFingerprint
                ? h("span", { class: "mono" }, r.registryFingerprint)
                : h(
                    "span",
                    { class: "faint" },
                    "placeholder: proofs from this issuer will fail",
                  ),
          },
          { label: "kid", render: (r) => copyable(r.kid, short(r.kid, 8)) },
          {
            label: "Alg",
            render: (r) =>
              r.alg ? `${r.alg}${r.bits ? ` · ${r.bits} bit` : ""}` : "—",
          },
          {
            label: "JWKS URL",
            render: (r) =>
              copyable(r.jwksUrl, r.jwksUrl.replace(/^https?:\/\//, "")),
          },
        ],
        rows,
        { empty: "Issuer registry is empty. Run npm run seed:demo." },
      ),
    );
  } catch (err) {
    out.replaceChildren(
      h("div", { class: "empty" }, `Could not check keys: ${err.message}`),
    );
  }
}
$("#jwks-refresh").addEventListener("click", loadJwks);

// ─── C3 logs ──────────────────────────────────────────────────────────────────

// Real failures only: words like "error", or an HTTP 5xx status after a request path
// (not timings such as "0.527 ms").
const ERR_RE =
  /error|err!|exception|unhandled|✗|fatal|failed|\b(?:GET|POST|PUT|PATCH|DELETE) \S+ 5\d\d\b/i;
// The console's own health polling (every 5 s) would drown the backend log.
const HEALTH_RE = /\bGET \/(?:health|status)\b/;
const WARN_RE = /warn|⚠/i;
const HI_RE = /\[SANDBOX\]|\[DEMO\]/;
let logNamesLoaded = false;

function openLog(name) {
  showTab("logs");
  $("#log-name").value = name;
  loadLogs(true);
}

async function loadLogs(force = false) {
  if (activeTab !== "logs" && !force) return;
  const sel = $("#log-name");
  try {
    if (!logNamesLoaded) {
      const { names } = await api("/api/logs");
      sel.replaceChildren(
        ...names.map((n) => h("option", { value: n }, `${n}.log`)),
      );
      sel.value = names.includes("backend") ? "backend" : (names[0] ?? "");
      logNamesLoaded = names.length > 0;
    }
    if (!sel.value) {
      $("#log").textContent =
        "No logs in .dev-logs/. Start the stack with bash dev-start.sh.";
      return;
    }
    const { lines } = await api(
      `/api/logs?name=${encodeURIComponent(sel.value)}&lines=800`,
    );
    const f = $("#log-filter").value.trim().toLowerCase();
    const errorsOnly = $("#log-errors").checked;
    const hideHealth = $("#log-health").checked;
    const shown = lines.filter(
      (l) =>
        (!f || l.toLowerCase().includes(f)) &&
        (!errorsOnly || ERR_RE.test(l)) &&
        (!hideHealth || !HEALTH_RE.test(l)),
    );
    const pre = $("#log");
    const atBottom = pre.scrollTop + pre.clientHeight >= pre.scrollHeight - 30;
    pre.replaceChildren(
      ...shown.map((l) => {
        const cls = HI_RE.test(l)
          ? "h"
          : ERR_RE.test(l)
            ? "e"
            : WARN_RE.test(l)
              ? "w"
              : null;
        return cls
          ? h("span", { class: cls }, l)
          : document.createTextNode(`${l}\n`);
      }),
    );
    $("#log-meta").textContent =
      `.dev-logs/${sel.value}.log · ${shown.length}/${lines.length} lines`;
    if ($("#log-follow").checked && (atBottom || force))
      pre.scrollTop = pre.scrollHeight;
  } catch (err) {
    $("#log").textContent = `Could not read log: ${err.message}`;
  }
}
["#log-name", "#log-errors", "#log-health"].forEach((s) =>
  $(s).addEventListener("change", () => loadLogs(true)),
);
$("#log-filter").addEventListener("input", () => loadLogs(true));

// ─── D2 SD-JWT decoder ────────────────────────────────────────────────────────

function b64urlToBytes(s) {
  const b64 = s
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(s.length / 4) * 4, "=");
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}
const b64urlJson = (s) =>
  JSON.parse(new TextDecoder().decode(b64urlToBytes(s)));
const bytesToB64url = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
const sha256b64url = async (text) =>
  bytesToB64url(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
  );

function decodeJwt(jwt) {
  const [h64, p64, sig] = jwt.split(".");
  return {
    header: b64urlJson(h64),
    payload: b64urlJson(p64),
    sigBytes: sig ? b64urlToBytes(sig).length : 0,
  };
}

/** All `_sd` digests and `{ "...": digest }` array entries anywhere in the payload. */
function collectDigests(obj, out = []) {
  if (Array.isArray(obj)) obj.forEach((v) => collectDigests(v, out));
  else if (obj && typeof obj === "object") {
    if (Array.isArray(obj._sd)) out.push(...obj._sd);
    if (typeof obj["..."] === "string") out.push(obj["..."]);
    Object.entries(obj).forEach(
      ([k, v]) => k !== "_sd" && collectDigests(v, out),
    );
  }
  return out;
}

function composeProof(p) {
  const kb = p.keyBinding ?? "";
  if (p.sdJwt.includes("~")) {
    const base = p.sdJwt.endsWith("~") ? p.sdJwt : `${p.sdJwt}~`;
    const extra = (p.disclosures ?? []).filter((d) => !base.includes(`~${d}~`));
    return `${base}${extra.map((d) => `${d}~`).join("")}${base.endsWith(`~${kb}`) ? "" : kb}`;
  }
  return `${p.sdJwt}~${(p.disclosures ?? []).map((d) => `${d}~`).join("")}${kb}`;
}

function renderProofPicks() {
  const box = $("#proof-picks");
  if (!state.proofs.length) {
    box.replaceChildren(
      h(
        "span",
        { class: "faint" },
        "Recent proofs appear here after a phone or web approval (backend.log).",
      ),
    );
    return;
  }
  const sig = state.proofs.map((p) => p.at).join();
  if (box.dataset.sig === sig) return;
  box.dataset.sig = sig;
  box.replaceChildren(
    h("span", { class: "muted small" }, "Recent proofs:"),
    ...state.proofs.map((p) =>
      h(
        "button",
        {
          class: "btn sm",
          title: `session ${p.requestId}`,
          onclick: () => {
            $("#sdjwt-input").value = composeProof(p);
            decodeSdJwt(p.requestId);
          },
        },
        `${clock(p.at)} · ${short(p.requestId, 4)}`,
      ),
    ),
  );
}

async function decodeSdJwt(knownRequestId) {
  const out = $("#sdjwt-out");
  const msg = $("#sdjwt-msg");
  msg.textContent = "";
  const raw = $("#sdjwt-input").value.trim().replace(/\s+/g, "");
  if (!raw) return out.replaceChildren();
  try {
    const parts = raw.split("~");
    const issuerJwt = parts[0];
    const last = parts[parts.length - 1];
    const kbJwt = last && last.split(".").length === 3 ? last : null;
    const discStrings = parts.slice(1, kbJwt ? -1 : undefined).filter(Boolean);

    const issuer = decodeJwt(issuerJwt);
    const allDigests = collectDigests(issuer.payload);
    const disclosures = await Promise.all(
      discStrings.map(async (d) => {
        const arr = b64urlJson(d);
        const digest = await sha256b64url(d);
        return {
          raw: d,
          salt: arr[0],
          name: arr.length === 3 ? arr[1] : "(array element)",
          value: arr.length === 3 ? arr[2] : arr[1],
          digest,
          matched: allDigests.includes(digest),
        };
      }),
    );
    const disclosedDigests = new Set(disclosures.map((d) => d.digest));

    let kb = null;
    let sdHashOk = null;
    if (kbJwt) {
      kb = decodeJwt(kbJwt);
      const presented = raw.slice(0, raw.length - kbJwt.length);
      sdHashOk = kb.payload.sd_hash
        ? (await sha256b64url(presented)) === kb.payload.sd_hash
        : null;
    }
    const session =
      state?.db?.sessions.find((s) => s.id === knownRequestId) ??
      (kb?.payload?.nonce
        ? state?.db?.sessions.find((s) => s.nonce === kb.payload.nonce)
        : null);

    const pre = (obj) => h("pre", {}, JSON.stringify(obj, null, 2));
    const hidden =
      allDigests.length - disclosures.filter((d) => d.matched).length;
    const iat = kb?.payload?.iat ? new Date(kb.payload.iat * 1000) : null;

    out.replaceChildren(
      h(
        "div",
        { class: "callout" },
        h("b", {}, "The verifier learns: "),
        disclosures.length
          ? disclosures.map((d, i) => [
              i ? ", " : "",
              h(
                "span",
                { class: "mono" },
                `${d.name} = ${JSON.stringify(d.value)}`,
              ),
            ])
          : "nothing (no disclosures)",
        ". ",
        h("b", {}, `${hidden} other claim${hidden === 1 ? "" : "s"}`),
        " stay hidden: the signed token only holds their salted SHA-256 digests.",
      ),
      h(
        "div",
        { class: "dec-grid" },
        h(
          "div",
          { class: "dec" },
          h(
            "h4",
            {},
            "Issuer-signed JWT · header",
            h("span", {}, `signature ${issuer.sigBytes * 8} bit`),
          ),
          pre(issuer.header),
        ),
        h(
          "div",
          { class: "dec" },
          h("h4", {}, "Issuer-signed JWT · payload"),
          pre(issuer.payload),
        ),
        h(
          "div",
          { class: "dec" },
          h("h4", {}, `Disclosures (${disclosures.length})`),
          disclosures.length
            ? disclosures.map((d) =>
                h(
                  "div",
                  { class: "kv-group" },
                  h(
                    "dl",
                    { class: "kv" },
                    h("dt", {}, "claim"),
                    h("dd", { class: "mono" }, d.name),
                    h("dt", {}, "value"),
                    h("dd", { class: "mono" }, JSON.stringify(d.value)),
                    h("dt", {}, "salt"),
                    h("dd", { class: "mono" }, d.salt),
                    h("dt", {}, "SHA-256"),
                    h("dd", { class: "mono" }, d.digest),
                    h("dt", {}, "in _sd"),
                    h("dd", {}, pill(d.matched ? "Match" : "Mismatch")),
                  ),
                ),
              )
            : h("div", { class: "faint" }, "none"),
        ),
        h(
          "div",
          { class: "dec" },
          h(
            "h4",
            {},
            `Digests in the signed payload (${allDigests.length})`,
            h("span", {}, `${disclosedDigests.size} disclosed`),
          ),
          allDigests.map((dg) =>
            h(
              "div",
              { class: `digest ${disclosedDigests.has(dg) ? "hit" : ""}` },
              h("span", { class: "d" }, dg),
              disclosedDigests.has(dg)
                ? pill("Disclosed")
                : h("span", { class: "faint" }, "hidden"),
            ),
          ),
        ),
        kb
          ? h(
              "div",
              { class: "dec" },
              h(
                "h4",
                {},
                "Key-binding JWT (device signature)",
                h("span", {}, `signature ${kb.sigBytes * 8} bit`),
              ),
              pre({ header: kb.header, payload: kb.payload }),
              h(
                "dl",
                { class: "kv", style: "margin-top:12px" },
                h("dt", {}, "sd_hash"),
                h(
                  "dd",
                  {},
                  sdHashOk == null
                    ? "—"
                    : pill(sdHashOk ? "Match" : "Mismatch"),
                ),
                h("dt", {}, "signed at"),
                h(
                  "dd",
                  {},
                  iat ? `${iat.toLocaleTimeString()} (${ago(iat)})` : "—",
                ),
                h("dt", {}, "nonce"),
                h(
                  "dd",
                  {},
                  copyable(kb.payload.nonce, short(kb.payload.nonce, 10)),
                ),
                h("dt", {}, "aud"),
                h("dd", { class: "mono" }, String(kb.payload.aud ?? "—")),
              ),
            )
          : h(
              "div",
              { class: "dec" },
              h("h4", {}, "Key-binding JWT"),
              h("div", { class: "faint" }, "not present"),
            ),
        h(
          "div",
          { class: "dec" },
          h("h4", {}, "Matching session"),
          session
            ? h(
                "dl",
                { class: "kv" },
                h("dt", {}, "session"),
                h("dd", {}, copyable(session.id, short(session.id))),
                h("dt", {}, "verifier"),
                h("dd", {}, session.verifier ?? "—"),
                h("dt", {}, "predicate"),
                h("dd", {}, predCell(session.predicate)),
                h("dt", {}, "outcome"),
                h("dd", {}, pill(sessionLabel(session))),
                h("dt", {}, "stored"),
                h(
                  "dd",
                  { class: "small muted" },
                  "outcome, condition, issuer, proof hash. No claim values (BR-015).",
                ),
              )
            : h(
                "div",
                { class: "faint" },
                "No session in the last 30 matches this nonce.",
              ),
        ),
      ),
    );
  } catch (err) {
    out.replaceChildren();
    msg.textContent = `Not a valid SD-JWT: ${err.message}`;
  }
}
$("#sdjwt-decode").addEventListener("click", () => decodeSdJwt());

// ─── D1 demo reset ────────────────────────────────────────────────────────────

function confirmDialog(title, body) {
  const dlg = $("#confirm");
  $("#confirm-title").textContent = title;
  $("#confirm-body").textContent = body;
  dlg.returnValue = "";
  dlg.showModal();
  return new Promise((resolve) =>
    dlg.addEventListener("close", () => resolve(dlg.returnValue === "ok"), {
      once: true,
    }),
  );
}

async function runReset(dryRun) {
  const out = $("#reset-out");
  const buttons = [$("#reset-dry"), $("#reset-run")];
  buttons.forEach((b) => (b.disabled = true));
  out.hidden = false;
  out.textContent = dryRun ? "Running dry run…" : "Resetting demo data…";
  try {
    const r = await post("/api/actions/reset", { dryRun });
    out.textContent = `${r.output.trim()}\n\n${r.code === 0 ? "✓ done" : `✗ exited with code ${r.code}`}`;
    toast(
      r.code === 0
        ? dryRun
          ? "Dry run finished"
          : "Demo data reset"
        : "Reset failed, see output",
    );
    loadState();
  } catch (err) {
    out.textContent = `✗ ${err.message}`;
  } finally {
    buttons.forEach((b) => (b.disabled = false));
  }
}
$("#reset-dry").addEventListener("click", () => runReset(true));
$("#reset-run").addEventListener("click", async () => {
  const ok = await confirmDialog(
    "Reset demo data?",
    "Deletes Shop A's and the demo user's verification sessions and QR sign-ins, then backfills sample history. Users, credentials, device keys and pairings stay.",
  );
  if (ok) runReset(false);
});

// ─── Boot ─────────────────────────────────────────────────────────────────────

const TABS = ["demo", "activity", "accounts", "phone", "stack", "logs", "tools"];
const tabFromHash = () => {
  const t = location.hash.slice(1);
  if (TABS.includes(t) && t !== activeTab) showTab(t);
};
window.addEventListener("hashchange", tabFromHash);
if (TABS.includes(location.hash.slice(1))) showTab(location.hash.slice(1));

loadState();
loadHealth();
loadPhone();
probeExtension();
setInterval(() => !document.hidden && loadPhone(), 5000);
setInterval(() => !document.hidden && loadState(), 2000);
setInterval(() => !document.hidden && loadHealth(), 5000);
setInterval(() => !document.hidden && loadLogs(), 2000);
