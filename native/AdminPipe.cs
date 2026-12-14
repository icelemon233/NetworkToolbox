using System.IO.Pipes;
using System.Runtime.InteropServices;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.Win32.SafeHandles;

namespace NetworkToolbox;

internal static class AdminPipe
{
    const string Prefix = "NetworkToolbox-";

    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool GetNamedPipeClientProcessId(SafePipeHandle pipe, out uint pid);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool GetNamedPipeServerProcessId(SafePipeHandle pipe, out uint pid);

    internal static string NewName() => $"{Prefix}{Environment.ProcessId}-{Guid.NewGuid():N}";

    static SecurityIdentifier CurrentUser()
    {
        using var identity = WindowsIdentity.GetCurrent();
        return identity.User ?? throw new UnauthorizedAccessException("无法确认当前 Windows 用户。");
    }

    internal static NamedPipeServerStream Create(string name)
    {
        // On Windows CurrentUserOnly also checks elevation. A split token may
        // have Administrators as its default owner, but the user SID is stable.
        SecurityIdentifier user = CurrentUser();
        var security = new PipeSecurity();
        security.SetOwner(user);
        security.SetAccessRuleProtection(true, false);
        security.AddAccessRule(new PipeAccessRule(user, PipeAccessRights.FullControl, AccessControlType.Allow));
        return NamedPipeServerStreamAcl.Create(name, PipeDirection.InOut, 1,
            PipeTransmissionMode.Byte, PipeOptions.Asynchronous, 0, 0, security);
    }

    internal static async Task<NamedPipeClientStream> Connect(string name)
    {
        string[] parts = name.Split('-');
        if (parts.Length != 3 || !name.StartsWith(Prefix, StringComparison.Ordinal) ||
            !uint.TryParse(parts[1], out uint parent) || parent == 0 || !Guid.TryParseExact(parts[2], "N", out _))
            throw new UnauthorizedAccessException("管理员请求标识无效。");

        var client = new NamedPipeClientStream(".", name, PipeDirection.InOut,
            PipeOptions.Asynchronous, TokenImpersonationLevel.Identification);
        try
        {
            await client.ConnectAsync(30000);
            if (!GetNamedPipeServerProcessId(client.SafePipeHandle, out uint pid) || pid != parent ||
                !CurrentUser().Equals(client.GetAccessControl().GetOwner(typeof(SecurityIdentifier))))
                throw new UnauthorizedAccessException("无法验证发起请求的用户或进程。");
            return client;
        }
        catch
        {
            client.Dispose();
            throw;
        }
    }

    internal static void VerifyClient(NamedPipeServerStream server, int expectedPid)
    {
        if (!GetNamedPipeClientProcessId(server.SafePipeHandle, out uint pid) || pid != expectedPid)
            throw new UnauthorizedAccessException("无法验证管理员进程，操作已停止。");
    }

    // A single UTF-8 write per frame avoids a second flush on a disconnected
    // pipe during cleanup, which would mask a worker error or user cancellation.
    internal static ValueTask Write(Stream pipe, object frame, CancellationToken token = default) =>
        pipe.WriteAsync(Encoding.UTF8.GetBytes(JsonSerializer.Serialize(frame, JsonDefaults.Options) + "\n"), token);

    internal static async Task<JsonNode> Exchange(NamedPipeServerStream server, int childPid,
        string method, JsonObject parameters, Action<object>? sample, CancellationToken startup, CancellationToken stop)
    {
        VerifyClient(server, childPid);
        await Write(server, new { method, @params = parameters }, startup);
        using var reader = new StreamReader(server, Encoding.UTF8, leaveOpen: true);
        var token = startup;
        while (true)
        {
            string? line = await reader.ReadLineAsync(token);
            token.ThrowIfCancellationRequested();
            if (line is null)
                throw new EndOfStreamException();
            if (JsonNode.Parse(line) is not JsonObject response)
                throw new InvalidDataException("管理员进程返回了无效数据。");
            if (response["error"] is { } error)
                throw new InvalidOperationException(error.ToString());
            if (sample is null)
                return response["result"] ?? throw new InvalidDataException("管理员操作未返回结果。");
            if (response["sample"] is not JsonObject data)
                throw new InvalidDataException("进程流量采样数据无效。");
            sample(data);
            token = stop;
        }
    }
}
