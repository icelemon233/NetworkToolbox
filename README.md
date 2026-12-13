<p align="center"><img src="./assets/icon-readme.png" alt="NetworkToolbox icon" width="96"></p>

<h1 align="center">NetworkToolbox</h1>

<p align="center">English | <a href="./README.zh-CN.md">简体中文</a></p>

Inspect Wi-Fi, diagnose connections and manage local network settings on Windows.

[Download for Windows](https://github.com/icelemon233/NetworkToolbox/releases/latest) · [Build from source](./docs/development.md)

Requires Windows 11 x64. The interface is in Simplified Chinese.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/readme/overview-dark.png">
  <img src="./docs/readme/overview-light.png" alt="NetworkToolbox home with synthetic network data" width="960">
</picture>

*Home screen with synthetic network data.*

## Network tools

- Inspect Wi-Fi channels, signal strength and advertised bandwidth.
- Run Ping, DNS, HTTP/TLS, port and throughput tests.
- Discover local devices, inspect process connections and capture packets.
- Preview local configuration changes and keep protected rollback snapshots.
- Compare saved measurements and export HTML reports.

## Get started

1. Run the Windows x64 installer from the release assets and open **NetworkToolbox**. The package includes its runtimes, so Node.js and a separate .NET installation are unnecessary.
2. Select the adapter on the home screen. Use **全部工具** or Ctrl+K to search by task or abbreviation, such as Ping, DNS or MTU. Check the target before starting a test. NetworkToolbox reads local interfaces and cached Wi-Fi information on startup.
3. Review or export the results. For configuration changes, inspect the proposed changes before applying them.

To stop the app, choose **退出应用** (Exit app) in Settings or **退出** (Exit) in the tray menu.

## Permissions and measurements

Nearby Wi-Fi scans may require Windows location services and desktop-app location permission. Privileged configuration operations request administrator authorization when needed. The Windows package is unsigned.

Wi-Fi channel suggestions compare overlap between visible networks. They do not measure full-spectrum noise. Access-point utilization comes from the access point's broadcast, and missing bandwidth stays unknown. A Ping timeout or an unanswered traceroute hop alone does not establish the cause of a connection problem.

Xiaomi router management targets AX3000T / RD03 / CN firmware 1.0.84. Login and write operations have been checked against protocol fixtures, while real-device login and writes still need verification. See [router compatibility](./docs/router-adapter.md) and the [validation scope](./docs/validation.md).

## Data and connections

History and reports remove common credentials, cookies and URL query values, but may still contain network names and device addresses. Packet captures retain actual traffic. Review exported files before sharing them. Saved router credentials and configuration snapshots use Windows current-user protection.

Internet throughput tests use Cloudflare, and public-IP lookup uses ipify. These requests start when you choose the corresponding tool. Device-vendor lookup uses a bundled offline database. LAN throughput tests require NetworkToolbox on the other computer and use its own protocol.
