# DESIGN RULES (binding for all UI work; read before touching any screen)
The owner likes this design exactly as it looks. Your job is to rebuild it faithfully, not to improve it. When a rule here and your own taste disagree, the rule wins. When a rule and a student request disagree, stop and ask.

## 1 Sources and authority
1 The original export is the visual reference: docs/design/reference/original/ (read-only, never edit, never commit, never copy its scripts).
2 For markup read docs/design/html/<screen>/ parts (same design, split small). For colours, sizes and spacing use docs/design/tailwind.theme.js. The file design_system.md inside the original is auto-generated and WRONG (white background, red #ef4444, 48 px display text): ignore it.
3 For words and behaviour: assignment > docs/SPEC.md > docs/design/CORRECTIONS.md > text in the design. CORRECTIONS items are the only content changes allowed.
4 Copy Tailwind utility strings from the parts verbatim; rebuild each screen as one responsive React component.

## 2 Fidelity (no redesigning)
5 Do not restyle, modernise, re-space, recolour, reorder, rename, add or remove anything unless CORRECTIONS.md or the owner says so.
6 No gradients, no dark mode, no new shadows, no new borders, no decorative images or emoji. The design has none.
7 Keep the look features the design already uses: warm cream paper background, thin warm borders, dark green primary actions, frosted sticky header (backdrop blur), small uppercase tracked labels, serif headings.
8 After building a screen, open it beside the original at the same width and list every visible difference. Fix them or report them.

## 3 Colour
9 Only colours from tailwind.theme.js. No new hex in components. Where the export disagreed with itself, use: primary #023a1b, primary-container #1f5130, tertiary #695e2c, on-surface #1c1c18, on-surface-variant #414941, outline-variant #c1c9bf, surface-container #f0eee7, surface-container-low #f6f3ec, paper #fcf9f2.
10 Primary is for main actions and active navigation. Error colours only for errors, Breached and overdue. Warm/tertiary tones for paused and internal areas.
11 Colour is never the only signal: every status has an icon and words.

## 4 Type
12 Headings use font-headline (Newsreader). Everything else uses font-body (Source Sans 3). Fonts are self-hosted with fontsource; never load from the internet.
13 Sizes only from the scale: display-lg 38/46, headline-lg 28/36, headline-md 22/30, headline-sm 18/26, body-lg 19/28, body-md 16/24, body-sm 14/20, label-lg 14/20, label-md 12/16, label-sm 11/14. No other sizes, no inline font-size.
14 "Larger text" switches the base from body-md to body-lg using one root class, saved in the browser. Never browser zoom, never per-screen sizes.
15 Uppercase tracked micro-labels stay as designed. Button and body text stay sentence case.

## 5 Space and shape
16 Spacing only from the theme names (space-xs 0.25rem, sm 0.5, md 1, lg 1.5, xl 2.5, gutter 1.5, margin 2) and the usual Tailwind steps the parts use. No arbitrary pixel values.
17 Radius as in the parts: pills and chips rounded-full, cards rounded-xl or rounded-lg, inputs and small items as shown. Shadows only shadow-xs, shadow-sm, shadow-md, as in the parts.
18 Touch targets at least 44 px; main buttons 48 px.

## 6 Layout and responsive
19 One component per screen for all widths; the export's separate phone files are only a reference for the phone layout.
20 Breakpoints are Tailwind defaults. Phone: menu opens as a drawer from the LEFT in 200 ms with a dimmed backdrop; detail screens get a sticky bottom action bar for the main action; tables become stacked cards as in the phone parts.
21 No sideways scroll from 320 to 1440 px. Long words and numbers wrap. Test 320, 375, 768, 1024, 1280, 1440.
22 Every detail screen keeps the "At a glance" block (what is this, what is due, who has it, what next) and one main button whose words say what happens.

## 7 Components
23 Build each shared component once and reuse it: AppShell, StatusChip, LevelMarker, BreachedMarker, DeadlineCard, WhyDeadline, AtAGlance, InternalPanel, Timeline, ConfirmDialog, SearchBox, state views. Do not make near-copies.
24 The internal area is always shaded, dashed-bordered and labelled "Internal: contractor cannot see this", staff only.
25 Level is a marker beside the status, never a status. Statuses: Submitted, Acknowledged, Under review, Awaiting contractor, Resolved, Closed, Reopened, plus a Breached marker.

## 8 Motion
26 Allowed: hover and focus 150 ms (cubic-bezier .4,0,.2,1), drawer 200 ms, dialog fade 200 ms, entrances 400 to 700 ms, progress bar fill about 500 ms, the existing pulse and spin. Nothing else: no bounce, parallax, confetti, autoplay or looping effects.
27 prefers-reduced-motion turns all animation and transition off. Motion never delays a click or hides content.

## 9 Icons
28 Use lucide-react only, one icon for each Material name used in the parts, at the same size. Icon-only buttons need an accessible name. No emoji, no icon font from the internet.

## 10 Words and data
29 Plain English. Use the replacement table in CORRECTIONS.md. Same name for an action everywhere. No invented features, names, laws, numbers, phone numbers or claims. Sample names exist only in seed data; the project name comes from app_settings.
30 Money with Intl en-IN (₹4,80,000). Dates like "Fri 18 Dec, 6:00 pm" in IST. Deadline words ("3 working days left") come from the server.
31 Confirmations say what happened and what happens next. Disabled actions show the server's reason. Errors appear beside the field and say how to fix it.

## 11 Accessibility and offline
32 Visible labels on every field; focus ring always visible; dialogs trap focus and close on Esc; keyboard works everywhere.
33 No request to any outside host at runtime (no CDN, no Google Fonts). Test once with the network off.

## 12 Change control
34 Late small changes: do exactly what was asked, change nothing else, never move anything not mentioned, and show proof (before and after, or the exact lines changed).
35 One screen per commit. Do not touch M1 to M7 code during design work.
36 Finish every UI task with the design-check skill and report honestly what was not tested (for example: no browser available).
