using System.Text.Json;

namespace Mebliarnyk;

internal sealed partial class EditorWindow
{
    readonly CancellationTokenSource lifetime = new();
    readonly HttpClient http;
    readonly ReleaseUpdates updates;
    readonly bool verifyUpdate, verifyUpdateRead, corruptUpdate;
    readonly string? run;
    readonly UpdateFiles? installedUpdate;
    bool updateFailed, checkingUpdate, installing;
    AvailableUpdate? offer;

    void ReceiveUpdate(JsonElement data, string? message)
    {
        if (message == "check-update") BeginInvoke(CheckForUpdate);
        if (message == "update-ready") installedUpdate?.Cleanup();
        if (message == "install-update" && data.TryGetProperty("version", out var property)
            && property.ValueKind == JsonValueKind.String)
        {
            var version = property.GetString();
            BeginInvoke(() => InstallUpdate(version));
        }
    }

    void SendUpdate(object message)
    {
        if (!IsDisposed) view.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(message));
    }

    async void CheckForUpdate()
    {
        if ((checking && !verifyUpdate) || checkingUpdate || installing || IsDisposed) return;
        checkingUpdate = true;
        try
        {
            if (updateFailed)
            {
                updateFailed = false;
                SendUpdate(new { type = "update-error", reason = "Не вдалося встановити попереднє оновлення." });
            }
            offer = await updates.Check(lifetime.Token);
            if (offer is { } found)
                SendUpdate(new { type = "update-available", version = found.Version.ToString(), notes = found.Notes });
        }
        catch (Exception error) when (error is HttpRequestException or OperationCanceledException or JsonException) { }
        finally { checkingUpdate = false; }
    }

    async void InstallUpdate(string? version)
    {
        if (installing || IsDisposed || closing != null || offer is not { } update || version != update.Version.ToString()) return;
        installing = true;
        bool saving = false, started = false;
        var files = new UpdateFiles(Application.ExecutablePath, Guid.NewGuid());
        try
        {
            await files.Prepare(updates, update, lifetime.Token);
            if (IsDisposed) return;
            if (closing != null) throw new IOException("The editor is already closing");
            saving = true;
            if (!await SaveBeforeExit())
            {
                SendUpdate(new { type = "update-error", reason = "Не вдалося зберегти проєкт. Оновлення відкладено." });
                return;
            }
            files.Start(update.Hash, verifyUpdate ? run : null);
            started = true;
            allowExit = true;
            Close();
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or HttpRequestException
            or OperationCanceledException or System.ComponentModel.Win32Exception)
        {
            SendUpdate(new { type = "update-error", reason = "Не вдалося завантажити або встановити оновлення. Спробуйте ще раз." });
        }
        finally
        {
            if (!started)
            {
                files.Cleanup();
                if (saving && !IsDisposed) { closing = null; view.Enabled = true; }
                installing = false;
            }
        }
    }

    async Task<bool> SaveBeforeExit()
    {
        closing = new(TaskCreationOptions.RunContinuationsAsynchronously);
        var id = Guid.NewGuid().ToString();
        closeId = id;
        view.Enabled = false;
        await Task.Yield();
        try
        {
            SendUpdate(new { type = "close", id });
            return await closing.Task.WaitAsync(TimeSpan.FromSeconds(8));
        }
        catch (Exception error) when (error is TimeoutException or InvalidOperationException or System.Runtime.InteropServices.COMException)
        {
            return false;
        }
        finally { closeId = null; }
    }
}
