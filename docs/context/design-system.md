# Turing Tank Design System

## Design Intent

Turing Tank should make a founder feel like they are pitching to a high-stakes investor panel. The visual language gives a subtle nod to Shark Tank through the panel's presence, the pressure of a live question, and the moment an offer is made. This feeling should carry through the working flows as well as the public page.

Use a dark setting and restrained smoked-plum light for the live panel. Give the founder's answers and controls a clear place within that setting. Use lighter, document-like surfaces where the founder needs to study a report or inspect evidence. Controlled gradients and active status cues add a slight futuristic edge. Show the AI through the panel's responses and clear interface states, rather than a decorative AI symbol.

## Design Principles

- Design each screen around the founder's immediate task. Make the current question, decision, or next action easy to find without reading a block of promotional copy.
- Pair concise text with useful visual context. A panel view can show who is speaking, an offer can expose its terms, and a report can connect a finding to its evidence. Each visual should help the founder understand or act.
- Use a first-person perspective for the live panel. Frame the investors as the people the founder is facing, with the active question and answer controls in the same view. Keep enough conversation context visible to make a follow-up intelligible.
- Give different tasks different compositions. Preparing a pitch, answering the panel, considering an offer, and reviewing a report need their own hierarchy. Do not make every flow look like a variation of the landing-page hero or the same card grid.
- Use visual cues for real information and states. An active speaker, remaining time, an offer condition, or a cited source carries meaning. Generic arrows, timelines, and decorative diagrams do not stand in for those details.
- Build tension through framing, contrast, and the question itself. Keep stage lighting behind the panel where it establishes the setting. Avoid repeating spotlight effects across forms, reports, and ordinary navigation.
- Keep language direct and brief. Use text to identify an action or explain a consequence, then let the interaction show the rest. Longer reasoning belongs where the founder can inspect it, such as the report.

## Color

The palette starts with near-black blue rather than pure black. Smoked plum is the main accent and the color of the panel light. Light paper separates review work from the live setting. Use the accent to mark focus, active status, an important term, or a primary action. Keep large dark areas quiet so the content remains legible.

| Role | Token | Color | Use |
| --- | --- | --- | --- |
| Dark canvas | `--color-canvas` | `#10141b` | Application background and the edges of the panel scene. |
| Subtle canvas | `--color-canvas-subtle` | `#171a23` | Subtle page transitions and background gradients. |
| Dark surface | `--color-surface` | `#1b1e28` | Live interaction surfaces. |
| Raised surface | `--color-surface-raised` | `#24232f` | Headers and controls inside dark panels. |
| Smoked plum | `--color-accent` | `#785a72` | Panel light and primary accent. |
| Dark plum | `--color-accent-dark` | `#624760` | Dark plum headings and report accents. |
| Deep plum | `--color-accent-deep` | `#3e3041` | Primary-action and panel gradient base. |
| Night plum | `--color-accent-night` | `#29232f` | Primary-action and panel gradient depth. |
| Light plum | `--color-accent-light` | `#b59ab4` | Focus, active status, and highlights on dark surfaces. |
| Muted accent | `--color-accent-muted` | `#9b7991` | Secondary plum emphasis. |
| Light text | `--color-ink` | `#f3eee9` | Main text on dark surfaces. |
| Soft light text | `--color-ink-soft` | `#e4dce2` | Secondary text on dark surfaces. |
| Muted text | `--color-ink-muted` | `#bdb7bd` | Supporting text on dark surfaces. |
| Light plum text | `--color-ink-plum-light` | `#d5c0d0` | Supporting text over staged dark surfaces. |
| Plum text | `--color-ink-plum` | `#c5a7bf` | Emphasized supporting text over dark surfaces. |
| Report paper | `--color-paper` | `#e9e3e5` | Reports and other document-like surfaces. |
| Raised paper | `--color-paper-raised` | `#ddd4db` | Small raised notes on paper or dark surfaces. |
| Bright paper | `--color-paper-bright` | `#f6f1f2` | Secondary report reading surface. |
| Report ink | `--color-paper-ink` | `#211e25` | Main text on light surfaces. |
| Muted paper ink | `--color-paper-ink-muted` | `#5b535d` | Report metadata. |
| Mark accent | `--color-accent-light-muted` | `#bfa6b9` | Highlighted report text background. |
| Error surface | `--color-error-surface` | `#382a34` | Invalid fields and form-level error messages. |
| Error ink | `--color-error-ink` | `#e2b6c4` | Error text and symbols. |

The primary action draws from the panel lighting. Its gradient combines `--color-accent-deep` and `--color-accent-night` with a focused `--color-accent` to `--color-accent-dark` glow. Keep its text light and its edge visible. Use the glow sparingly so primary actions remain easy to locate.

