/**
 * NexusID — Content Script
 * Detects <div id="nexusid-verify"> elements and orchestrates the verification flow.
 *
 * SRS FR-032: the Service Provider's server opens a session (API-030) and
 * embeds only its session ID and single-use nonce in the page:
 *   <div id="nexusid-verify" data-session-id="..." data-nonce="..."></div>
 * This script hands those to the background worker, which relays them with
 * the browser's pairing token (API-032). The SP's API key never reaches the
 * browser, and the platform name and requested fields shown to the user come
 * from the backend, not from the page.
 * Manifest V3 — vanilla JS, no imports, inline styles only.
 *
 * Module 7 — Browser Extension Interface (Scope v3.0)
 * Module owner (Scope v3.0 work division): Khuzaifa Baseer (232061)
 *   FE-2  Detect the NexusID request on the page   → scanDOM / MutationObserver
 *                                                     → processElement()
 *   FE-3  Show "check your phone" inside the page   → buildPendingUI()
 *   FE-4  Receive the result from the worker and    → onMessage listener
 *         pass it on to the website                   → notifyPage() event
 *   FE-5  Show the result to the user in the page   → buildSuccessUI / Rejected /
 *                                                       Expired / Error UI
 * Runs in every tab (manifest "matches": <all_urls>) but does nothing on
 * pages without a #nexusid-verify element (FR-032 AC4).
 */

// ─── Constants ────────────────────────────────────────────────────────────────

var NEXUSID_TARGET_ID = 'nexusid-verify';
var PROCESSED_FLAG    = 'nexusidProcessed';

// Map of requestId → element, so background messages can find the right div.
var activeRequests = {};

// ─── Keyframe injection (once per page) ───────────────────────────────────────
// Content scripts can't ship a stylesheet for inline elements easily, so the
// spinner / fade / checkmark animations are added as one <style> tag. The id
// check stops it being added twice.

(function injectKeyframes() {
  if (document.getElementById('nexusid-keyframes')) return;
  var style = document.createElement('style');
  style.id = 'nexusid-keyframes';
  style.textContent = [
    '@keyframes nexusid-spin {',
    '  0%   { transform: rotate(0deg); }',
    '  100% { transform: rotate(360deg); }',
    '}',
    '@keyframes nexusid-pulse {',
    '  0%, 100% { opacity: 1; }',
    '  50%       { opacity: 0.5; }',
    '}',
    '@keyframes nexusid-fadein {',
    '  from { opacity: 0; transform: translateY(4px); }',
    '  to   { opacity: 1; transform: translateY(0); }',
    '}',
    '@keyframes nexusid-draw {',
    '  from { stroke-dashoffset: 60; }',
    '  to   { stroke-dashoffset: 0; }',
    '}',
  ].join('\n');
  (document.head || document.documentElement).appendChild(style);
})();

// ─── Style helpers ────────────────────────────────────────────────────────────

function applyStyles(el, styles) {
  Object.assign(el.style, styles);
}

var BASE_WRAPPER = {
  fontFamily:    "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  borderRadius:  '12px',
  padding:       '20px 24px',
  boxSizing:     'border-box',
  animation:     'nexusid-fadein 0.25s ease-out',
  overflow:      'hidden',
  position:      'relative',
};

// ─── UI Builders ──────────────────────────────────────────────────────────────
// Each builder returns a ready-to-insert card that replaces the content of the
// site's #nexusid-verify div. Styles are inline so the website's own CSS
// can't break them. Text is set with textContent (or escaped), never raw HTML.

/**
 * Shared header row: NexusID wordmark + status badge.
 */
function buildHeader(badgeText, badgeColor, badgeBg) {
  var header = document.createElement('div');
  applyStyles(header, {
    display:        'flex',
    alignItems:     'center',
    justifyContent: 'space-between',
    marginBottom:   '14px',
  });

  // Wordmark
  var wordmark = document.createElement('span');
  applyStyles(wordmark, {
    fontWeight:    '700',
    fontSize:      '15px',
    letterSpacing: '-0.01em',
    color:         '#3B6FE8',
  });
  wordmark.textContent = 'NexusID';

  // Badge
  var badge = document.createElement('span');
  applyStyles(badge, {
    fontSize:      '10px',
    fontWeight:    '600',
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    color:         badgeColor,
    background:    badgeBg,
    border:        '1px solid ' + badgeColor + '40',
    borderRadius:  '4px',
    padding:       '3px 8px',
  });
  badge.textContent = badgeText;

  header.appendChild(wordmark);
  header.appendChild(badge);
  return header;
}

