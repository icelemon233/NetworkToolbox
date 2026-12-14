using System.Collections.Concurrent;
using System.Diagnostics;
using System.IO.Pipes;
using System.Security.Principal;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.Diagnostics.Tracing.Parsers;
using Microsoft.Diagnostics.Tracing.Session;

namespace NetworkToolbox;

public static class AdminBroker
{
    public static bool IsAdmin()
    {
        using WindowsIdentity id = WindowsIdentity.GetCurrent();
        return new WindowsPrincipal(id).IsInRole(WindowsBuiltInRole.Administrator);
    }
    static Process Launch(string pipe, LocalStore store)
    {
        ProcessStartInfo info = new(Environment.ProcessPath ?? throw new Exception("无法定位本机服务程序"))
        {
            UseShellExecute = true,
            Verb = "runas",
            WindowStyle = ProcessWindowStyle.Hidden
        };
        if (Path.GetFileNameWithoutExtension(info.FileName).Equals("dotnet", StringComparison.OrdinalIgnoreCase)) info.ArgumentList.Add(Environment.GetCommandLineArgs()[0]);
        info.ArgumentList.Add("--elevated");
        info.ArgumentList.Add(pipe);
        info.ArgumentList.Add("--data-dir");
        info.ArgumentList.Add(store.Root);
        try
        {
            return Process.Start(info) ?? throw new Exception("管理员操作未启动");
        }
        catch (System.ComponentModel.Win32Exception ex) when (ex.NativeErrorCode == 1223) { throw new Exception("已取消管理员授权，未更改设置"); }
    }
    public static async Task<JsonNode> Call(LocalStore store, string method, JsonObject p)
    {
        if (IsAdmin())
            return JsonSerializer.SerializeToNode(await Execute(method, p, store), JsonDefaults.Options)!;
        return await Request(store, method, p, null, CancellationToken.None);
    }

    public static async Task<object> Traffic(LocalStore store, Job job, Action<object> sample) =>
        await Request(store, "traffic", new(), sample, job.Cancellation.Token);

    static async Task<JsonNode> Request(LocalStore store, string method, JsonObject parameters,
        Action<object>? sample, CancellationToken stop)
    {
        stop.ThrowIfCancellationRequested();
        string name = AdminPipe.NewName();
        using var server = AdminPipe.Create(name);
        using Process child = Launch(name, store);
        using var startup = CancellationTokenSource.CreateLinkedTokenSource(stop);
        startup.CancelAfter(TimeSpan.FromSeconds(sample is null ? 120 : 90));
        Task exited = child.WaitForExitAsync();
        try
        {
            Task connected = server.WaitForConnectionAsync(startup.Token);
            if (await Task.WhenAny(connected, exited) == exited && !connected.IsCompleted)
            {
                await startup.CancelAsync();
                try { await connected; } catch (OperationCanceledException) { }
                stop.ThrowIfCancellationRequested();
                throw new IOException("管理员进程已退出。");
            }
            await connected;
            return await AdminPipe.Exchange(server, child.Id, method, parameters, sample, startup.Token, stop);
        }
        catch (OperationCanceledException ex) when (!stop.IsCancellationRequested)
        {
            throw new TimeoutException(sample is null
                ? "管理员操作超时，请先检查操作结果。"
                : "等待流量监测启动超时，请重新启动监测。", ex);
        }
        catch (IOException ex)
        {
            stop.ThrowIfCancellationRequested();
            throw new InvalidOperationException(sample is null
                ? "管理员进程连接中断，请先检查操作结果。"
                : "流量监测连接中断，请重新启动监测。", ex);
        }
        finally
        {
            // Closing the server tells a streaming worker to stop its ETW session.
            server.Dispose();
            await Task.WhenAny(exited, Task.Delay(TimeSpan.FromSeconds(5)));
        }
    }

