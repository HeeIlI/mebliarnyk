using System.Diagnostics;
using System.Net;
using System.Security.Cryptography;
using System.Text.Json;

namespace Mebliarnyk;

// This handler is selected only by the isolated Windows verification command.
internal sealed class UpdateFixture(string folder, bool corrupt) : HttpMessageHandler
{
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
    {
        var path = Path.Combine(folder, "fixture.exe");
        var tag = "v" + FileVersionInfo.GetVersionInfo(path).ProductVersion?.Split('+')[0] + "-b";
        if (request.RequestUri?.AbsoluteUri == ReleaseUpdates.Latest)
        {
            using var input = File.OpenRead(path);
            var digest = Convert.ToHexString(await SHA256.HashDataAsync(input, token));
            return new(HttpStatusCode.OK) {
                Content = new StringContent(JsonSerializer.Serialize(new {
                    tag_name = tag,
                    body = "Перевірка збереження проєкту після оновлення.",
                    assets = new[] { new { name = "Mebliarnyk.exe", state = "uploaded", size = input.Length,
                        digest = "sha256:" + (corrupt ? new string('0', 64) : digest) } }
                }))
            };
        }
        const string redirect = "https://release-assets.githubusercontent.com/mebliarnyk-verification";
        if (request.RequestUri?.AbsoluteUri == $"{ReleaseUpdates.Downloads}/{tag}/Mebliarnyk.exe")
            return new(HttpStatusCode.Found) { Headers = { Location = new Uri(redirect) } };
        if (request.RequestUri?.AbsoluteUri == redirect)
            return new(HttpStatusCode.OK) { Content = new StreamContent(File.OpenRead(path)) };
        return new(HttpStatusCode.NotFound);
    }
}
