/**
 * Shared Meridian chrome: header with the scenario navigation, and the footer.
 * Every page calls mountSite(activeId) before anything else.
 */

import "./style.css";
import "./meridian.css";

export interface SiteEntry {
  id: string;
  href: string;
  name: string;
  tagline: string;
  /** Catalog conditions the page asks NexusID to confirm. */
  proves: string;
  issuer: string;
}

export const SITES: SiteEntry[] = [
  {
    id: "marketplace",
    href: "/marketplace.html",
    name: "Marketplace",
    tagline: "Age-restricted checkout",
    proves: "Age over 18 · Age over 21",
    issuer: "NADRA",
  },
  {
    id: "academy",
    href: "/academy.html",
    name: "Academy",
    tagline: "Graduate programme admissions",
    proves: "Bachelor's degree or higher",
    issuer: "HEC",
  },
  {
    id: "scholars",
    href: "/scholars.html",
    name: "Scholars",
    tagline: "Merit scholarship tiers",
    proves: "CGPA at least 2.0 · 3.0 · 3.5",
    issuer: "Air University",
  },
  {
    id: "campus",
    href: "/campus.html",
    name: "Campus",
    tagline: "Student benefits",
    proves: "Currently enrolled",
    issuer: "Air University",
  },
  {
    id: "credit",
    href: "/credit.html",
    name: "Credit",
    tagline: "Employer-backed pre-approval",
    proves: "Currently employed",
    issuer: "LinkedIn",
  },
  {
    id: "citizen",
    href: "/citizen.html",
    name: "Citizen",
    tagline: "Resident-only services",
    proves: "Pakistani national",
    issuer: "NADRA",
  },
];

const MARK = `<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
  <circle cx="16" cy="16" r="14" fill="none" stroke="currentColor" stroke-width="1.6" />
  <path d="M16 2v28" stroke="currentColor" stroke-width="1.6" />
  <path d="M6 9c6 3 14 3 20 0M6 23c6-3 14-3 20 0" fill="none" stroke="currentColor" stroke-width="1.2" />
</svg>`;

export function mountSite(active: string): void {
  const header = document.createElement("header");
  header.className = "site-header";
  const row = document.createElement("div");
  row.className = "container header-row";

  const logo = document.createElement("a");
  logo.className = "logo";
  logo.href = "/";
  logo.setAttribute("aria-label", "Meridian home");
  logo.innerHTML = `<span class="logo-mark">${MARK}</span><span class="logo-text">Meridian</span>`;

  const nav = document.createElement("nav");
  nav.className = "nav";
  nav.setAttribute("aria-label", "Meridian services");
  for (const s of SITES) {
    const a = document.createElement("a");
    a.href = s.href;
    a.textContent = s.name;
    if (s.id === active) a.setAttribute("aria-current", "page");
    nav.append(a);
  }

  const badge = document.createElement("span");
  badge.className = "nx-badge";
  badge.textContent = "Secured by NexusID";

  row.append(logo, nav, badge);
  header.append(row);
  document.body.prepend(header);

  const footer = document.createElement("footer");
  footer.className = "site-footer";
  footer.innerHTML = `<div class="container">
    <span>© 2026 Meridian Group (demo) · A fictional network of services for demonstrating NexusID</span>
    <span>No payments, applications or loans are real.</span>
  </div>`;
  document.body.append(footer);
}