/**
 * Divider line.
 */
function buildDivider(color) {
  var div = document.createElement('div');
  applyStyles(div, {
    height:       '1px',
    background:   color || '#E5E7EB',
    margin:       '14px 0',
    opacity:      '0.6',
  });
  return div;
}

// ── 1. PENDING UI ─────────────────────────────────────────────────────────────
// MOD-7 FE-3: in-page notice that the request went to the user's phone.
// Called twice: first empty (instantly), then again with the platform name
// and requested condition once the backend has confirmed the session.

function buildPendingUI(verifierName, requestedFields) {
  var wrapper = document.createElement('div');
  applyStyles(wrapper, Object.assign({}, BASE_WRAPPER, {
    background:   '#FFFBEB',
    border:       '1px solid #F59E0B',
    boxShadow:    '0 2px 12px rgba(245,158,11,0.12)',
  }));

  wrapper.appendChild(buildHeader('Pending', '#B45309', '#FEF3C7'));
  wrapper.appendChild(buildDivider('#F59E0B'));

  // Spinner row
  var spinnerRow = document.createElement('div');
  applyStyles(spinnerRow, {
    display:     'flex',
    alignItems:  'center',
    gap:         '14px',
    marginBottom:'12px',
  });

  var spinner = document.createElement('div');
  applyStyles(spinner, {
    width:        '28px',
    height:       '28px',
    minWidth:     '28px',
    border:       '2.5px solid #FDE68A',
    borderTop:    '2.5px solid #F59E0B',
    borderRadius: '50%',
    animation:    'nexusid-spin 0.8s linear infinite',
  });

  var textCol = document.createElement('div');

  var heading = document.createElement('p');
  applyStyles(heading, {
    margin:     '0 0 3px',
    fontWeight: '700',
    fontSize:   '14px',
    color:      '#78350F',
  });
  heading.textContent = 'Verification Requested';

  var sub = document.createElement('p');
  applyStyles(sub, {
    margin:     '0',
    fontSize:   '12px',
    color:      '#92400E',
    lineHeight: '1.4',
  });
  sub.textContent = 'Check your phone to approve this request';

  textCol.appendChild(heading);
  textCol.appendChild(sub);
  spinnerRow.appendChild(spinner);
  spinnerRow.appendChild(textCol);
  wrapper.appendChild(spinnerRow);

  // Verifier + fields summary
  if (verifierName || (requestedFields && requestedFields.length)) {
    var meta = document.createElement('div');
    applyStyles(meta, {
      background:   '#FEF3C7',
      borderRadius: '8px',
      padding:      '10px 12px',
      fontSize:     '12px',
      color:        '#78350F',
      lineHeight:   '1.6',
    });

    if (verifierName) {
      var vRow = document.createElement('div');
      applyStyles(vRow, { marginBottom: requestedFields && requestedFields.length ? '4px' : '0' });
      vRow.innerHTML = '<strong>Verifier:</strong> ' + escapeHtml(verifierName);
      meta.appendChild(vRow);
    }

    if (requestedFields && requestedFields.length) {
      var fRow = document.createElement('div');
      fRow.innerHTML = '<strong>Requesting:</strong> ' +
        requestedFields.map(function(f) { return escapeHtml(formatFieldName(f)); }).join(', ');
      meta.appendChild(fRow);
    }

    wrapper.appendChild(meta);
  }

  return wrapper;
}

// ── 2. SUCCESS UI ─────────────────────────────────────────────────────────────
// MOD-7 FE-5: shown when the outcome is VERIFIED. The fields grid only appears
// if verifiedFields has entries; the worker always sends {} because no claim
// values reach the browser, so normally just the green check is shown.

