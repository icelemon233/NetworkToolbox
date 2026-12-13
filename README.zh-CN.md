<p align="center"><img src="./assets/icon-readme.png" alt="NetworkToolbox 图标" width="96"></p>

<h1 align="center">NetworkToolbox</h1>

<p align="center"><a href="./README.md">English</a> | 简体中文</p>

在 Windows 上分析 Wi-Fi、诊断连接并管理本机网络配置。

[下载 Windows 版](https://github.com/icelemon233/NetworkToolbox/releases/latest) · [从源码构建](./docs/development.md)

需要 Windows 11 x64，界面为简体中文。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/readme/overview-dark.png">
  <img src="./docs/readme/overview-light.png" alt="NetworkToolbox 首页，使用合成网络数据" width="960">
</picture>

*首页截图，使用合成网络数据。*

## 网络工具

- 查看 Wi-Fi 信道、信号强度和接入点广播的频宽。
- 运行 Ping、DNS、HTTP/TLS、端口与吞吐量测试。
- 发现局域网设备、查看进程连接并抓取数据包。
- 预览本机配置变更，保留受保护的恢复快照。
- 比较已保存的测量结果，导出 HTML 报告。

## 开始使用

1. 运行发布页 Assets 中的 Windows x64 安装程序，打开 **NetworkToolbox**。运行库随包提供，无需另外安装 Node.js 或 .NET。
2. 在首页选择网卡，点击「全部工具」或按 Ctrl+K 搜索 Ping、DNS、MTU 等功能。应用启动时读取本机网卡和 Wi-Fi 缓存，主动扫描和测试由你手动开始。
3. 查看或导出结果。修改网络配置时，先核对预览中的变更，再确认应用。

结束使用时，在设置中选择“退出应用”，或在托盘菜单选择“退出”。

## 权限与测量条件

附近 Wi-Fi 扫描可能需要 Windows 位置服务和桌面应用位置权限。需要管理员权限的配置操作会按需请求授权。Windows 安装包尚未签名。

Wi-Fi 信道建议比较可见网络的重叠情况，无法测量完整无线频谱噪声。接入点占用率来自其广播，缺失的频宽保持未知。单次 Ping 超时或路由追踪中某跳没有响应，都不足以确定连接异常的原因。

小米路由器管理适配 AX3000T / RD03 / CN 固件 1.0.84。登录与写入经过协议测试夹具验证，真实设备上的登录和修改仍需验证。详见[路由器兼容说明](./docs/router-adapter.md)和[验证范围](./docs/validation.md)。

## 数据与连接

历史和报告会移除常见凭据、Cookie 与 URL 查询参数，仍可能包含网络名称和设备地址。抓包文件保留实际通信数据，分享导出文件前请检查内容。已保存的路由器凭据与配置快照使用 Windows 当前用户保护。

外网测速使用 Cloudflare，公网 IP 查询使用 ipify，均在你选择对应工具后发起。设备厂商查询使用随包提供的离线数据库。局域网测速需要另一台电脑运行 NetworkToolbox，使用应用自身的协议。
