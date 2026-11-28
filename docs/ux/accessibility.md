# VEROHA Day-1 Accessibility Criteria

## Standard

The landing and discovery experience should meet WCAG 2.2 AA and remain usable in the supported modern browsers and mobile viewport sizes.

## Semantic structure

- Use one `<h1>` for the page.
- Use a logical heading hierarchy for origin, collection, craftsmanship, Kannauj, France, and journal sections.
- Use semantic navigation, main, section, article, and footer landmarks.
- Give regions and dialogs accessible names.
- Do not use heading elements only for visual styling.

## Keyboard

- All links, buttons, menus, filters, search controls, and result items are keyboard operable.
- Provide a visible focus indicator with sufficient contrast.
- Do not trap focus unless a modal is open.
- Close overlays with Escape and restore focus to the trigger.
- Mobile menu and filter disclosures expose expanded/collapsed state.
- Keyboard focus order follows the visual order.

## Touch and pointer

- Preserve at least 44px by 44px touch targets.
- Separate adjacent interactive controls to avoid unintended activation.
- Do not require drag or precise hover behavior.
- Every hover treatment has a keyboard or touch equivalent.

## Contrast and color

- Verify normal text and large text against its actual background.
- Never convey a state only through gold, wine, rose-gold, or red/green color.
- Include text or a semantic state for loading, error, unavailable, and selected conditions.
- Check contrast for image overlays; provide a background or text shadow only as a supporting measure, not the sole contrast solution.

## Images and media

- Every informative image has concise alt text.
- Decorative images have empty alt text.
- Do not duplicate long text in alt text.
- Provide readable text outside image-only calls to action.
- Motion and video may be paused, stopped, or hidden; provide the reduced-motion alternative.

## Search and results

- Search fields have persistent visible labels.
- Submit and clear actions have descriptive names.
- Input errors identify the field and correction.
- Result count changes are announced in a stable live region.
- Avoid repeatedly announcing every keystroke or image load.
- Empty and error views include a next action.

## Forms and overlays

- Labels remain visible while entering text.
- Error text is associated programmatically with the field.
- Dialogs have names, initial focus, and a predictable close action.
- On mobile, prevent controls from being obscured by virtual keyboards or browser chrome.

## Motion

- Respect `prefers-reduced-motion`.
- No flashing or autoplaying visual sequence.
- Do not use motion to communicate essential state.

## Responsive behavior

- Support narrow mobile widths and 200% text zoom without loss of content or control.
- Do not create horizontally scrolling page sections.
- Preserve a consistent reading and focus order in reflowed layouts.
- Navigation remains usable when a collection is filtered or a modal is open.

## Validation

At minimum, validate:
- keyboard-only landing and collection navigation;
- visible focus and focus return;
- screen-reader names and landmarks;
- search and empty/error states;
- text zoom and 44px touch targets;
- mobile and desktop color-contrast checks;
- reduced-motion behavior.