function buildSuccessUI(verifiedFields) {
  var wrapper = document.createElement('div');
  applyStyles(wrapper, Object.assign({}, BASE_WRAPPER, {
    background: '#F0FDF4',
    border:     '1px solid #22C55E',
    boxShadow:  '0 2px 12px rgba(34,197,94,0.12)',
  }));

  wrapper.appendChild(buildHeader('Verified', '#15803D', '#DCFCE7'));
  wrapper.appendChild(buildDivider('#22C55E'));

  // Animated checkmark + heading
  var checkRow = document.createElement('div');
  applyStyles(checkRow, {
    display:     'flex',
    alignItems:  'center',
    gap:         '12px',
    marginBottom:'14px',
  });

  var svgNS = 'http://www.w3.org/2000/svg';
  var svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('width',   '32');
  svg.setAttribute('height',  '32');
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('fill',    'none');

  var circle = document.createElementNS(svgNS, 'circle');
  circle.setAttribute('cx', '16');
  circle.setAttribute('cy', '16');
  circle.setAttribute('r',  '15');
  circle.setAttribute('fill', '#DCFCE7');
  circle.setAttribute('stroke', '#22C55E');
  circle.setAttribute('stroke-width', '1.5');

  var check = document.createElementNS(svgNS, 'polyline');
  check.setAttribute('points', '9,17 14,22 23,11');
  check.setAttribute('stroke', '#16A34A');
  check.setAttribute('stroke-width', '2.5');
  check.setAttribute('stroke-linecap', 'round');
  check.setAttribute('stroke-linejoin', 'round');
  check.setAttribute('stroke-dasharray', '60');
  check.setAttribute('stroke-dashoffset', '60');
  applyStyles(check, { animation: 'nexusid-draw 0.4s 0.1s ease-out forwards' });

  svg.appendChild(circle);
  svg.appendChild(check);

  var textCol = document.createElement('div');

  var heading = document.createElement('p');
  applyStyles(heading, { margin: '0 0 2px', fontWeight: '700', fontSize: '15px', color: '#14532D' });
  heading.textContent = 'Identity Verified';

  var sub = document.createElement('p');
  applyStyles(sub, { margin: '0', fontSize: '12px', color: '#166534' });
  sub.textContent = 'The following information was confirmed';

  textCol.appendChild(heading);
  textCol.appendChild(sub);
  checkRow.appendChild(svg);
  checkRow.appendChild(textCol);
  wrapper.appendChild(checkRow);

  // Verified fields grid
  if (verifiedFields && Object.keys(verifiedFields).length > 0) {
    var grid = document.createElement('div');
    applyStyles(grid, {
      background:   '#DCFCE7',
      borderRadius: '8px',
      padding:      '10px 12px',
      display:      'grid',
      gap:          '6px',
    });

    Object.keys(verifiedFields).forEach(function(key) {
      var row = document.createElement('div');
      applyStyles(row, { display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '12px' });

      var label = document.createElement('span');
      applyStyles(label, { color: '#166534', fontWeight: '600', textTransform: 'capitalize' });
      label.textContent = formatFieldName(key);

      var value = document.createElement('span');
      applyStyles(value, { color: '#14532D', textAlign: 'right', wordBreak: 'break-word' });
      value.textContent = String(verifiedFields[key]);

      row.appendChild(label);
      row.appendChild(value);
      grid.appendChild(row);
    });

    wrapper.appendChild(grid);
  }

  // Powered by footer
  var footer = buildFooter();
  wrapper.appendChild(footer);

  return wrapper;
}

// ── 3. REJECTED UI ────────────────────────────────────────────────────────────
// MOD-7 FE-5: the user pressed Decline on their phone.

