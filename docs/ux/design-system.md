# VEROHA Day-1 Design System

## Foundation

VEROHA's digital system expresses Indian origin and French refinement without a generic ecommerce aesthetic. Use generous whitespace, editorial composition, tactile imagery, exact alignment, and restrained motion.

The visual balance is approximately:
- 55% espresso or deep black
- 25% ivory or cream
- 12% gold or rose-gold
- 8% VEROHA wine

These proportions are guidance, not rigid color allocation.

## Color tokens

| Token | Hex | Primary use |
|---|---|---|
| Espresso | `#241816` | Primary dark surfaces, display copy |
| Deep Black | `#0B0A09` | Main canvas, cinematic sections |
| Illumination Gold | `#D4AF37` | Low-frequency accents and focus where contrast permits |
| Rose Gold | `#B77D78` | Refined secondary accents |
| VEROHA Wine | `#580F1F` | Limited emphasis and editorial treatment |
| Ivory Cream | `#F5EFE6` | Light surfaces and primary text on dark |

Do not substitute gold for body copy unless contrast and hierarchy are verified. Rose gold and wine are not evidence of accessibility alone.

## Typography

- **Display/editorial:** Cormorant Garamond
- **UI/body:** Montserrat

Use a clear hierarchy:
- Display heading
- Section heading
- Card or item name
- Supporting copy
- Metadata
- Label and action

Avoid oversized copy that crowds the mobile viewport. Maintain a comfortable reading measure and explicit line-height. Use `frontend/public/brand/veroha-logo.png` as supplied. Do not recreate, stretch, outline, distort, filter, or stylize it.

## Spacing and layout

- Use a consistent 4px-based spacing scale.
- Preserve generous vertical rhythm between editorial sections.
- Desktop: restrained multi-column layouts where imagery and copy have separate roles.
- Mobile: one primary reading column with compact, predictable sections.
- Collection cards may use a 2-column grid on larger mobile screens only when name, price, and action remain legible.
- Reserve fixed image aspect ratios so loading and image swaps do not shift content.

## Components

### Hero
- One clear headline
- One primary collection action
- Optional secondary story action
- Background media with a verified text overlay
- No unnecessary badges or urgency messaging

### Header
- Use `frontend/public/brand/veroha-logo.png` without modification.
- Compact navigation
- Search control
- Mobile menu with semantic disclosure behavior
- Visible focus and 44px minimum control height

### Story section
- Editorial image/copy composition
- Short, factual approved narrative
- Optional section jump or continue cue

### Collection card
Collection cards are deferred until approved product data and imagery exist. Do not create mock products, prices, or product claims for the Day-1 landing page.

### Search
- Persistent label
- Clear submit and clear controls
- Inline loading and error treatment
- Result count in a stable region

### Button styles
- **Primary:** high-contrast filled action
- **Secondary:** outlined or text action with clear affordance
- **Tertiary:** restrained navigation or back action
- Disabled controls must remain readable and be genuinely unavailable

## Imagery

- Prefer tactile, intentional brand and craft imagery.
- Use only approved, rights-cleared assets.
- No unsupported ingredient, process, or provenance depiction.
- Maintain editorial crops and a consistent treatment for catalog images.
- Do not add false detail, stamps, seals, or badges without approval.

## Motion

- Use short, subtle transitions for reveals and overlays.
- Avoid parallax that creates motion sickness or obscures copy.
- Respect `prefers-reduced-motion`.
- Do not animate the first-view hero by default if it delays reading or shifts layout.

## States

Every interactive Day-1 surface must define:
- loading
- empty
- error
- success
- disabled
- validation
- recovery

States should communicate through text and iconography, not color alone.
