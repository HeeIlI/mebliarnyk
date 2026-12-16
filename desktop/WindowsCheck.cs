using Microsoft.Web.WebView2.Core;
using System.Text.Json;

namespace Mebliarnyk;

// Exercises the actual release window. No development hooks or alternate build.
internal sealed class WindowsCheck(CoreWebView2 web, string log)
{
    async Task Wait(string expression, string step)
    {
        for (int i = 0; i < 150; ++i)
        {
            if (await web.ExecuteScriptAsync("Boolean(" + expression + ")") == "true")
            {
                File.AppendAllText(log, step + Environment.NewLine);
                return;
            }
            await Task.Delay(100);
        }
        var body = await web.ExecuteScriptAsync("document.body?.innerText.slice(0,1500)");
        throw new Exception($"Timeout: {step}. UI: {body}");
    }

    async Task Click(string label)
    {
        string button = $"document.querySelector('button[aria-label=\"{label}\"]')";
        await Wait(button, label);
        await web.ExecuteScriptAsync(button + ".click()");
    }

    public async Task Run(bool restore)
    {
        await Wait("document.querySelector('[data-testid=editor2d] canvas')?.width > 100", "2D");
        await Wait("document.querySelector('[role=status]')?.textContent.includes('Збережено')", "IndexedDB");
        await Wait("!('__mebliarnyk' in window)", "No test hook");
        if (restore)
        {
            await Wait("document.querySelector('.status')?.innerText.includes('1 предмет') && document.body.innerText.includes('Кімната 1')", "Room and sofa restored after process exit");
            await Click("2D + 3D");
            await Wait("document.querySelector('[data-testid=scene3d] canvas')?.width || document.body.innerText.includes('3D недоступне')", "3D slot");
            await web.ExecuteScriptAsync("document.querySelector('.tabs button:last-child').click()");
            await Wait("document.querySelector('.catalog article')?.innerText.includes('BILLY')", "Embedded catalog");
            await Wait("document.querySelector('[data-testid=scene3d] canvas[data-engine]') || document.querySelector('.scene-error')", "Renderer or fallback");
            var scene = await web.ExecuteScriptAsync("document.querySelector('[data-testid=scene3d] canvas')?.dataset.engine ?? 'fallback'");
            File.AppendAllText(log, scene + Environment.NewLine);
            await Task.Delay(500);
            using var capture = File.Create(Path.Combine(Path.GetDirectoryName(log)!, "window.png"));
            await web.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, capture);
            return;
        }
        await web.ExecuteScriptAsync("document.querySelector('.tools button:last-child').click()");
        await Wait("!document.querySelector('.plan-start')", "Room tool");
        var box = JsonDocument.Parse(await web.ExecuteScriptAsync("document.querySelector('[data-testid=editor2d]').getBoundingClientRect().toJSON()")).RootElement;
        foreach (var (kind, portion) in new[] { ("mousePressed", 0.2), ("mouseMoved", 0.8), ("mouseReleased", 0.8) })
        {
            var mouse = new {
                type = kind, button = "left", buttons = kind == "mouseReleased" ? 0 : 1, clickCount = 1,
                x = box.GetProperty("left").GetDouble() + box.GetProperty("width").GetDouble() * portion,
                y = box.GetProperty("top").GetDouble() + box.GetProperty("height").GetDouble() * portion
            };
            await web.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent", JsonSerializer.Serialize(mouse));
        }
        await Wait("document.body.innerText.includes('Кімната 1')", "Draw via native pointer");
        await Click("Диван");
        await Wait("document.querySelector('input[aria-label=\"Ширина, см\"]')?.value === '220'", "Sofa added");
        await Click("Експорт");
        await Wait("document.querySelector('.status')?.innerText.includes('1 предмет')", "Check status");
    }
}