function buildRejectedUI() {
  var wrapper = document.createElement('div');
  applyStyles(wrapper, Object.assign({}, BASE_WRAPPER, {
    background: '#FFF1F2',
    border:     '1px solid #EF4444',
    boxShadow:  '0 2px 12px rgba(239,68,68,0.10)',
  }));

  wrapper.appendChild(buildHeader('Rejected', '#B91C1C', '#FEE2E2'));
  wrapper.appendChild(buildDivider('#EF4444'));

  var row = document.createElement('div');
  applyStyles(row, { display: 'flex', alignItems: 'center', gap: '12px' });

  // X icon
  var iconBox = document.createElement('div');
  applyStyles(iconBox, {
    width:         '32px',
    height:        '32px',
    minWidth:      '32px',
    borderRadius:  '50%',
    background:    '#FEE2E2',
    border:        '1.5px solid #EF4444',
    display:       'flex',
    alignItems:    'center',
    justifyContent:'center',
    fontSize:      '16px',
  });
  iconBox.textContent = '✕';

  var textCol = document.createElement('div');

  var heading = document.createElement('p');
  applyStyles(heading, { margin: '0 0 2px', fontWeight: '700', fontSize: '14px', color: '#7F1D1D' });
  heading.textContent = 'Verification Rejected';

  var sub = document.createElement('p');
  applyStyles(sub, { margin: '0', fontSize: '12px', color: '#991B1B', lineHeight: '1.4' });
  sub.textContent = 'The user declined to share their information.';

  textCol.appendChild(heading);
  textCol.appendChild(sub);
  row.appendChild(iconBox);
  row.appendChild(textCol);
  wrapper.appendChild(row);

  return wrapper;
}

// ── 4. EXPIRED UI ─────────────────────────────────────────────────────────────
// MOD-7 FE-5: no answer within the response window (120 s). The retry button
// reloads the page, because a session and its nonce can only be used once.

function buildExpiredUI(onRetry) {
  var wrapper = document.createElement('div');
  applyStyles(wrapper, Object.assign({}, BASE_WRAPPER, {
    background: '#F9FAFB',
    border:     '1px solid #9CA3AF',
    boxShadow:  '0 2px 8px rgba(0,0,0,0.06)',
  }));

  wrapper.appendChild(buildHeader('Expired', '#4B5563', '#F3F4F6'));
  wrapper.appendChild(buildDivider('#D1D5DB'));

  var row = document.createElement('div');
  applyStyles(row, {
    display:      'flex',
    alignItems:   'center',
    gap:          '12px',
    marginBottom: '14px',
  });

  var iconBox = document.createElement('div');
  applyStyles(iconBox, {
    width:         '32px',
    height:        '32px',
    minWidth:      '32px',
    borderRadius:  '50%',
    background:    '#E5E7EB',
    display:       'flex',
    alignItems:    'center',
    justifyContent:'center',
    fontSize:      '16px',
  });
  iconBox.textContent = '⏱';

  var textCol = document.createElement('div');

  var heading = document.createElement('p');
  applyStyles(heading, { margin: '0 0 2px', fontWeight: '700', fontSize: '14px', color: '#111827' });
  heading.textContent = 'Request Expired';

  var sub = document.createElement('p');
  applyStyles(sub, { margin: '0', fontSize: '12px', color: '#6B7280', lineHeight: '1.4' });
  sub.textContent = 'The verification window has closed. Please try again.';

  textCol.appendChild(heading);
  textCol.appendChild(sub);
  row.appendChild(iconBox);
  row.appendChild(textCol);
  wrapper.appendChild(row);

  // Retry button
  if (typeof onRetry === 'function') {
    var btn = document.createElement('button');
    applyStyles(btn, {
      display:       'inline-flex',
      alignItems:    'center',
      gap:           '6px',
      padding:       '8px 16px',
      background:    'transparent',
      border:        '1px solid #D1D5DB',
      borderRadius:  '8px',
      fontSize:      '13px',
      fontWeight:    '600',
      color:         '#374151',
      cursor:        'pointer',
      fontFamily:    'inherit',
      transition:    'background 0.15s',
    });
    btn.textContent = '↺  Request again';
    btn.addEventListener('mouseover', function() { btn.style.background = '#F3F4F6'; });
    btn.addEventListener('mouseout',  function() { btn.style.background = 'transparent'; });
    btn.addEventListener('click',     onRetry);
    wrapper.appendChild(btn);
  }

  return wrapper;
}

