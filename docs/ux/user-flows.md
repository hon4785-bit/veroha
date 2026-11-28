# VEROHA Day-1 Landing and Discovery Flows

## Purpose

Define only the landing-page and discovery journeys for Day 1. This scope starts at the first visit and ends at a collection or catalog view. Login, cart, address, checkout, payment, account, and order tracking are not part of this document.

## Scope

### Included
- First-time and returning visitor landing
- Brand and origin narrative
- Static collection/fragrance teaser
- Mobile navigation and browsing
- Anchor navigation and recovery

### Deferred
- Product catalog and collection route until approved catalog data is available
- Search and result states until a searchable catalog exists
- AI fragrance guidance
- Mobile OTP
- Product detail purchase actions
- Cart and checkout
- Journal backend or comment features
- Personalized recommendations

## Primary landing flow

1. Visitor opens the VEROHA website.
2. The hero establishes the approved brand idea and links to the collection teaser.
3. The visitor may:
   - explore the collection teaser;
   - explore the origin/story section;
   - continue through craftsmanship, Kannauj, and France sections;
   - reach the footer.
4. The visitor can continue browsing or return to the landing page.

The Day-1 teaser is not a catalog route and does not imply products are available for purchase.

The page is ordered as editorial storytelling, not a dense promotion:

1. Cinematic hero
2. Origin and VEROHA story
3. Collection teaser
4. Craftsmanship
5. Kannauj and French expertise
6. Philosophy and footer

## Hero behavior

- Use the supplied `frontend/public/brand/veroha-logo.png` asset without altering it.
- Use approved narrative language only.
- Provide one primary action to explore the collection.
- Optional secondary action may link to the brand story.
- Keep the first screen visually calm and avoid competing calls to action.

### States
- **Loading:** reserve image and text dimensions; do not shift the headline.
- **Image unavailable:** preserve readable text and a stable background treatment.
- **Success:** show the approved hero, with restrained entrance motion.
- **Reduced motion:** show the final state without animation.

## Story and origin

The visitor can scroll or choose a story link. Content may explain the approved themes:
- Indian Heritage with French Elegance
- Kannauj as the brand's rooted origin
- the journey toward original Indian fragrance
- learning in Grasse and modern French perfumery expertise

Do not add business-history, ingredient, provenance, certification, or performance claims that are not already approved.

## Collection and search

The Day-1 page has an editorial teaser only. It has no product catalog, search input, filters, product detail routes, or purchase actions because approved product data and commerce APIs are not part of this phase. Do not add mock product names, images, prices, or search results.

When an approved catalog is available, design the collection/search loading, empty, error, retry, reset, result-count, and mobile filter states before implementing those journeys.

## Navigation and recovery

- Header navigation must expose the landing page, Story/Origin, Craft, and the collection teaser. Add Journal only when approved content exists.
- Breadcrumb or back navigation should be clear in discovery views.
- Page-level failure should offer a primary retry and a route back home.
- No dead-end modal or overlay.
- Escape closes overlays and focus returns to the opener.

## Acceptance signals

The Day-1 landing experience is ready when:
- the page is readable and complete at mobile and desktop sizes;
- primary actions lead to the relevant landing-page anchors;
- the collection teaser is clearly not a purchasable catalog;
- no purchase or AI journey is implied where it is not implemented;
- navigation and narrative links are keyboard accessible;
- brand language is restrained and approved.
