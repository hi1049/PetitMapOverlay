using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

namespace PetitOverlay
{
    // A single-page, loopback-only HTTP/1.1 endpoint. No file server, cookies,
    // CORS, or client-supplied filesystem paths. Each connection has one request.
    internal sealed class LocalBridge : IDisposable
    {
        const int MaxHeaders = 16 * 1024, MaxFrame = 20 * 1024 * 1024;
        const int MaxClients = 12, MaxFrames = 2;
        readonly TcpListener listener;
        readonly HashSet<TcpClient> clients = new HashSet<TcpClient>();
        readonly Func<string, byte[], string, string> handler;
        volatile Page page;
        readonly string host, origin, prefix;
        volatile bool stopping;
        int frames;

        public string Url { get; private set; }

        // A customized Windows ephemeral range may contain browser-blocked
        // ports (e.g. 6665). Bind directly in the dynamic/private range and
        // keep the successful socket open so there is no check/bind race.
        static TcpListener StartLoopback()
        {
            var choices = new byte[48];
            using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(choices);
            for (int i = 0; ; i += 2)
            {
                int port = 49152 + (BitConverter.ToUInt16(choices, i) & 0x3fff);
                var socket = new TcpListener(IPAddress.Loopback, port);
                try
                {
                    socket.ExclusiveAddressUse = true;
                    socket.Start(MaxClients);
                    return socket;
                }
                catch (SocketException ex)
                {
                    socket.Stop();
                    if (i + 2 >= choices.Length || (ex.SocketErrorCode != SocketError.AddressAlreadyInUse &&
                        ex.SocketErrorCode != SocketError.AccessDenied)) throw;
                }
            }
        }

        // Handler runs on a pool thread. It returns JSON for the browser, e.g.
        // {"ok":false,"error":"..."} for a user-facing application error.
        // An unexpected exception yields HTTP 500 with no native error detail.
        public LocalBridge(string html, Func<string, byte[], string, string> handler)
        {
            if (handler == null) throw new ArgumentNullException("handler");
            this.handler = handler;
            SetPage(html);
            var token = new byte[16];
            using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(token);
            prefix = "/" + BitConverter.ToString(token).Replace("-", "").ToLowerInvariant() + "/";
            listener = StartLoopback();
            try
            {
                int port = ((IPEndPoint)listener.LocalEndpoint).Port;
                host = "127.0.0.1:" + port.ToString(CultureInfo.InvariantCulture);
                origin = "http://" + host;
                Url = origin + prefix;
                new Thread(Accept) { IsBackground = true, Name = "PetitOverlay loopback" }.Start();
            }
            catch { listener.Stop(); throw; }
        }

        // Compute the script policy over the final host page. The embedded HTML
        // has a separate standalone policy, and enabling the bridge changes
        // both the startup preferences and the app script. Keep headers paired
        // with their matching body even if preferences change during a GET.
        sealed class Page
        {
            internal readonly byte[] Body;
            internal readonly string Scripts;

            internal Page(string html)
            {
                html = Regex.Replace(html, @"<meta\b[^>]*\bhttp-equiv\s*=\s*['""]Content-Security-Policy['""][^>]*>",
                    "", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
                html = html.Replace("<meta name=\"referrer\" content=\"same-origin\">",
                    "<meta name=\"referrer\" content=\"no-referrer\">");
                Body = Encoding.UTF8.GetBytes(html);
                var hashes = new List<string>();
                using (var sha = SHA256.Create())
                {
                    // build.ps1 emits plain inline <script> blocks. Browsers
                    // normalize HTML line endings before verifying CSP hashes.
                    foreach (Match match in Regex.Matches(html, @"<script>(.*?)</script>", RegexOptions.Singleline))
                    {
                        string js = match.Groups[1].Value.Replace("\r\n", "\n").Replace('\r', '\n');
                        byte[] hash = sha.ComputeHash(Encoding.UTF8.GetBytes(js));
                        hashes.Add("'sha256-" + Convert.ToBase64String(hash) + "'");
                    }
                }
                if (hashes.Count == 0) throw new InvalidDataException("Missing embedded scripts.");
                Scripts = string.Join(" ", hashes);
            }
        }

