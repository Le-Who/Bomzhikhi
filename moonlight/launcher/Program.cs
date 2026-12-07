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
                var output = launcher.StandardOutput.ReadToEndAsync();
                var error = launcher.StandardError.ReadToEndAsync();
                launcher.WaitForExit();
                if (launcher.ExitCode == 0) return 0;

                string message = error.Result.Trim();
                if (message.Length == 0) message = output.Result.Trim();
                ShowError(DescribeFailure(message));
                return launcher.ExitCode;
            }
        }
        catch (Exception error)
        {
            ShowError(DescribeFailure(error.Message));
            return 1;
        }
    }

    private static string DescribeFailure(string details)
    {
        if (details.Contains("No managed installation"))
            return "Сначала установите «Бомжихи» из распакованного комплекта.";
        if (details.Contains("pending host update") || details.Contains("has not selected"))
            return "Дождитесь окончания обновления в обычном Discord PTB. Полностью закройте PTB и снова откройте «Бомжихи».";
        if (details.Contains("Close Discord PTB"))
            return "Полностью закройте Discord PTB, включая значок в трее, и снова откройте «Бомжихи».";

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
