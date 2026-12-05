<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Matchday Sim
- Simulator pages share a dynamic-viewport shell, safe-area spacing and semantic background tokens so mobile browser edges match the current theme.
- Button clicks and live goal chimes share the browser-only lazy Web Audio module and one persisted sound preference, so audio stays consistent across simulator views.
- Match history persists locally through the shared extras hook, preserving per-leg scores and shootout orientation for rivalry and rematches.
- Imported flags prefer CDN-hosted SVG originals recorded in the sharp-flag provenance manifest only after visual verification against the screenshot coordinate manifest; unmatched designs retain photo assets to prevent guessed replacements.
- Match engine, records and VAR logic live in pure modules under `src/lib/` (engine.ts, tournament.ts) so they stay unit-testable in `src/test/sim-rules.test.ts`.
- Adding nations is free-first: `nation-ai.server.ts` tries Wikimedia/FlagCDN lookups (pure helpers in `nation-free.ts`, flag maps rejected) before any AI; continent subdivisions never call AI, typed names call AI once and fall back to a neutral placeholder flag, so imports never stop on missing credits. No AI-drawn flags.
- Simulator controls use the shared Button's sim variant and global sim tokens for consistent tactile feedback without altering match logic; respect reduced-motion preferences.
- All flag views use the shared Flag component with intrinsically fitted glass surfaces; highlights never alter source assets, and irregular flags mask their shine to their original outline.
- All simulator pages use the shared GlassDock for consistent navigation; homepage hash actions open menu/search when arriving from another mode.
- Dock pointer gestures preview a shared fractional-position glass lens and navigate only on release; normal links retain keyboard activation, and cancellation restores the current view.
- Combined nation rosters use the pure uniqueNations helper to collapse normalized name or ID duplicates, preferring the first built-in entry without deleting saved rows or historical IDs.
- Continent import choices use a bundled ISO 3166-2 catalog (pycountry, country grouping from mledoze/countries); Antarctica uses explicitly labeled claim/unclaimed sectors because it has no ISO administrative subdivisions. Imports reuse authenticated nation creation sequentially and pause on errors to avoid repeated AI charges.
- Subdivision imports and saved-flag refresh share the same regional-only resolver, including redirect checks and fallback replacement, so refresh cannot retain a parent flag when regional lookup fails.
- Commons flag lookups batch candidate titles into one `titles=a|b|c` request and retry on 429, so refreshing thousands of saved nations stays fast and isn't rate-limited into stand-ins.
- Refresh saved flags processes suspect rows first (subdivisions on a whole-country flag, stand-ins) so wrong flags are fixed before the long tail.
