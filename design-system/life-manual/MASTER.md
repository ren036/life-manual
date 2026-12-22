# Life Manual UI

A personal handbook for recipes, documents and journal entries. Use bold Chinese sans-serif headings, original illustrations and generous space for reading.

## Tokens

Use the shared surface, text, border and action tokens in src/theme.css, including in portals. Light mode uses #FCFAF6 for the canvas, #FFFFFF for cards, #262421 for text and #DA3E20 for actions. Dark mode uses #191817, #252422, #FFF8EE and #FF987C. The Mantine palette retains the internal name pine. Keep status colors distinct from decoration.

## Layout and type

- Desktop uses a sticky header with section tabs, global search and settings. Center the main content at up to 1160px and the reading view at up to 924px.
- At 760px and below, move section tabs to the fixed bottom bar. Allow for safe areas and keep the last action visible above navigation.
- Use illustrated covers on the three collection pages and the photo assistant. Pair the cat illustrations with a subtle square grid on butter yellow, mint, peach and sky blue respectively. Use a 28–48px heading, a short description or live counts, and a prominent add button.
- Recipe cards use a wide photo, bold title, category and cooking history. Use two columns on phones and four on desktop. Documents show a preview or file icon and expiry information. Notes use a calendar tile, excerpt and optional photo.
- Keep search and advanced filtering together. Mark selected quick filters with a filled pill. Group appearance, storage, backups and management actions in settings.
- Aim for 44px primary touch targets. Keep focus outlines visible and respect reduced motion.

## Interaction and empty states

Hide filters in empty collections. Documents and notes offer a direct first-entry action. Recipe inspiration is separate from the personal library. Previewing an idea never creates a record. Only explicit saves add a recipe and its cover to local storage. Keep illustrations and example photos available offline. Offer a reset action for unsuccessful searches.

## Scope

Routes, data formats, storage and backup behavior are preserved. Keep Mantine and the existing Lucide icon family. Shared styles live in src/redesign.css with the illustrated layout in src/studio.css, the cookbook uses src/cookbook.css and semantic color tokens live in src/theme.css.
