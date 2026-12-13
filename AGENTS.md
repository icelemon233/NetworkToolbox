# NetworkToolbox

Cinna-series application; product name NetworkToolbox, developer Cinna. Keep app ID `local.network.toolbox`, user-data folder `NetworkToolbox` and existing persistence keys stable. Application artwork: `assets/cinna-network-source.png`, showing Cinna holding a Wi-Fi/Ethernet analyzer. The original portrait remains an identity reference. Run `pnpm assets` to export the master, ICO, tray, UI and README images and synchronize the native assembly version from package.json. Preserve the business prop at small sizes; packaging requires the `network-analyzer` variant and matching source/derived hashes.

Windows 11 x64 desktop application. React/TypeScript renderer, sandboxed Electron host, .NET 10 native worker over JSON-lines. Native commands are a fixed allowlist. No renderer shell or arbitrary filesystem API.

- `src/features/`: user-facing tools; `src/shared/`: contracts, native bridge, common controls and charts.
- Shared selectors use Radix Select through `src/shared/Select.tsx`; do not reintroduce visible native selects or per-page popup styles. `src/theme.css` owns UI tokens, `src/styles.css` owns shared Cinna styling. Lucide provides icons, not form controls. Preserve value callbacks, labels, keyboard navigation and required form validation when changing controls.
- `desktop/`: window/tray, file dialogs, IPC caller validation. No credentials in renderer storage.
- Common directory and command responsibilities are documented in `docs/project-structure.md`. `pnpm dev` opens Electron, `pnpm build:app` generates the complete payload, and `pnpm package` generates the installer.
- `native/`: native Wi-Fi, diagnostics, router adapter, local records and privileged operations. Changes require validated plans; elevation is on demand.
- All diagnostics are real. Unsupported, unavailable, permission denied and empty are different states. Never silently substitute sample data.
- Wi-Fi suggestions describe overlap risk, not measured spectrum noise. Signal units, AP-reported load and sample counts stay visible. Active scans must not contaminate latency statistics.
- SVG chart coordinates follow actual container width so labels stay readable; missing bandwidth is a position marker rather than an invented envelope. Keep IEEE vendor lookup offline and distinguish locally administered MAC addresses.
- Data is local under the app's user-data directory. Remembered credentials use Windows DPAPI. Reports omit secrets. Never commit live SSIDs, device addresses, tokens or scan records.
- Configuration plans and rollback snapshots use DPAPI as well. HTTP history and reports strip cookies, authorization and URL query values. Keep normal interactive results separate from sanitized history copies.

Validation: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`; `dotnet build native/NetworkToolbox.Native.csproj`; native `--self-test`; real read-only Windows integration through `node scripts/native-smoke.mjs`. Extended live tests explicitly change and restore the user proxy bypass list, use external services, and must only run within an authorized real-machine test session. Keep test state under `.runtime/`. Never accept UAC or enter credentials through automation.

Exit waits for owned jobs and the native worker. The installer requests normal application exit and stops if processes remain; it must not force-kill them. Inno's uninstall log preserves unrelated files in the installation directory and leaves user data intact.

Windows packaging uses the Inno Setup 7.1.0 transaction and shared native scene interface under `installer/inno`, with portable ZIPs only when requested. The UI needs no Electron, WebView2 or .NET runtime. Keep shared scripts/bridge identical across the three apps and product scenes/configuration separate. Do not use electron-builder's NSIS or NSIS-portable targets. The summary homepage/settings drawer expose scope, destination and desktop/Start menu shortcuts. Cancel installation is a filled red button; launch occurs only on Open after success. Cancelled upgrades restore previous program files and registration. Inno's uninstall log preserves unrelated files and user data. Run `test.ps1` and `test-custom.ps1`; installer QA uses private registration, directories, shortcuts and mutexes and disables app launch against daily data.


## 安装包与自动升级

统一入口为 `pwsh -File scripts/deliver.ps1`，仅出包时显式传 `-PackageOnly`。功能/UI修改验证通过后默认交付并升级本机已有日常安装；首次安装仍需用户明确发起。先等待现有任务、正常退出并验证旧版恢复资料，不能强杀。升级后核对真实安装并恢复此前运行/托盘/关闭状态。

用户可见的 `installers/` 只放最新安装必需文件，文件名为 `<Product>-<version>-windows-x64-setup.exe`。校验、构建记录、准确源码快照、候选载荷和回退材料放 `.packaging/`；默认不产生公开便携包、源码ZIP或安装器旁车文件。保持当前版及上一实际可用版；无本机安装时以上一已验证交付版为基准。新包及适用的日常升级验证成功后才按归属清单清理更早产物，未知文件、其他目标和用户资料保留。不能直接清空 dist/build/release。

共享的 `cinna-*`、`deliver.ps1`、`complete-delivery.ps1`、`verify-delivery.ps1`、`verify-rollback.ps1`、发布脚本和 Inno 公共文件以三仓镜像维护，修改时核对一致性。涉及产物整理运行共用 Node 测试；涉及升级/安装器变更运行隔离安装与恢复检查。部署到日常安装前，真实旧/新程序在合成数据上的读写回退检查必须通过。安装器事务取消恢复不等同安装完成后的安全降级；未证明数据安全时停止并报告。

线上发布沿用当前任务授权，默认只上传安装必需文件，保留每个目标的最新版与上一已验证发布版；不删除Git标签/历史，也不删除仍承载其他平台或未知资产的整条Release。交互安装器的“打开应用”仍由用户点击，自动升级的状态恢复由外层交付流程负责。详见 `docs/packaging.md`。
