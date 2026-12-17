using System.Diagnostics;
using System.Reflection;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Mebliarnyk;

internal static class Program
{
    [STAThread]
    static int Main(string[] args)
    {
        ApplicationConfiguration.Initialize();
        using var window = new EditorWindow(args);
        Application.Run(window);
        return window.ExitCode;
    }
}

internal sealed class EditorWindow : Form
{
    const string Home = "https://mebliarnyk.invalid/index.html";
    const string Title = "Меблярник";
    readonly WebView2 view = new() { Dock = DockStyle.Fill, AllowExternalDrop = false };
    readonly bool checking, restore;
    readonly string folder;
    readonly string log;
    readonly TaskCompletionSource export = new(TaskCreationOptions.RunContinuationsAsynchronously);
    TaskCompletionSource<bool>? closing;
    bool ready, allowExit;
    public int ExitCode { get; private set; }

    public EditorWindow(string[] args)
    {
        checking = args is ["--verify-write" or "--verify-read", _] && Guid.TryParse(args[1], out _);
        restore = checking && args[0] == "--verify-read";
        folder = checking ? Path.Combine(Path.GetTempPath(), "Mebliarnyk", Guid.Parse(args[1]).ToString())
            : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Mebliarnyk");
        log = Path.Combine(folder, "check.log");
        Text = Title;
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        MinimumSize = new Size(920, 590);
        ClientSize = new Size(1440, 900);
        StartPosition = FormStartPosition.CenterScreen;
        WindowState = FormWindowState.Maximized;
        Controls.Add(view);
        Shown += Start;
        FormClosing += BeforeClose;
    }

