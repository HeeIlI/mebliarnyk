using Microsoft.Web.WebView2.Core;
using System.Text.Json;

namespace Mebliarnyk;

// Exercises the actual release window. No development hooks or alternate build.
internal sealed class WindowsCheck(CoreWebView2 web, string log)
{
    async Task Wait(string expression, string step, int attempts = 150)
    {
        for (int i = 0; i < attempts; ++i)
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

    public async Task RequestUpdate(bool corrupt)
    {
        const string button = "Array.from(document.querySelectorAll('.update-notice button')).find(b => b.textContent.trim() === 'Оновити зараз')";
        await Wait(button, "Update offer rendered");
        if (!corrupt)
        {
            await web.ExecuteScriptAsync("""
                const width = document.querySelector('input[aria-label="Ширина, см"]');
                width.focus();
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(width, '237');
                width.dispatchEvent(new Event('input', { bubbles: true }));
                """);
            await Wait("document.querySelector('input[aria-label=\"Ширина, см\"]')?.value === '237'", "Unsaved width entered");
        }
        await web.ExecuteScriptAsync(button + ".click()");
        if (corrupt) await Wait("document.querySelector('.update-notice [role=alert]')", "Incorrect SHA-256 rejected");
    }

    public async Task ExportAfterUpdate() => await Click("Експорт");

    async Task OpenExample()
    {
        async Task Press(string label)
        {
            string button = $"Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === '{label}')";
            await Wait(button, label);
            await web.ExecuteScriptAsync(button + ".click()");
        }

        // Only the isolated read-back profile may replace its throwaway project.
        await Click("2D");
        await Click("Будівництво");
        await Click("Новий проєкт");
        await Press("Створити");
        await Press("Відкрити приклад");
        await Press("Імпортувати");
        await Wait("""document.querySelector('[aria-label="Активний поверх"]')?.options.length === 2""", "Two-level example");
        await Click("2D + 3D");
        await web.ExecuteScriptAsync("void document.fonts.load('550 13px Inter').then(f => window.interReady = f.length > 0)");
        await Wait("window.interReady", "Embedded Inter");
    }

    public async Task Run(bool restore, bool example)
    {
        await Wait("document.querySelector('[data-testid=editor2d] canvas')?.width > 100", "2D");
        await Wait("document.querySelector('[role=status]')?.textContent.includes('Збережено')", "IndexedDB");
        await Wait("!('__mebliarnyk' in window)", "No test hook");
        if (restore)
        {
            await Wait("document.querySelector('.status')?.innerText.includes('1 предмет') && document.body.innerText.includes('Кімната 1')", "Room and sofa restored after process exit");
            await Click("2D + 3D");
            await Wait("document.querySelector('[data-testid=scene3d] canvas')?.width || document.body.innerText.includes('3D недоступне')", "3D slot");
            await Click("Каталог");
            await Wait("""
                Array.from(document.querySelectorAll('.catalog article')).some(card => {
                    const title = card.querySelector('h3');
                    const add = card.querySelector('button:enabled[aria-label^="Додати "]');
                    const visible = element => element?.checkVisibility({
                        checkOpacity: true,
                        checkVisibilityCSS: true
                    });
                    return visible(card) && visible(title) && title.textContent.trim() &&
                        visible(add) && add.textContent.trim() === 'Додати';
                })
                """, "Embedded catalog product with enabled Add button");
            await Click("Каталог");
            if (example) await OpenExample();
            await Wait("document.querySelector('[data-testid=scene3d] canvas[data-engine]') || document.querySelector('.scene-error')", "Renderer or fallback");
            var scene = await web.ExecuteScriptAsync("document.querySelector('[data-testid=scene3d] canvas')?.dataset.engine ?? 'fallback'");
            File.AppendAllText(log, scene + Environment.NewLine);
            await web.ExecuteScriptAsync("""
                {
                  const url = URL.createObjectURL(new Blob(['postMessage(true)'], { type: 'text/javascript' }));
                  const worker = new Worker(url);
                  worker.onmessage = ({ data }) => {
                    window.workerVerified = data;
                    worker.terminate();
                    URL.revokeObjectURL(url);
                  };
                }
                """);
            await Wait("window.workerVerified", "Blob worker");
            if (scene != "\"fallback\"")
            {
                await web.ExecuteScriptAsync("""
                    (async () => {
                      const manifest = await (await fetch('/assets/manifest.json')).json();
                      const model = await fetch('/assets/' + manifest.models[0].file);
                      const texture = await fetch('/assets/' + manifest.textures[0].files.base);
                      if (model.headers.get('Content-Type') !== 'model/gltf-binary' ||
                          texture.headers.get('Content-Type') !== 'image/webp') return;
                      const bytes = new Uint8Array(await model.arrayBuffer());
                      const bitmap = await createImageBitmap(await texture.blob());
                      const valid = String.fromCharCode(...bytes.slice(0,4)) === 'glTF' && bitmap.width >= 1024;
                      bitmap.close();
                      await WebAssembly.compile(new Uint8Array([0,97,115,109,1,0,0,0]));
                      window.assetsVerified = valid;
                    })()
                    """);
                await Wait("window.assetsVerified", "Embedded GLB, WebP and WebAssembly");
                await Click("Рендер");
                await Wait("document.querySelector('.still-dialog[open]')", "Render dialog");
                await web.ExecuteScriptAsync("""
                    const size = document.querySelector('.still-dialog select');
                    size.value = '1920';
                    size.dispatchEvent(new Event('change', { bubbles: true }));
                    """);
                await web.ExecuteScriptAsync("document.querySelector('.still-dialog button.primary').click()");
                await Wait("!document.querySelector('.still-dialog')", "PNG export", 450);
                var image = Path.Combine(Path.GetDirectoryName(log)!, "render.png");
                for (int i = 0; i < 100 && !File.Exists(image); i++) await Task.Delay(100);
                using var png = System.Drawing.Image.FromFile(image);
                if (png.Width != 1920 || png.Height != 1080) throw new IOException("Wrong PNG dimensions");
                File.AppendAllText(log, "PNG 1920x1080 verified" + Environment.NewLine);
            }
            await Task.Delay(500);
            using var capture = File.Create(Path.Combine(Path.GetDirectoryName(log)!, "window.png"));
            await web.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, capture);
            return;
        }
        const string roomTool = """
            Array.from(document.querySelectorAll('[aria-label="Інструменти режиму"] button'))
              .find(button => button.textContent.trim() === 'Кімната')
            """;
        await Wait(roomTool, "Room tool available");
        await web.ExecuteScriptAsync(roomTool + ".click()");
        await Wait(roomTool + "?.getAttribute('aria-pressed') === 'true'", "Room tool active");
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