// ── 5. ERROR UI ───────────────────────────────────────────────────────────────
// MOD-7 FE-5: proof failed, browser not paired, session invalid, or the
// backend could not be reached. The message comes from the worker.

function buildErrorUI(errorMessage) {
  var wrapper = document.createElement('div');
  applyStyles(wrapper, Object.assign({}, BASE_WRAPPER, {
    background: '#FFF1F2',
    border:     '1px solid #EF4444',
    boxShadow:  '0 2px 12px rgba(239,68,68,0.10)',
  }));

  wrapper.appendChild(buildHeader('Error', '#B91C1C', '#FEE2E2'));
  wrapper.appendChild(buildDivider('#EF4444'));

  var row = document.createElement('div');
  applyStyles(row, { display: 'flex', alignItems: 'flex-start', gap: '12px' });

  var iconBox = document.createElement('div');
  applyStyles(iconBox, {
    width:         '32px',
    height:        '32px',
    minWidth:      '32px',
    borderRadius:  '50%',
    background:    '#FEE2E2',
    border:        '1.5px solid #EF4444',
    display:       'flex',
    alignItems:    'center',
    justifyContent:'center',
    fontSize:      '14px',
    marginTop:     '1px',
  });
  iconBox.textContent = '⚠';

  var textCol = document.createElement('div');

  var heading = document.createElement('p');
  applyStyles(heading, { margin: '0 0 4px', fontWeight: '700', fontSize: '14px', color: '#7F1D1D' });
  heading.textContent = 'Verification Failed';

  var msg = document.createElement('p');
  applyStyles(msg, {
    margin:     '0',
    fontSize:   '12px',
    color:      '#991B1B',
    lineHeight: '1.5',
    wordBreak:  'break-word',
  });
  msg.textContent = errorMessage || 'An unexpected error occurred. Please refresh the page and try again.';

  textCol.appendChild(heading);
  textCol.appendChild(msg);
  row.appendChild(iconBox);
  row.appendChild(textCol);
  wrapper.appendChild(row);

  return wrapper;
}

// ── 6. VALIDATION ERROR UI ────────────────────────────────────────────────────
// For the website's developer: the snippet is missing data-session-id or
// data-nonce, so nothing is sent to the backend at all.

function buildValidationErrorUI(missingFields) {
  var wrapper = document.createElement('div');
  applyStyles(wrapper, Object.assign({}, BASE_WRAPPER, {
    background: '#FFF7ED',
    border:     '1px solid #F59E0B',
    boxShadow:  '0 2px 8px rgba(245,158,11,0.10)',
  }));

  wrapper.appendChild(buildHeader('Config Error', '#B45309', '#FEF3C7'));
  wrapper.appendChild(buildDivider('#F59E0B'));

  var msg = document.createElement('p');
  applyStyles(msg, { margin: '0 0 8px', fontSize: '13px', color: '#78350F', fontWeight: '600' });
  msg.textContent = 'NexusID widget is misconfigured.';

  var detail = document.createElement('p');
  applyStyles(detail, { margin: '0', fontSize: '12px', color: '#92400E', lineHeight: '1.5' });
  detail.textContent = 'Missing required attributes: ' + missingFields.join(', ');

  wrapper.appendChild(msg);
  wrapper.appendChild(detail);

  return wrapper;
}

// ── Shared footer ─────────────────────────────────────────────────────────────

function buildFooter() {
  var footer = document.createElement('div');
  applyStyles(footer, {
    marginTop:   '12px',
    paddingTop:  '10px',
    borderTop:   '1px solid #D1FAE5',
    display:     'flex',
    alignItems:  'center',
    gap:         '4px',
    fontSize:    '10px',
    color:       '#6B7280',
    fontFamily:  "'JetBrains Mono', 'Courier New', monospace",
    letterSpacing:'0.04em',
  });

  var lock = document.createElement('span');
  lock.textContent = '🔒';
  applyStyles(lock, { fontSize: '10px' });

  var text = document.createElement('span');
  text.textContent = 'Verified with NexusID · SD-JWT · RFC 9901';

  footer.appendChild(lock);
  footer.appendChild(text);
  return footer;
}

