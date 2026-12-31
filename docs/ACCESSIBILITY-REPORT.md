# Accessibility review · 31 December 2026

The prior axe log recorded visible text missing from accessible names in eight workspace states. The branch includes the visible sidebar action, command shortcut, sync text and Flip label in the accessible names. Review SG-02 in the [bug register](BUG-REGISTER.md).

The final Chromium run of `tests/axe-journeys.mjs` reported zero violations under the selected WCAG 2.0, 2.1 and 2.2 A/AA tags across 15 states. These were login, signup, reset, companion, testing, dashboard, command dialog, settings, intake, Overview, Joints, Movement, Quality, Actions and profile. Twelve Tab steps stayed in the command dialog and Escape dismissed it. The public and workspace access suite and dark/light contrast checks passed. The sampled workflow contrast ratios ranged from 7.5 to 11.1.

A disposable Chromium extension used the browser tab zoom API at 200% and 400% from 1280 × 960. Home, login, signup, documentation and the authenticated dashboard reflowed to 640 and 320 CSS pixels with no horizontal document overflow in all ten checks. Run `node tests/browser-zoom.mjs` from web. No extension is installed in a personal browser profile.

The manual movement alternative was exercised after disconnecting the phone. Reduced motion, theme, keyboard, preferences and responsive layout checks are automated. A transient profile target-size result occurred while a new Next build replaced files under a running server. The isolated final server passed the same scan. Do not rebuild into a running test server's output directory.

These results do not establish WCAG conformance. Screen reader output, all chart descriptions, focus visibility across every control, error announcement timing, touch accuracy on physical devices and all states in Firefox remain unverified.