        internal void SetPage(string html)
        {
            page = new Page(html);
        }

        void Accept()
        {
            while (!stopping)
            {
                TcpClient client;
                try { client = listener.AcceptTcpClient(); }
                catch (ObjectDisposedException) { return; }
                catch (InvalidOperationException) { return; }
                catch (SocketException) { if (!stopping) Thread.Sleep(50); continue; }
                lock (clients)
                {
                    if (stopping || clients.Count >= MaxClients) { client.Close(); continue; }
                    clients.Add(client);
                }
                if (!ThreadPool.QueueUserWorkItem(Serve, client)) Release(client);
            }
        }

        void Release(TcpClient client)
        {
            lock (clients) clients.Remove(client);
            client.Close();
        }

        void Serve(object item)
        {
            var client = (TcpClient)item;
            try
            {
                NetworkStream stream;
                // Dispose may have closed a connection still in the work queue.
                lock (clients)
                {
                    if (stopping) return;
                    client.NoDelay = true;
                    client.SendTimeout = 5000;
                    stream = client.GetStream();
                }
                Request(stream);
            }
            catch (IOException) { } // Disconnected, timed out, or closing.
            catch (SocketException) { }
            catch (InvalidOperationException) { }
            finally { Release(client); }
        }

        // A total read deadline prevents a peer keeping a pool thread alive by
        // sending one character just before each socket timeout.
        static int Read(NetworkStream stream, byte[] buffer, int start, Stopwatch timer, int deadline)
        {
            long left = deadline - timer.ElapsedMilliseconds;
            if (left <= 0) return 0;
            stream.ReadTimeout = (int)left;
            return stream.Read(buffer, start, buffer.Length - start);
        }