// ─── Utility functions ────────────────────────────────────────────────────────

// Escapes text for the few places that use innerHTML (the <strong> labels),
// so a platform name like "<script>" is shown as text, not run.
function escapeHtml(str) {
  var div = document.createElement('div');
  div.appendChild(document.createTextNode(String(str)));
  return div.innerHTML;
}

// "AGE_OVER_18" → "AGE OVER 18", "first_name" → "First Name".
function formatFieldName(field) {
  return field.replace(/_/g, ' ').replace(/\b\w/g, function(c) { return c.toUpperCase(); });
}

/**
 * Replace the content of a container element with a new child,
 * preserving the container's original dimensions if possible.
 */
function replaceContent(container, newChild) {
  while (container.firstChild) { container.removeChild(container.firstChild); }
  container.appendChild(newChild);
}

// ─── Core: process a single nexusid-verify element ───────────────────────────
// MOD-7 FE-2: called for every #nexusid-verify div found on the page.
//   1. mark it as processed (so the observer never handles it twice)
//   2. check it has data-session-id and data-nonce
//   3. show the pending card right away (FE-3)
//   4. send the session to the background worker, which relays it
//   5. remember localId → element, so the result can find its way back (FE-4)

function processElement(el) {
  // Guard: already processed
  if (el.dataset[PROCESSED_FLAG]) return;
  el.dataset[PROCESSED_FLAG] = 'true';

  // ── Validate attributes (FR-032) ─────────────────────────────────────
  var sessionId = (el.dataset.sessionId || '').trim();
  var nonce     = (el.dataset.nonce     || '').trim();

  var missing = [];
  if (!sessionId) missing.push('data-session-id');
  if (!nonce)     missing.push('data-nonce');

  if (missing.length > 0) {
    replaceContent(el, buildValidationErrorUI(missing));
    return;
  }

  // ── Inject pending UI immediately; details arrive from the backend ───────
  replaceContent(el, buildPendingUI('', []));

  // ── Send to background ───────────────────────────────────────────────────
  var message = {
    type:       'VERIFICATION_REQUEST_DETECTED',
    session_id: sessionId,
    nonce:      nonce,
    page_url:   window.location.href,
  };

  try {
    chrome.runtime.sendMessage(message, function(response) {
      // Suppress "message channel closed" errors that occur when the
      // background service worker wakes up mid-send.
      if (chrome.runtime.lastError) {
        console.warn('[NexusID] sendMessage error:', chrome.runtime.lastError.message);
        return;
      }

      if (!response) return;

      if (!response.success) {
        replaceContent(el, buildErrorUI(response.error));
        notifyPage(el, { status: 'error', requestId: sessionId, error: response.error });
        return;
      }

      // Show who is asking and for what — as recorded by the backend.
      replaceContent(el, buildPendingUI(response.verifier_name, response.requested_fields));

      // Store the request_id → element mapping for incoming messages
      if (response.request_id) {
        activeRequests[response.request_id] = el;
      }
    });
  } catch (err) {
    console.error('[NexusID] Failed to send message:', err);
    replaceContent(el, buildErrorUI('Could not reach the NexusID extension background. Please reload the page.'));
  }

  // ── Expose a retry function on the element ───────────────────────────────
  // A session is single-use (BR-005), so retrying means asking the site's
  // server for a new one — i.e. reloading the page.
  el._nexusidRetry = function() {
    window.location.reload();
  };
}

// ─── Notify the requesting website (SRS FR-017, FR-028) ──────────────────────

/**
 * Fires a `nexusid:result` DOM event on the site's #nexusid-verify element so
 * the requesting platform's own page code learns the outcome — including a
 * decline or timeout (FR-017). Bubbles, so a document-level listener works:
 *
 *   document.addEventListener('nexusid:result', e => {
 *     // e.detail = { status: 'completed'|'rejected'|'expired'|'error',
 *     //              requestId?: string,  // = the session ID
 *     //              verifiedFields?: {...}, error?: string }
 *   });
 *
 * The site's backend must still confirm via API-031
 * GET /api/v1/verification/sessions/:id/outcome with its API key — page
 * events are not a trust anchor.
 */
