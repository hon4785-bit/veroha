# VEROHA AI Experience Principles

## Status

AI-assisted discovery is explicitly deferred and is not implemented on the VEROHA Day-1 landing page.

The landing page must not imply a live AI concierge, fragrance quiz, semantic search assistant, or personalized recommendation engine until those capabilities are built and approved.

## Future opportunities

AI may be considered later only where it improves discovery:
- semantic fragrance discovery
- a “find my fragrance” guided experience
- approved note and fragrance-family exploration
- natural-language catalog search
- concierge-style guidance grounded in approved catalog data
- human-approved admin content assistance

These opportunities require separate product, data, legal, privacy, and technical approval before implementation.

## Grounding

Future AI responses must use approved, structured catalog and brand data as their source of truth.

The system must not invent or infer:
- ingredients or composition
- provenance or sourcing
- certifications or awards
- performance, longevity, or projection claims
- medical or suitability claims
- relative rank or scarcity
- “best,” “exclusive,” or “first” claims
- founder or perfumer history beyond approved materials

## User experience principles

- AI should help a visitor explore, not pressure or replace the collection view.
- Clearly identify AI assistance as an optional enhancement.
- Prefer transparent recommendations and visible source context over confident narration.
- Let users refine, reject, or restart guidance.
- Include loading, empty, error, timeout, and retry states.
- Allow every task to be completed without AI.
- Keep language cultivated and restrained; avoid generic chatbot phrasing.
- Do not collect sensitive information.

## Safety and privacy

- Do not retain conversation text without a defined purpose and approval.
- Minimize personal and behavioral data.
- Do not train on customer interactions unless explicitly approved.
- Do not expose internal prompts, hidden catalog fields, model configuration, or other secrets.
- Define moderation and escalation behavior for abusive or unsafe input.
- Provide a human or standard catalog route when the system cannot answer confidently.

## Accuracy

- Cite or expose the approved catalog field supporting a recommendation.
- Separate factual catalog data from explanatory or comparative language.
- Return a conservative fallback when data is missing or ambiguous.
- Prevent invented notes or product attributes.
- Require human approval for brand and editorial output.

## Accessibility

- AI status must be available to assistive technology.
- Interactions support keyboard use and visible focus.
- Text responses have readable structure and do not rely on animation.
- Streaming or updating text must not become an excessive live-region announcement.
- Every response and recommendation has a clear non-AI alternative.

## Day-1 rule

Do not add copy, icons, demo flows, mock responses, or hidden API prototypes that suggest AI is already available. Keep any future concepts outside the implementation scope until a formal decision is made.
