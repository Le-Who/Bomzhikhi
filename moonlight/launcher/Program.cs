using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

internal static class Program
{
    [STAThread]
    private static int Main()
    {
        string directory = AppDomain.CurrentDomain.BaseDirectory;
        string script = Path.Combine(directory, "use-ptb.ps1");
        if (!File.Exists(script))
        {
            ShowError("Распакуйте весь комплект «Бомжихи» в одну папку и запустите его снова.");
            return 1;
        }

        try
        {
            string powershellHome = Path.Combine(Environment.SystemDirectory, "WindowsPowerShell", "v1.0");
            var start = new ProcessStartInfo
            {
                FileName = Path.Combine(powershellHome, "powershell.exe"),
                Arguments = "-NoLogo -NoProfile -NonInteractive -File \"" + script + "\" -Action Open",
                WorkingDirectory = directory,
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true
            };
            start.EnvironmentVariables["PSModulePath"] = Path.Combine(powershellHome, "Modules");
            using (Process launcher = Process.Start(start))
            {
                var output = BomzhikhiPresentation.LauncherDiagnosticText.ReadAsync(launcher.StandardOutput);
                var error = BomzhikhiPresentation.LauncherDiagnosticText.ReadAsync(launcher.StandardError);
                launcher.WaitForExit();
                if (launcher.ExitCode == 0) return 0;

                string message = error.Result.Trim();
                if (message.Length == 0)
                    ShowError(DescribeFailure(output.Result.Trim()));
                else
                    ShowError(DescribeFailure(message, output));
                return launcher.ExitCode;
            }
        }
        catch (Exception error)
        {
            ShowError(DescribeFailure(error.Message));
            return 1;
        }
    }

    private static string DescribeFailure(string details, System.Threading.Tasks.Task<string> other = null)
    {
        if (BomzhikhiPresentation.LauncherDiagnosticText.IsExecutionPolicyError(details))
            return BomzhikhiPresentation.LauncherDiagnosticText.PolicyMessage;
        if (details.Contains("No managed installation"))
            return "Сначала установите «Бомжихи» из распакованного комплекта.";
        if (details.Contains("pending host update") || details.Contains("has not selected"))
            return "Дождитесь окончания обновления в обычном Discord PTB. Полностью закройте PTB и снова откройте «Бомжихи».";
        if (details.Contains("Close Discord PTB"))
            return "Полностью закройте Discord PTB, включая значок в трее, и снова откройте «Бомжихи».";

        // A complete policy diagnostic may use stdout while stderr contains only a warning.
        // Never combine unrelated markers or replace a more specific existing failure.
        if (other != null)
        {
            try
            {
                if (BomzhikhiPresentation.LauncherDiagnosticText.IsExecutionPolicyError(other.Result))
                    return BomzhikhiPresentation.LauncherDiagnosticText.PolicyMessage;
            }
            catch (AggregateException) { } // Keep the original primary error and child status.
        }

        const string message = "Не удалось открыть Discord PTB с расширением. Попробуйте команду Repair.cmd из распакованного комплекта.";
        int lineEnd = details.IndexOfAny(new[] { '\r', '\n' });
        if (lineEnd >= 0) details = details.Substring(0, lineEnd);
        if (details.Length > 300) details = details.Substring(0, 300) + "…";
        return details.Length == 0 ? message : message + Environment.NewLine + Environment.NewLine + details;
    }

    private static void ShowError(string message)
    {
        MessageBox.Show(message, "Бомжихи для Discord PTB", MessageBoxButtons.OK, MessageBoxIcon.Warning);
    }
}

// Standalone display-only code; it neither starts PowerShell nor changes its policy.
namespace BomzhikhiPresentation
{
    using System;
    using System.IO;
    using System.Text;
    using System.Text.RegularExpressions;
    using System.Threading.Tasks;

    internal static class LauncherDiagnosticText
    {
        internal const string PolicyMessage = "Политика безопасности Windows не разрешила выполнить сценарий запуска. Открыть Discord PTB с расширением не удалось.";

        internal static bool IsExecutionPolicyError(string details)
        {
            return !String.IsNullOrEmpty(details) &&
                details.IndexOf("about_Execution_Policies", StringComparison.OrdinalIgnoreCase) >= 0 &&
                (Regex.IsMatch(details, @"(?:^|[^0-9A-Za-z])PSSecurityException(?:$|[^0-9A-Za-z])",
                               RegexOptions.IgnoreCase | RegexOptions.CultureInvariant) ||
                 Regex.IsMatch(details, @"(?:\b|_x000A_|_x000D_)FullyQualifiedErrorId\s*:\s*UnauthorizedAccess(?=\s|<|$|_x000[DA]_)",
                               RegexOptions.IgnoreCase | RegexOptions.CultureInvariant));
        }

        internal static async Task<string> ReadAsync(StreamReader source)
        {
            var fallback = source.CurrentEncoding;
            using (var bytes = new MemoryStream())
            {
                await source.BaseStream.CopyToAsync(bytes).ConfigureAwait(false);
                bytes.Position = 0;
                // Prefer definite BOMs and strict UTF-8; retain the stream's configured legacy codepage otherwise.
                try
                {
                    using (var text = new StreamReader(bytes, new UTF8Encoding(false, true), true, 1024, true))
                        return text.ReadToEnd();
                }
                catch (DecoderFallbackException)
                {
                    bytes.Position = 0;
                    using (var text = new StreamReader(bytes, fallback, true, 1024, true))
                        return text.ReadToEnd();
                }
            }
        }
    }
}
