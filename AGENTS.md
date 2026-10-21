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
- Match engine, records and VAR logic live in pure modules under `src/lib/` (engine.ts, tournament.ts) so they stay unit-testable in `src/test/sim-rules.test.ts`.
- Custom-nation AI (flag lookup + AI-designed fallback flag) runs only server-side in `src/lib/nation-ai.server.ts`, called via `nations.functions.ts`; generated flags are stored as data URLs because public storage buckets are blocked.
- Simulator controls use the shared Button's sim variant and global sim tokens for consistent tactile feedback without altering match logic; respect reduced-motion preferences.