    public static async Task<int> RunWorker(string name, LocalStore store)
    {
        if (!IsAdmin()) return 1;
        try
        {
            using var client = await AdminPipe.Connect(name);
            using var reader = new StreamReader(client, Encoding.UTF8, leaveOpen: true);
            string? line = await reader.ReadLineAsync();
            if (line is null) return 0;
            try
            {
                if (line.Length > 1_000_000)
                    throw new InvalidDataException("请求过大");
                JsonObject request = JsonNode.Parse(line)!.AsObject();
                string method = request.Get("method", "")!;
                if (method == "traffic")
                {
                    await TrafficWorker(client);
                    return 0;
                }
                object result = await Execute(method, request["params"]?.AsObject() ?? new(), store);
                await AdminPipe.Write(client, new { result });
            }
            catch (Exception ex) when (client.IsConnected)
            {
                await AdminPipe.Write(client, new { error = ex.Message });
            }
            return 0;
        }
        catch (IOException) { return 1; }
        catch (TimeoutException) { return 1; }
        catch (UnauthorizedAccessException) { return 1; }
    }
    static async Task<object> Execute(string method, JsonObject p, LocalStore store) => method switch
    {
        "network.apply" => await ConfigurationService.Execute(p),
        "dns.flush" => await FlushDns(),
        "capture.start" => await CaptureService.ExecuteStart(store, p),
        "capture.stop" => await CaptureService.ExecuteStop(store, p),
        _ => throw new Exception("此管理员操作不受支持")
    };
    static async Task<object> FlushDns(){var r=await Shell.Run(Path.Combine(Environment.SystemDirectory,"ipconfig.exe"),["/flushdns"]);if(r.Code!=0)throw new Exception("清除 DNS 缓存失败："+r.Output+r.Error);return new{ok=true};}
    static async Task TrafficWorker(NamedPipeClientStream pipe)
    {
        using TraceEventSession session = new("NetworkToolbox-" + Guid.NewGuid().ToString("N"))
        {
            StopOnDispose = true
        };
        ConcurrentDictionary<int, (long Up, long Down)> counters = new();
        void Add(int pid, long size, bool up)
        {
            if (pid < 0 || size < 0)
                return;
            counters.AddOrUpdate(pid, up ? (size, 0) : (0, size), (_, v) => up ? (v.Up + size, v.Down) : (v.Up, v.Down + size));
        }
        // Reading Source starts this named session. The kernel provider must be enabled first.
        session.EnableKernelProvider(KernelTraceEventParser.Keywords.NetworkTCPIP);
        var source = session.Source;
        var kernel = source.Kernel;
        kernel.TcpIpSend += e => Add(e.ProcessID, e.size, true);
        kernel.TcpIpRecv += e => Add(e.ProcessID, e.size, false);
        kernel.UdpIpSend += e => Add(e.ProcessID, e.size, true);
        kernel.UdpIpRecv += e => Add(e.ProcessID, e.size, false);
        kernel.TcpIpSendIPV6 += e => Add(e.ProcessID, e.size, true);
        kernel.TcpIpRecvIPV6 += e => Add(e.ProcessID, e.size, false);
        kernel.UdpIpSendIPV6 += e => Add(e.ProcessID, e.size, true);
        kernel.UdpIpRecvIPV6 += e => Add(e.ProcessID, e.size, false);
        Task processing = Task.Run(() => source.Process());
        Stopwatch clock = Stopwatch.StartNew();
        try
        {
            while (pipe.IsConnected)
            {
                if (await Task.WhenAny(processing, Task.Delay(1000)) == processing)
                {
                    await processing;
                    throw new InvalidOperationException("Windows 流量采集已停止，请重新启动监测。");
                }
                double seconds = clock.Elapsed.TotalSeconds;
                clock.Restart();
                List<object> rows = [];
                foreach (var pid in counters.Keys)
                {
                    if (!counters.TryRemove(pid, out var n))
                        continue;
                    string name;
                    try
                    {
                        using Process process = Process.GetProcessById(pid);
                        name = process.ProcessName;
                    }
                    catch { name = pid == 0 ? "System" : "PID " + pid; }
                    rows.Add(new
                    {
                        pid,
                        process = name,
                        uploadBps = n.Up / seconds,
                        downloadBps = n.Down / seconds
                    });
                }
                await AdminPipe.Write(pipe, new
                {
                    sample = new
                    {
                        timestamp = DateTimeOffset.Now,
                        rows,
                        eventsLost = source.EventsLost,
                        source = "Windows ETW TCP/UDP"
                    }
                });
            }
        }
        finally
        {
            session.Stop();
            await processing.WaitAsync(TimeSpan.FromSeconds(3));
        }
    }
}
