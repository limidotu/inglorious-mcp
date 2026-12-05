Add a live latency monitor to this app, shown on the home page below the greeting. The `@inglorious/charts` package is already installed. Requirements:

- A line chart (from `@inglorious/charts`, drawn from an entity's configuration) in the entity `latency`, of type `LiveLine`. `LiveLine` is a named export of `src/app/latency/index.ts`. Register the type in `src/store/index.ts` and the entity in `src/store/entities.ts` (no samples yet, a 600 x 300 chart with grid and tooltip).
- It follows a live stream of latency samples in milliseconds, using the charts package's own realtime support, so that any code can feed it with the package's standard stream events. While live it shows only the latest 20 samples, and at most 500 samples are kept. While paused the chart stays frozen, and samples pushed in the meantime are held back and join the chart when it plays again.
- The page shows the chart and a Pause / Play toggle button whose label tells what pressing it will do, wired to the same standard events. Import the charts package's stylesheets (`base.css` and `theme.css`) in `src/main.ts`.
- Add the new type and entity to the TypeScript declarations in `types/index.d.ts` (`AppEntity`, `AppState`, `AppEvents` and the rest) so that `pnpm exec tsc -p tsconfig.app.json` and `pnpm build` pass.
- Add a unit test next to the component, and make sure `pnpm test` passes.
