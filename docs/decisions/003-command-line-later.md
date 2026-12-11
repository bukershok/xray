# 003: The command-line tool comes later

`apps/cli` is in the layout but not built in version 1. The engine (`packages/core`) has no Electron in it, so the tool can be added without changes to the engine.

Why: version 1 is five items. A tool for CI needs a headless recorder, which is its own piece of work.
