# Make adding nations free (no AI credits)

## What I found
- Your latest GitHub save put the nation-adding file back to its original version, so the free fallback and the flag-map block are gone.
- Right now every nation you add (one at a time or a whole continent) asks the AI first, and if no flag is found it also asks the AI to draw one. Both use credits.
- The file has no broken code now, so the app builds; it just isn't free.

## What I'll change
1. **Free path first.** When adding a nation, try a free lookup before any AI:
   - Continent subdivisions: use the bundled list (name + official code) to get the flag straight from Wikimedia/FlagCDN and give a local rating. No AI at all.
   - Typed names: search Wikimedia for a real flag of that place by name; give a local rating based on its size category.
2. **AI only as a last resort**, and only if credits are available. If the AI says "out of credits", the nation is still added with the free result instead of stopping the import.
3. **No AI-drawn flags by default** (that's the most expensive step). If nothing is found, use a plain neutral placeholder flag so the import keeps going.
4. **Block flag maps**: reject any image whose name includes map, locator, outline or cartograph.
5. Check: add a few names and a small continent (Antarctica, Oceania) with AI turned off and confirm they all appear with real flags and no credits used.

## Technical details
- `src/lib/nation-ai.server.ts`: split into `freeIdentify(name, code?)` (Commons search + FlagCDN for ISO 3166-1/-2 codes, heuristic ratings) and the existing AI path; AI path wrapped so 402/429 fall back to free result; remove `generateFlag` from the default chain.
- `nations.functions.ts`: accept optional `code` from the continent importer; `SubdivisionImport`/`MenuDialog` pass the ISO code from `subdivisions-data.json`.
- Map filter regex `/map|locator|outline|cartograph/i` on both `flagFiles` and search hits.
- Unit tests for the map filter and the rating heuristic in `src/test/`.
