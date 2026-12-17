using System.Net;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace Mebliarnyk;

internal sealed record AvailableUpdate(Version Version, string Tag, string Notes, long Size, string Hash);

internal sealed class ReleaseUpdates(HttpClient http)
{
    internal const string Latest = "https://api.github.com/repos/HeeIlI/mebliarnyk/releases/latest";
    internal const string Downloads = "https://github.com/HeeIlI/mebliarnyk/releases/download";
    const long MaxAssetSize = 128 * 1024 * 1024;
    const string AssetName = "Mebliarnyk.exe";

    sealed record Release([property: JsonPropertyName("tag_name")] string? Tag,
        string? Body, bool Draft, bool Prerelease, Asset?[]? Assets);
    sealed record Asset(string? Name, string? State, long Size, string? Digest);
    static readonly JsonSerializerOptions jsonOptions = new(JsonSerializerDefaults.Web);

    public static HttpClient CreateClient(HttpMessageHandler? handler = null)
    {
        var client = new HttpClient(handler ?? new HttpClientHandler { AllowAutoRedirect = false })
        {
            MaxResponseContentBufferSize = 1024 * 1024,
            Timeout = TimeSpan.FromSeconds(20)
        };
        client.DefaultRequestHeaders.UserAgent.ParseAdd("Mebliarnyk-Windows");
        return client;
    }

    public async Task<AvailableUpdate?> Check(CancellationToken token)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, Latest);
        request.Headers.Accept.ParseAdd("application/vnd.github+json");
        request.Headers.Add("X-GitHub-Api-Version", "2026-03-10");
        using var response = await http.SendAsync(request, token);
        if (response.StatusCode == HttpStatusCode.NotFound) return null;
        response.EnsureSuccessStatusCode();
        var installed = typeof(ReleaseUpdates).Assembly.GetName().Version ?? new Version(0, 0, 0);
        var current = new Version(installed.Major, installed.Minor, Math.Max(0, installed.Build));
        var release = JsonSerializer.Deserialize<Release>(await response.Content.ReadAsStringAsync(token), jsonOptions);
        if (release?.Tag is not { } tag || release.Draft || release.Prerelease
            || tag.Length > 64 || !Regex.IsMatch(tag, @"\Av[0-9]+\.[0-9]+\.[0-9]+(?:-[a-z][a-z0-9]*(?:-[a-z0-9]+)*)?\z")) return null;
        var numericTag = tag.Split('-', 2)[0][1..];
        if (!Version.TryParse(numericTag, out var version) || numericTag != version.ToString() || version <= current) return null;
        var file = release.Assets?.FirstOrDefault(item => item is { Name: AssetName, State: "uploaded" });
        if (file is not { Size: > 0 and <= MaxAssetSize, Digest: { Length: 71 } digest }
            || !digest.StartsWith("sha256:", StringComparison.Ordinal)
            || !digest[7..].All(Uri.IsHexDigit)) return null;
        var notes = release.Body?.Trim() ?? "";
        return new(version, tag, notes[..Math.Min(notes.Length, 2400)], file.Size, digest[7..]);
    }

    public async Task Download(AvailableUpdate update, string destination, CancellationToken token)
    {
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(token);
        deadline.CancelAfter(TimeSpan.FromMinutes(5));
        var url = new Uri($"{Downloads}/{update.Tag}/{AssetName}");
        for (var redirects = 0; redirects < 4; redirects++)
        {
            using var response = await http.GetAsync(url, HttpCompletionOption.ResponseHeadersRead, deadline.Token);
            if ((int)response.StatusCode is 301 or 302 or 303 or 307 or 308)
            {
                if (response.Headers.Location is not { IsAbsoluteUri: true } next
                    || next.Scheme != Uri.UriSchemeHttps || !next.IsDefaultPort || next.UserInfo.Length != 0
                    || next.Host is not ("release-assets.githubusercontent.com" or "objects.githubusercontent.com"
                        or "github-releases.githubusercontent.com")) throw new IOException("Unexpected update download host");
                url = next;
                continue;
            }
            response.EnsureSuccessStatusCode();
            await using var input = await response.Content.ReadAsStreamAsync(deadline.Token);
            await using var output = new FileStream(destination, FileMode.CreateNew, FileAccess.Write, FileShare.None);
            using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
            var buffer = new byte[65536];
            long size = 0;
            int read;
            while ((read = await input.ReadAsync(buffer, deadline.Token)) > 0)
            {
                size += read;
                if (size > update.Size) throw new IOException("Update exceeded its declared length");
                hash.AppendData(buffer, 0, read);
                await output.WriteAsync(buffer.AsMemory(0, read), deadline.Token);
            }
            if (size != update.Size || !Convert.ToHexString(hash.GetHashAndReset()).Equals(update.Hash, StringComparison.OrdinalIgnoreCase))
                throw new IOException("Update integrity check failed");
            return;
        }
        throw new IOException("Too many update redirects");
    }
}