    async void Start(object? sender, EventArgs e)
    {
        try
        {
            Directory.CreateDirectory(folder);
            var env = await CoreWebView2Environment.CreateAsync(userDataFolder: Path.Combine(folder, "Profile"));
            if (IsDisposed) return;
            await view.EnsureCoreWebView2Async(env);
            var web = view.CoreWebView2;
            web.Settings.AreDefaultContextMenusEnabled = false;
            web.Settings.AreBrowserAcceleratorKeysEnabled = false;
            web.Settings.IsStatusBarEnabled = false;
            web.Settings.IsZoomControlEnabled = false;
            web.Settings.AreDevToolsEnabled = checking;
            web.Settings.IsGeneralAutofillEnabled = false;
            web.Settings.IsPasswordAutosaveEnabled = false;
            web.NavigationStarting += (_, a) => a.Cancel = a.Uri != Home;
            web.NewWindowRequested += (_, a) =>
            {
                a.Handled = true;
                if (a.IsUserInitiated && Uri.TryCreate(a.Uri, UriKind.Absolute, out var link)
                    && link.Scheme is "https" or "http" && !checking)
                {
                    try { Process.Start(new ProcessStartInfo(link.AbsoluteUri) { UseShellExecute = true }); }
                    catch (Exception) { BeginInvoke(() => MessageBox.Show(this, "Не вдалося відкрити посилання.", Title)); }
                }
            };
            web.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All, CoreWebView2WebResourceRequestSourceKinds.All);
            web.WebResourceRequested += Serve;
            web.WebMessageReceived += Receive;
            web.DownloadStarting += SaveRender;
            var loaded = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
            web.NavigationCompleted += (_, a) => loaded.TrySetResult(a.IsSuccess);
            web.Navigate(Home);
            if (!await loaded.Task.WaitAsync(TimeSpan.FromSeconds(30))) throw new IOException("Не вдалося відкрити редактор.");
            ready = true;
            if (!checking) return;
            await new WindowsCheck(web, log).Run(restore);
            if (!restore) await export.Task.WaitAsync(TimeSpan.FromSeconds(10));
            Close();
        }
        catch (Exception error) { Fail(error); }
    }

    // A stable virtual origin keeps IndexedDB across updates. No HTTP listener or disk UI files.
    void Serve(object? sender, CoreWebView2WebResourceRequestedEventArgs args)
    {
        var uri = new Uri(args.Request.Uri);
        var assembly = Assembly.GetExecutingAssembly();
        var path = "app" + uri.AbsolutePath;
        var name = assembly.GetManifestResourceNames().FirstOrDefault(n => n.Replace('\\', '/') == path);
        var stream = uri.GetLeftPart(UriPartial.Authority) == "https://mebliarnyk.invalid" && name != null
            ? assembly.GetManifestResourceStream(name) : null;
        var env = view.CoreWebView2.Environment;
        if (stream == null)
        {
            args.Response = env.CreateWebResourceResponse(null, 404, "Not Found", "");
            return;
        }
        string mime = Path.GetExtension(path) switch
        {
            ".html" => "text/html; charset=utf-8", ".css" => "text/css; charset=utf-8",
            ".js" => "text/javascript; charset=utf-8", ".json" => "application/json",
            ".glb" => "model/gltf-binary", ".webp" => "image/webp", ".png" => "image/png",
            ".jpg" or ".jpeg" => "image/jpeg", ".ktx2" => "image/ktx2", ".wasm" => "application/wasm",
            ".svg" => "image/svg+xml", _ => "application/octet-stream"
        };
        var bytes = new MemoryStream();
        using (stream) stream.CopyTo(bytes);
        bytes.Position = 0;
        args.Response = env.CreateWebResourceResponse(bytes, 200, "OK",
            $"Content-Type: {mime}\r\nCache-Control: no-store\r\nContent-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'");
    }

    void SaveRender(object? sender, CoreWebView2DownloadStartingEventArgs args)
    {
        var operation = args.DownloadOperation;
        if (operation.MimeType != "image/png" || !operation.Uri.StartsWith("blob:https://mebliarnyk.invalid/", StringComparison.Ordinal))
        {
            args.Cancel = true;
            return;
        }
        var deferral = args.GetDeferral();
        args.Handled = true;
        BeginInvoke(() =>
        {
            try
            {
                using var dialog = new SaveFileDialog {
                    Title = "Зберегти рендер", FileName = $"Меблярник-{DateTime.Now:yyyy-MM-dd-HHmmss}.png",
                    Filter = "Зображення PNG (*.png)|*.png", DefaultExt = "png", OverwritePrompt = true
                };
                if (checking) args.ResultFilePath = Path.Combine(folder, "render.png");
                else if (dialog.ShowDialog(this) == DialogResult.OK) args.ResultFilePath = dialog.FileName;
                else args.Cancel = true;
            }
            catch (Exception error) {
                args.Cancel = true;
                if (checking) Fail(error);
                else MessageBox.Show(this, "Не вдалося зберегти знімок.", Title);
            }
            finally { deferral.Complete(); }
        });
    }

    void Receive(object? sender, CoreWebView2WebMessageReceivedEventArgs args)
    {
        if (args.Source != Home) return;
        using var json = JsonDocument.Parse(args.WebMessageAsJson);
        var data = json.RootElement;
        if (data.ValueKind != JsonValueKind.Object || !data.TryGetProperty("type", out var type)) return;
        if (type.GetString() == "close" && data.TryGetProperty("saved", out var saved))
            closing?.TrySetResult(saved.ValueKind == JsonValueKind.True);
        if (type.GetString() != "export") return;
        var id = data.GetProperty("id").GetString();
        var name = Path.GetFileName(data.GetProperty("name").GetString());
        var text = data.GetProperty("text").GetString();
        if (id == null || name == null || text == null) return;
        // Modal dialogs must run after the WebView2 callback returns.
        BeginInvoke(() => SaveFile(id, name, text));
    }

    void SaveFile(string id, string name, string text)
    {
        bool saved = false;
        try
        {
            using var dialog = new SaveFileDialog {
                Title = "Експорт проєкту", FileName = name,
                Filter = "Проєкт Меблярника (*.mebliarnyk.json)|*.mebliarnyk.json",
                DefaultExt = "mebliarnyk.json", OverwritePrompt = true
            };
            if (!checking && dialog.ShowDialog(this) != DialogResult.OK) return;
            var path = checking ? Path.Combine(folder, "test.mebliarnyk.json") : dialog.FileName;
            var tmp = Path.Combine(Path.GetDirectoryName(path)!, Path.GetRandomFileName());
            try
            {
                File.WriteAllText(tmp, text);
                File.Move(tmp, path, true);
                saved = true;
                export.TrySetResult();
            }
            finally { if (File.Exists(tmp)) File.Delete(tmp); }
        }
        catch (Exception error)
        {
            if (checking) export.TrySetException(error);
            else MessageBox.Show(this, "Не вдалося записати файл. Перевірте папку та вільне місце.", Title);
        }
        finally { view.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(new { id, saved })); }
    }

    async void BeforeClose(object? sender, FormClosingEventArgs args)
    {
        if (allowExit || !ready) return;
        args.Cancel = true;
        if (closing != null) return;
        closing = new(TaskCreationOptions.RunContinuationsAsynchronously);
        view.Enabled = false;
        await Task.Yield();
        bool saved = false;
        try
        {
            view.CoreWebView2.PostWebMessageAsString("close");
            saved = await closing.Task.WaitAsync(TimeSpan.FromSeconds(8));
        }
        catch (Exception error) when (error is TimeoutException or InvalidOperationException or System.Runtime.InteropServices.COMException) { }
        if (!saved && checking) { Fail(new IOException("Close did not confirm saving")); return; }
        if (saved || MessageBox.Show(this, "Не вдалося підтвердити збереження. Закрити програму без збереження змін?",
            Title, MessageBoxButtons.YesNo, MessageBoxIcon.Warning, MessageBoxDefaultButton.Button2) == DialogResult.Yes)
        {
            allowExit = true;
            Close();
        }
        else { closing = null; view.Enabled = true; }
    }

    void Fail(Exception error)
    {
        ExitCode = 1;
        if (checking) File.AppendAllText(log, error.ToString());
        else MessageBox.Show(this, error is WebView2RuntimeNotFoundException
            ? "Встановіть Microsoft Edge WebView2 Runtime та запустіть програму знову."
            : "Не вдалося запустити редактор. " + error.Message, Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
        allowExit = true;
        Close();
    }
}
