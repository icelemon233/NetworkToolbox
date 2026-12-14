using System.IO.Pipes;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Text;
using System.Text.Json.Nodes;

namespace NetworkToolbox;

internal static class AdminPipeTests
{
    // Exercise the actual Windows channel without elevating or changing network settings.
    internal static async Task Run()
    {
        using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(10));
        CancellationToken token = deadline.Token;
        async Task WithPair(Func<NamedPipeServerStream, NamedPipeClientStream, Task> test)
        {
            string name = AdminPipe.NewName();
            using var server = AdminPipe.Create(name);
            var connected = server.WaitForConnectionAsync(token);
            using var client = await AdminPipe.Connect(name).WaitAsync(token);
            await connected;
            await test(server, client).WaitAsync(token);
        }

        async Task Expect<T>(Func<Task> operation) where T : Exception
        {
            try { await operation(); }
            catch (T) { return; }
            throw new Exception("Expected " + typeof(T).Name);
        }

        async Task Request(NamedPipeClientStream client, string expectedMethod)
        {
            using var reader = new StreamReader(client, Encoding.UTF8, leaveOpen: true);
            var request = JsonNode.Parse((await reader.ReadLineAsync(token))!);
            if (request?["method"]?.ToString() != expectedMethod || request["params"] is not JsonObject)
                throw new Exception("Incorrect administrative request.");
        }

        await Expect<UnauthorizedAccessException>(() => AdminPipe.Connect("NetworkToolbox-invalid"));
        string wrongParent = $"NetworkToolbox-{Environment.ProcessId + 1}-{Guid.NewGuid():N}";
        using (var server = AdminPipe.Create(wrongParent))
        {
            var connected = server.WaitForConnectionAsync(token);
            await Expect<UnauthorizedAccessException>(() => AdminPipe.Connect(wrongParent).WaitAsync(token));
            await connected;
        }
        await WithPair(async (server, client) =>
        {
            using var user = WindowsIdentity.GetCurrent();
            var rules = server.GetAccessControl().GetAccessRules(true, true, typeof(SecurityIdentifier));
            if (rules.Count != 1 || rules[0] is not PipeAccessRule rule ||
                !rule.IdentityReference.Equals(user.User) || rule.AccessControlType != AccessControlType.Allow)
                throw new Exception("The admin pipe must only grant access to the initiating user.");
            await Expect<UnauthorizedAccessException>(() =>
                AdminPipe.Exchange(server, Environment.ProcessId + 1, "test", new(), null, token, token));

            var result = AdminPipe.Exchange(server, Environment.ProcessId, "test", new(), null, token, token);
            await Request(client, "test");
            await AdminPipe.Write(client, new { result = new { ok = true } }, token);
            if ((await result)["ok"]?.GetValue<bool>() != true) throw new Exception("Missing one-shot result.");
        });
        await WithPair(async (server, client) =>
        {
            using var startup = CancellationTokenSource.CreateLinkedTokenSource(token);
            using var stop = CancellationTokenSource.CreateLinkedTokenSource(token);
            var samples = new List<int>();
            void OnSample(object data)
            {
                samples.Add(((JsonNode)data)["sequence"]!.GetValue<int>());
                if (samples.Count == 1) startup.Cancel();
                if (samples.Count == 2) stop.Cancel();
            }
            var stream = AdminPipe.Exchange(server, Environment.ProcessId, "traffic", new(), OnSample, startup.Token, stop.Token);
            await Request(client, "traffic");
            await AdminPipe.Write(client, new { sample = new { sequence = 1 } }, token);
            await AdminPipe.Write(client, new { sample = new { sequence = 2 } }, token);
            await Expect<OperationCanceledException>(() => stream);
            if (!samples.SequenceEqual([1, 2])) throw new Exception("Traffic samples lost before cancellation.");
        });
        await WithPair(async (server, client) =>
        {
            var stream = AdminPipe.Exchange(server, Environment.ProcessId, "traffic", new(), _ => { }, token, token);
            await Request(client, "traffic");
            await AdminPipe.Write(client, new { error = "测试采集失败" }, token);
            client.Dispose();
            try { await stream; }
            catch (InvalidOperationException ex) when (ex.Message == "测试采集失败") { return; }
            throw new Exception("Worker failure masked by pipe cleanup.");
        });
        await WithPair(async (server, client) =>
        {
            var stream = AdminPipe.Exchange(server, Environment.ProcessId, "traffic", new(), _ => { }, token, token);
            await Request(client, "traffic");
            client.Dispose();
            await Expect<IOException>(() => stream);
        });
        await WithPair(async (server, client) =>
        {
            using var stop = CancellationTokenSource.CreateLinkedTokenSource(token);
            var pending = AdminPipe.Exchange(server, Environment.ProcessId, "traffic", new(), _ => { }, stop.Token, stop.Token);
            await Request(client, "traffic");
            stop.Cancel();
            await Expect<OperationCanceledException>(() => pending);
        });
    }
}