function notifyPage(el, detail) {
  try {
    el.dispatchEvent(new CustomEvent('nexusid:result', { bubbles: true, detail: detail }));
  } catch (err) {
    console.warn('[NexusID] Could not dispatch nexusid:result event:', err);
  }
}

// ─── Background → Content message listener ────────────────────────────────────
// MOD-7 FE-4 + FE-5: the worker's finish() sends one of four messages here
// when the outcome is known. For each one we swap the widget to the matching
// result card (FE-5) and fire the nexusid:result event for the site (FE-4).
// On VERIFIED, if the site gave a callback URL, the page goes there after 2 s.

chrome.runtime.onMessage.addListener(function(message, sender, sendResponse) {
  if (!message || !message.type) return;

  var requestId = message.request_id;
  var el = requestId ? activeRequests[requestId] : null;

  // If we can't find by requestId, fall back to the first active request element
  // (handles cases where background omits the request_id on broadcast).
  if (!el) {
    var ids = Object.keys(activeRequests);
    if (ids.length === 1) { el = activeRequests[ids[0]]; }
  }

  if (!el) return;

  switch (message.type) {

    case 'VERIFICATION_COMPLETE':
      replaceContent(el, buildSuccessUI(message.verified_fields || {}));
      notifyPage(el, { status: 'completed', requestId: message.backend_request_id || null, verifiedFields: message.verified_fields || {} });
      // Clean up
      if (requestId) { delete activeRequests[requestId]; }
      // Redirect if callback URL provided
      if (message.callback_url) {
        setTimeout(function() { window.location.href = message.callback_url; }, 2000);
      }
      break;

    case 'VERIFICATION_REJECTED':
      replaceContent(el, buildRejectedUI());
      notifyPage(el, { status: 'rejected', requestId: message.backend_request_id || null });
      if (requestId) { delete activeRequests[requestId]; }
      break;

    case 'VERIFICATION_EXPIRED':
      replaceContent(el, buildExpiredUI(el._nexusidRetry ? el._nexusidRetry.bind(el) : null));
      notifyPage(el, { status: 'expired', requestId: message.backend_request_id || null });
      if (requestId) { delete activeRequests[requestId]; }
      break;

    case 'VERIFICATION_ERROR':
      replaceContent(el, buildErrorUI(message.error));
      notifyPage(el, { status: 'error', error: message.error });
      if (requestId) { delete activeRequests[requestId]; }
      break;

    default:
      break;
  }

  // Acknowledge
  if (typeof sendResponse === 'function') { sendResponse({ received: true }); }
});

// ─── Detection: scan existing DOM ─────────────────────────────────────────────
// MOD-7 FE-2: finds the widget in HTML that is already on the page.

function scanDOM(root) {
  var els = (root || document).querySelectorAll('#' + NEXUSID_TARGET_ID);
  Array.prototype.forEach.call(els, processElement);
}

// ─── Detection: MutationObserver for dynamic content ─────────────────────────
// MOD-7 FE-2: single-page apps (React, Next.js) often add the widget after
// load, e.g. when the user reaches the checkout step. The observer catches
// those without the user doing anything (FR-032 AC1).

var observer = new MutationObserver(function(mutations) {
  for (var i = 0; i < mutations.length; i++) {
    var added = mutations[i].addedNodes;
    for (var j = 0; j < added.length; j++) {
      var node = added[j];
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      // Is the node itself the target?
      if (node.id === NEXUSID_TARGET_ID) {
        processElement(node);
      } else {
        // Or does it contain the target?
        scanDOM(node);
      }
    }
  }
});

// ─── Bootstrap ────────────────────────────────────────────────────────────────

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', function() {
    scanDOM();
    observer.observe(document.body, { childList: true, subtree: true });
  });
} else {
  // DOM already ready (script injected after load, or document_idle)
  scanDOM();
  observer.observe(document.body, { childList: true, subtree: true });
}
