/**
 * The phased-workflow mark, taken from the plugin's own `docs/img/logo.svg`:
 * same geometry, same proportions, with the two brand colours swapped for the
 * theme variables so a dark page repaints it instead of showing navy on navy.
 *
 * It is redrawn here rather than linked as a file because it is six rectangles
 * and an `<img>` would have to be two assets, one per theme.
 *
 * The mark carries the plugin's semantics, and the whole app reuses them: rows
 * that are done are filled in ink, the row being worked on is *outlined* in the
 * accent — exactly how the mirror marks `[x]` against `[>]`.
 */
export const LOGO_MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 105.39 93.43"
 role="img" aria-label="Claude Code phased workflow" class="logo">
<rect x="0" y="0" width="22.57" height="22.57" rx="5.87" fill="var(--logo-ink)"/>
<rect x="36.56" y="6.54" width="68.83" height="9.48" rx="4.74" fill="var(--logo-ink)"/>
<rect x="0" y="36.56" width="22.57" height="22.57" rx="5.87" fill="var(--logo-ink)"/>
<rect x="36.56" y="43.10" width="53.03" height="9.48" rx="4.74" fill="var(--logo-ink)"/>
<rect x="2.26" y="75.38" width="18.05" height="18.05" rx="4.69" fill="none" stroke="var(--accent)" stroke-width="4.51"/>
<rect x="36.56" y="79.67" width="38.82" height="9.48" rx="4.74" fill="var(--accent)"/>
</svg>`

/** The eyebrow of the lockup, above the page's own name. */
export const LOGO_EYEBROW = 'CLAUDE CODE'
