# Life Manual UI

Direction: compact, clear personal utility app, designed for phone use first.
Chosen by the user: modern system-app style with restrained decoration.

## Source and interpretation

Reviewed with [UI/UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill).
Searches: personal productivity notes compact; utility tool minimal; mobile touch targets compact; React component accessibility state.
Adopted: functional minimalism, semantic controls, legible type, visible focus, shared spacing, restrained state feedback.
The generated landing-page hero and conversion patterns do not fit this PWA. Its Latin font suggestions do not improve Chinese reading. Use the system Chinese sans-serif stack.

## Tokens

Source of truth: src/theme.css. Light: background/surface #FFFFFF, sidebar #F5F7FB, text #253047, muted #6C778B, accent #2856C9. Dark: background #111722, sidebar #151E2C, surface #1B2432, text #EDF2FA, muted #B0BFD3, accent #A3C1FF.
Blue is reserved for actions and selection. Status colors remain semantic. No large colored hero, paper texture, decorative labels or repeated nested cards.

## Layout and type

- Phone horizontal gutter: 20px, 16px below 360px; desktop uses a 244px sidebar and a centered content area.
- Title: 28px on phones, up to 36px on desktop; section: 17px; record title: 16–17px; summary: 14px; metadata: 12–13px.
- Header content: at least 44px. Library headings show only a title, live result count and primary action. Avoid slogans, introductory paragraphs and instructional tips.
- Controls and phone thumbnails use 8px corners. Content remains on an open surface without decorative shadows or card grids.
- Recipes use an image-led gallery: two columns on phones, three or four on desktop. Square photographs dominate each entry, with a single 15px title below. No outer card border, background, shadow, category, ingredient summary or date. Favorite and selection indicators sit over the image. Documents and notes use divided rows. Settings use one continuous list.
- Search and advanced filtering share one row. Underlined quick filters show common states; categories and tags stay in the filter panel. Sorting uses a labeled icon on phones. Do not repeat result counts or obvious click instructions above the list.
- Prefer 44px tap regions for primary mobile controls, with 8px gaps between adjacent independent controls.
- Fixed bottom navigation includes safe-area padding; content clears it.

## Interaction and empty states

Every operation remains a semantic button. Preserve keyboard focus outlines, loading and disabled states. Use color and opacity feedback without moving content. Respect reduced motion.
Empty states have a small line illustration, a short title and a direct action. Do not add filler paragraphs or feature tips. Recipe photographs use existing attachments; missing images use a quiet icon, never invented food photography. Keep recipe details in the reading view. Preserve meaningful state and data-loss information in settings. Search with no matches offers a reset action. No sample data is inserted into the user's storage.

## Scope

Routes, data formats, storage and backup behavior are preserved. Keep Mantine and the existing Lucide icon family. App styles live in src/redesign.css; semantic color tokens live in src/theme.css.
