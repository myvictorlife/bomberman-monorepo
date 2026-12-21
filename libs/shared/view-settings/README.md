# @libs/view-settings

How the player likes the arena drawn: `2d` (the default), the flat view from
above, or `3d`. A root service with one signal, persisted in `localStorage`,
following the `ControlsSettingsService` pattern. The settings page edits it
through `SettingsStore`; `/play` and `/online` have a button for it and hand it
to `mountArena` as `view`. Campaign stages are always 2D.