Established gradients, rings, highlights, and shadows are encapsulated by reusable composition utilities rather than exposed as palette colors: `surface-action`, `surface-section-fade`, `surface-stage`, `surface-stage-overlay`, `surface-plum-glow`, `surface-plum-gradient`, `shadow-surface`, `shadow-plum`, `shadow-paper`, `shadow-document`, `ring-accent`, and `ring-accent-strong`.

These recipes intentionally preserve the landing page's successful combinations so they can be reused in future application flows without copying one-off gradient and shadow declarations.

## Typography

Use Newsreader for expressive content such as a major heading, the active investor question, an offer amount, or a report finding. Use Bricolage Grotesque for navigation, instructions, answer controls, terms, body copy, and compact labels. Newsreader gives key moments weight. Bricolage keeps the working interface easy to read.

Use the Tailwind-compatible type steps below. These are the available type tokens, not suggestions to interpolate between with `clamp()` or arbitrary pixel values.

| Token | Size / line height | Typical use |
| --- | --- | --- |
| `text-xs` | 12px / 16px | Help text and compact metadata. |
| `text-sm` | 14px / 20px | Labels, secondary actions, and supporting interface copy. |
| `text-base` | 16px / 24px | Fields, body copy, and primary interface text. |
| `text-lg` | 18px / 28px | Introductory copy and emphasized supporting text. |
| `text-xl` | 20px / 28px | Small section headings and prominent values. |
| `text-2xl` | 24px / 32px | Compact display headings. |
| `text-3xl` | 30px / 36px | Compact mobile section headings. |
| `text-4xl` | 36px / 40px | Mobile display and form headings. |
| `text-5xl` | 48px / 48px | Tablet display and desktop form headings. |
| `text-6xl` | 60px / 60px | Desktop display headings. |
| `text-7xl` | 72px / 72px | Exceptional editorial display only. |
| `text-8xl` | 96px / 96px | Exceptional editorial display only. |

Use responsive token changes such as `text-4xl md:text-5xl lg:text-6xl` for primary application displays. Use a smaller token at a breakpoint when the composition changes; do not carry a desktop size into a stacked layout. Small labels must name real information or states, not decorate a surface.

The production logo uses an outlined Bricolage wordmark. Display the asset rather than rebuilding its lettering with HTML text.

## Layout and Responsive Behavior

Let the active task determine the layout. The live panel needs room for the people being addressed, the current question, and the founder's response. An offer needs a clear reading order for terms and possible responses. A report needs room to scan findings and follow evidence. Shared navigation should support these layouts without making them all use the same composition.

### Spacing and padding

Use the Tailwind spacing scale with a 4px base unit. Integer tokens are the canonical rhythm:

| Token | Pixels | Common use |
| --- | ---: | --- |
| `1` | 4px | Tiny optical offsets. |
| `2` | 8px | Label-to-field and icon-to-label gaps. |
| `3` | 12px | Compact control padding. |
| `4` | 16px | Field groups and standard control padding. |
| `5` | 20px | Small section gaps. |
| `6` | 24px | Control horizontal padding and compact surfaces. |
| `7` | 28px | Mobile surface padding. |
| `8` | 32px | Standard section and action spacing. |
| `9` | 36px | Larger action separation. |
| `10` | 40px | Intro-to-navigation spacing. |
| `12` | 48px | Form and surface padding on tablet and desktop. |
| `16` | 64px | Large layout gaps. |
| `20` | 80px | Major section separation. |
| `28` | 112px | Page-level vertical padding. |
| `32` | 128px | Wide editorial column gaps. |

Use the corresponding Tailwind utilities such as `gap-4`, `p-6`, `px-6`, and `mt-8`. Do not introduce arbitrary spacing values or fluid spacing expressions for padding, margins, or gaps. Change to another scale token at a breakpoint when the composition requires it.

Choose horizontal and vertical padding for each surface according to its content and composition. Use the spacing tokens above at each breakpoint.

### Breakpoints

Use the default Tailwind breakpoints. Do not add component-specific breakpoint values.

| Name | Minimum width | Product usage |
| --- | ---: | --- |
| Base | 0px | Narrow mobile-first layout. |
| `sm` | 640px | Optional wide-mobile refinement. |
| `md` | 768px | Tablet layout and the first structural change. |
| `lg` | 1024px | Desktop layout and horizontal compositions. |
| `xl` | 1280px | Wide desktop spacing or column refinement. |
| `2xl` | 1536px | Exceptional wide-screen treatment only. |

