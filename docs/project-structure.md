# Project structure

NetworkToolbox uses an Electron desktop host, a React/TypeScript renderer and a separate .NET worker.

| Path | Responsibility |
| --- | --- |
| `src/` | UI assembly, theme and renderer state |
| `src/features/` | User-facing diagnostic tools and saved-record flows |
| `src/shared/` | Renderer contracts, controls, charts and native-bridge client |
| `desktop/` | Electron entry point, preload, validated IPC, windows, tray and maintenance |
| `desktop/win32/` | Windows frame integration and its build identity |
| `native/` | Windows network APIs, diagnostics, local records and privileged-operation plans |
| `scripts/` | Development, builds, packaging and colocated tooling/integration tests |
| `assets/` | Application identity and derived icons |
| `installer/inno/` | Installer transaction, product metadata and native installer UI |
| `docs/` | Development and verification guidance |

The renderer calls the fixed preload API. Electron validates the frame and command, and the worker owns diagnostics, persistence and the explicit configuration/rollback contracts. Network and configuration jobs remain separate from window and tray behavior.

| Command | Result |
| --- | --- |
| `pnpm dev` | Build the native worker and open Electron with the local Vite renderer |
| `pnpm dev:renderer` | Run the renderer development server |
| `pnpm check` | Type checks, lint and existing behavior tests |
| `pnpm build` | Production renderer |
| `pnpm build:native` | Native worker and Windows frame dependency checks |
| `pnpm build:app` | Complete source checks and generate an Electron application payload |
| `pnpm desktop` | Open the built renderer in Electron |
| `pnpm package` | Build and validate the Inno installer |

Generated frontend output stays in `dist/`, native compiler output in `native/bin/` and `native/obj/`, and the current worker in `native/publish/`. Candidate payloads, build records and previous worker outputs stay under `.packaging/`. Isolated fixtures and UI profiles use `.runtime/`. User-facing installers use `installers/`.

Normal data remains under `%APPDATA%\NetworkToolbox`. `--ui-qa --user-data-dir=<absolute isolated path>` selects the bounded UI fixture mode. Live diagnostic and configuration checks use their documented integration-test entry points. Development server URLs are accepted only by unpackaged applications on their loopback origin.

An isolated QA profile can also use `--ui-qa-fixtures=<absolute JSON file>` for named synthetic read responses and bounded chart samples. The window identifies synthetic data, and write/probe methods stay disabled. `--ui-qa-native-readonly` instead starts the actual worker with isolated records and permits local overview and cached Wi-Fi reads. These two modes are exclusive. Keep real network identities from read-only observations in private local evidence.
