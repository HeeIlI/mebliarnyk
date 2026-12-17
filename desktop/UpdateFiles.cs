using System.Diagnostics;
using System.Security.Cryptography;

namespace Mebliarnyk;

internal sealed class UpdateFiles(string executable, Guid id)
{
    readonly string staging = Path.Combine(Path.GetDirectoryName(executable)!, ".mebliarnyk-update-" + id.ToString("N"));
    string Package => Path.Combine(staging, "replacement.exe");
    string Helper => Path.Combine(staging, "updater.exe");
    string Backup => Path.Combine(staging, "previous.exe");

    public async Task Prepare(ReleaseUpdates source, AvailableUpdate update, CancellationToken token)
    {
        Directory.CreateDirectory(staging);
        await source.Download(update, Package, token);
        var version = FileVersionInfo.GetVersionInfo(Package);
        if (version.FileMajorPart != update.Version.Major || version.FileMinorPart != update.Version.Minor
            || version.FileBuildPart != update.Version.Build || version.FilePrivatePart != 0)
            throw new IOException("The executable version does not match the release");
        File.Copy(executable, Helper);
    }

    public void Start(string hash, string? verificationId)
    {
        using var helper = Launch(Helper, "--apply-update", Environment.ProcessId.ToString(),
            executable, id.ToString(), hash, verificationId ?? "-");
    }

    public void Cleanup()
    {
        try
        {
            File.Delete(Package);
            File.Delete(Helper);
            File.Delete(Backup);
            if (Directory.Exists(staging)) Directory.Delete(staging);
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
    }

    public static int Apply(string[] args)
    {
        if (args is not ["--apply-update", var parent, var target, var token, var hash, var verification]
            || !int.TryParse(parent, out var pid) || pid <= 0 || !Guid.TryParse(token, out var id)
            || !Path.IsPathFullyQualified(target) || !Path.GetExtension(target).Equals(".exe", StringComparison.OrdinalIgnoreCase)
            || hash.Length != 64 || !hash.All(Uri.IsHexDigit)
            || (verification != "-" && !Guid.TryParse(verification, out _))) return 1;

        var files = new UpdateFiles(target, id);
        if (!string.Equals(Environment.ProcessPath, files.Helper, StringComparison.OrdinalIgnoreCase)) return 1;
        bool stopped = false;
        try
        {
            using var original = FindProcess(pid);
            if (original != null && !original.WaitForExit(30000)) throw new IOException("Editor is still running");
            stopped = true;
            using (var input = File.OpenRead(files.Package))
                if (!Convert.ToHexString(SHA256.HashData(input)).Equals(hash, StringComparison.OrdinalIgnoreCase))
                    throw new IOException("Staged update no longer matches the release");
            File.Replace(files.Package, target, files.Backup);
            using var next = verification == "-"
                ? Launch(target, "--updated", id.ToString())
                : Launch(target, "--verify-update-read", verification, id.ToString());
            return 0;
        }
        catch (Exception error)
        {
            try
            {
                if (File.Exists(files.Backup))
                {
                    if (File.Exists(target)) File.Replace(files.Backup, target, null);
                    else File.Move(files.Backup, target);
                }
                if (stopped && File.Exists(target) && verification == "-")
                {
                    using var resumed = Launch(target, "--update-failed", id.ToString());
                    return 1;
                }
            }
            catch (Exception recovery)
            {
                error = new AggregateException(error, recovery);
            }
            if (Guid.TryParse(verification, out var run))
                File.AppendAllText(Path.Combine(Path.GetTempPath(), "Mebliarnyk", run.ToString(), "check.log"), error.ToString());
            else
                MessageBox.Show("Не вдалося встановити оновлення. Проєкти залишилися в локальному профілі.",
                    "Меблярник", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return 1;
        }
    }

    static Process? FindProcess(int pid)
    {
        try { return Process.GetProcessById(pid); }
        catch (ArgumentException) { return null; }
    }

    static Process Launch(string file, params string[] arguments)
    {
        var start = new ProcessStartInfo(file) { UseShellExecute = false, CreateNoWindow = true };
        foreach (var arg in arguments) start.ArgumentList.Add(arg);
        return Process.Start(start) ?? throw new IOException("Could not start update process");
    }
}