        void Request(NetworkStream stream)
        {
            var timer = Stopwatch.StartNew();
            var buf = new byte[MaxHeaders];
            int buffered = 0, end = -1;
            while (end < 0)
            {
                if (buffered == buf.Length) { Fail(stream, "431 Request Header Fields Too Large"); return; }
                int got = Read(stream, buf, buffered, timer, 5000);
                if (got == 0) return;
                int scan = Math.Max(0, buffered - 3);
                buffered += got;
                for (int i = scan; i <= buffered - 4; i++)
                {
                    if (buf[i] == 13 && buf[i+1] == 10 && buf[i+2] == 13 && buf[i+3] == 10)
                    { end = i + 4; break; }
                }
            }
            string[] lines = Encoding.ASCII.GetString(buf, 0, end - 4)
                .Split(new[] { "\r\n" }, StringSplitOptions.None);
            string[] request = lines[0].Split(' ');
            if (request.Length != 3 || request[2] != "HTTP/1.1")
            { Fail(stream, "400 Bad Request"); return; }
            var fields = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            for (int i = 1; i < lines.Length; ++i)
            {
                string line = lines[i];
                int sep = line.IndexOf(':');
                if (sep < 1 || line.IndexOfAny(new[] { '\r', '\n', '\0' }) >= 0)
                { Fail(stream, "400 Bad Request"); return; }
                string key = line.Substring(0, sep);
                if (key.IndexOfAny(new[] { ' ', '\t' }) >= 0 || fields.ContainsKey(key))
                { Fail(stream, "400 Bad Request"); return; }
                fields.Add(key, line.Substring(sep + 1).Trim(' ', '\t'));
            }
            string target, caller, site;
            fields.TryGetValue("Origin", out caller);
            fields.TryGetValue("Sec-Fetch-Site", out site);
            bool get = request[0] == "GET";
            if (!fields.TryGetValue("Host", out target) || target != host ||
                (caller != null && caller != origin) || (!get && caller != origin) ||
                (site != null && site != "same-origin" && !(get && site == "none")))
            { Fail(stream, "403 Forbidden"); return; }
            if (fields.ContainsKey("Transfer-Encoding") || fields.ContainsKey("Expect"))
            { Fail(stream, "400 Bad Request"); return; }
            int length = 0;
            string value;
            if (fields.TryGetValue("Content-Length", out value) &&
                !int.TryParse(value, NumberStyles.None, CultureInfo.InvariantCulture, out length))
            { Fail(stream, "400 Bad Request"); return; }
            if (get && request[1] == prefix && length == 0)
            {
                Page current = page;
                Reply(stream, "200 OK", "text/html", current.Body, current.Scripts);
                return;
            }
            if (request[0] != "POST" || !request[1].StartsWith(prefix, StringComparison.Ordinal))
            { Fail(stream, "404 Not Found"); return; }
            string route = request[1].Substring(prefix.Length);
            int max;
            switch (route)
            {
                case "state": max = 0; break;
                case "cmd": max = 240; break;
                case "labels": max = 65541; break;
                case "frame": max = MaxFrame; break;
                default: Fail(stream, "404 Not Found"); return;
            }
            if (length > max) { Fail(stream, "413 Payload Too Large"); return; }
            if ((max > 0 && length == 0) || buffered - end > length)
            { Fail(stream, "400 Bad Request"); return; }
            bool frame = route == "frame";
            if (frame && Interlocked.Increment(ref frames) > MaxFrames)
            {
                Interlocked.Decrement(ref frames);
                Fail(stream, "503 Service Unavailable");
                return;
            }
            try
            {
                var body = new byte[length];
                int pos = buffered - end;
                Buffer.BlockCopy(buf, end, body, 0, pos);
                while (pos < body.Length)
                {
                    int got = Read(stream, body, pos, timer, 15000);
                    if (got == 0) return;
                    pos += got;
                }
                if (route == "cmd")
                    foreach (byte ch in body)
                        if (ch < 32 || ch > 126) { Fail(stream, "400 Bad Request"); return; }
                // The receiver validates decoded dimensions and the PNG itself.
                if (frame && (length < 8 || body[0] != 137 || body[1] != 80 || body[2] != 78 ||
                    body[3] != 71 || body[4] != 13 || body[5] != 10 || body[6] != 26 || body[7] != 10))
                { Fail(stream, "400 Bad Request"); return; }
                if (stopping) return;
                string result;
                string tab;
                fields.TryGetValue("X-Petit-Tab", out tab);
                try { result = handler(route, body, tab); }
                catch (Exception) { Fail(stream, "500 Internal Server Error"); return; }
                Reply(stream, "200 OK", "application/json", Encoding.UTF8.GetBytes(result ?? "{}"));
            }
            finally { if (frame) Interlocked.Decrement(ref frames); }
        }

        static void Fail(NetworkStream stream, string status)
        {
            Reply(stream, status, "application/json",
                Encoding.UTF8.GetBytes("{\"ok\":false,\"error\":\"" + status + "\"}"));
        }

        static void Reply(NetworkStream stream, string status, string type, byte[] data, string scripts = "'none'")
        {
            string header = "HTTP/1.1 " + status + "\r\nContent-Type: " + type + "; charset=utf-8\r\n" +
                "Content-Length: " + data.Length.ToString(CultureInfo.InvariantCulture) + "\r\n" +
                "Connection: close\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\n" +
                "X-Content-Type-Options: nosniff\r\nX-Frame-Options: DENY\r\n" +
                "Cross-Origin-Resource-Policy: same-origin\r\n" +
                "Content-Security-Policy: default-src 'self'; script-src " + scripts + "; " +
                "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; " +
                "worker-src blob: 'self'; connect-src 'self' https://api.github.com/repos/hi1049/PetitMapOverlay/releases/latest; " +
                "frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'\r\n\r\n";
            byte[] bytes = Encoding.ASCII.GetBytes(header);
            stream.Write(bytes, 0, bytes.Length);
            stream.Write(data, 0, data.Length);
        }

        public void Dispose()
        {
            lock (clients)
            {
                if (stopping) return;
                stopping = true;
                listener.Stop();
                foreach (TcpClient client in clients) client.Close();
                clients.Clear();
            }
        }
    }
}