For project language, mobile is below `md`, tablet is `md` through below `lg`, and desktop begins at `lg`. Check interactive layouts down to 350px. Keep the task's reading and action order intact when content stacks, and never require horizontal scrolling.

Preserve the proportions of artwork and spatial cues. Crop or recompose a panel scene on narrow screens instead of stretching its chairs or desk. If part of the setting leaves the frame, the active content and controls still need to remain visible.

## Surfaces and Interaction

The live panel should suggest the founder's point of view. Investors face the founder from across the room, while the current question and answer area stay close enough to read and use together. Identify the active investor and preserve the context needed for a follow-up. The room supports the interaction rather than competing with it.

An offer should put amount, equity or valuation basis, conditions, and reasoning in a clear order. A founder's counter should visibly relate to the offer being answered. A report should read as a report on light paper, with a finding, the claim or answer it concerns, relevant evidence, investor reasoning, and a practical next step. These are different working surfaces and do not need the same visual treatment.

### Surface tokens

Use the default Tailwind radius tokens. Pick one token according to the element's hierarchy; do not invent intermediate values such as 7px, 9px, or 10px.

| Token | Radius | Use |
| --- | ---: | --- |
| `rounded-none` | 0px | Intentional hard-edged document or artwork treatment. |
| `rounded-sm` | 2px | Small optical details only. |
| `rounded` | 4px | Compact fields or tightly framed controls. |
| `rounded-md` | 6px | Buttons, inputs, slips, and compact controls. |
| `rounded-lg` | 8px | Standard dark surfaces and form containers. |
| `rounded-xl` | 12px | Feature panels and larger application surfaces. |
| `rounded-2xl` | 16px | Exceptional large visual surfaces only. |
| `rounded-full` | 9999px | Circular status marks and pills. |

The default application choices are `rounded-md` for controls, `rounded-lg` for standard surfaces, and `rounded-xl` for feature panels.

Do not add borders to surfaces, panels, fields, or containers by default. Establish hierarchy with surface contrast, spacing, shape, and shadow. Add a surface border only when a product requirement explicitly calls for it. Borders on controls or explicit interaction states are allowed when they communicate focus, availability, or a necessary boundary.

Links should not be underlined by default. Use color, weight, or placement to distinguish them within the composition, and add an underline only when the product requirement explicitly calls for it. Do not append generic arrow icons to links; use a meaningful label and let the surrounding composition provide navigation context.

Links should not be underlined by default. Use color, weight, or placement to distinguish them within the composition, and add an underline only when the product requirement specifically calls for it. Preserve the separate keyboard focus treatment described below.

When a response is pending, an action fails, or information is unavailable, keep the surrounding task recognizable. Show the status near the affected content and make the available next action clear. Motion can draw attention to a response or state change. Respect reduced-motion preferences and avoid animation that runs only for atmosphere.

## Brand Assets

Use [`public/brand/logo.svg`](../../public/brand/logo.svg) for the extended logo on dark surfaces and [`public/brand/mark.svg`](../../public/brand/mark.svg) where the mark is enough. [`src/app/icon.svg`](../../src/app/icon.svg) is the transparent browser icon. The assets define the mark's shape, proportions, and colors. Do not redraw the mark in page CSS or add words or financial symbols to it.

On a light document surface, pair the mark with a compact Bricolage Grotesque wordmark in `--color-accent-dark`. The extended SVG is colored for dark surfaces and should stay on those surfaces.

## Accessibility

Keep text readable against both dark and light surfaces. Do not use color alone to show an active state, an error, or a change in investor position. Interactive controls need a visible keyboard focus treatment. Use the established light-plum focus outline at 3px width with a 4px offset; it must remain visible even when the control itself has no border.

Use semantic headings, controls, and accessible names for information shown by visual components. Give meaningful artwork a concise description. Preserve the information conveyed by the panel composition when the layout changes or artwork cannot be seen.

## Landing Page Reference

The landing page demonstrates the palette, type pairing, angular panel frame, and shadowed chair and desk artwork. Its hero uses a spotlight-like backdrop behind the silhouettes. The following sections use distinct compositions to show questioning, negotiation, and the report. Space and layout changes carry the page flow without horizontal rules or boxed section treatments.

The public page has a content width of up to 1376 pixels and uses `px-5` (20px) on mobile, `md:px-8` (32px) on tablet, and `lg:px-14` (56px) on desktop. Its primary hero uses `text-4xl md:text-5xl lg:text-6xl`; section headings use `text-3xl md:text-4xl lg:text-5xl`. These token choices describe the landing page's responsive hierarchy and should be preferred over fluid ranges or arbitrary pixel values.
