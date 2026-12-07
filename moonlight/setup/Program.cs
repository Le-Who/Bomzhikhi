using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Threading.Tasks;
using System.Windows.Forms;

[assembly: AssemblyTitle("Установка Бомжих для Discord PTB")]
[assembly: AssemblyProduct("Бомжихи")]

namespace BomzhikhiSetup
{
    internal static class Program
    {
        private const string PackageResource = "Bomzhikhi.PTB.Package";
        private const string MenuName = "Discord PTB с Бомжихами";

        [STAThread]
        private static int Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            using (var window = new SetupWindow())
            {
                Application.Run(window);
                return window.ExitCode;
            }
        }

        private static InstallResult Install()
        {
            string local = Environment.GetEnvironmentVariable("LOCALAPPDATA");
            string roaming = Environment.GetEnvironmentVariable("APPDATA");
            if (String.IsNullOrEmpty(local) || String.IsNullOrEmpty(roaming))
                return new InstallResult(false, "Откройте установщик из своего профиля Windows.");
            if (!Directory.Exists(Path.Combine(local, "DiscordPTB")))
                return new InstallResult(false, "Сначала установите официальный Discord PTB и запустите его хотя бы один раз.");

            string managed = Path.Combine(local, "BomzhikhiPTBPortable");
            string launcher = Path.Combine(managed, "launcher");
            string shortcut = Path.Combine(roaming, "Microsoft", "Windows", "Start Menu", "Programs", MenuName + ".lnk");
            bool upgrade = File.Exists(Path.Combine(managed, "managed.json"));

            string temp = Path.Combine(Path.GetTempPath(), "bomzhikhi-ptb-setup-" + Guid.NewGuid().ToString("N"));
            if (Directory.Exists(temp)) return new InstallResult(false, "Запустите установку ещё раз.");
            try
            {
                Directory.CreateDirectory(temp);
                using (var bundle = OpenPackage()) bundle.ExtractToDirectory(temp);

                string powershellHome = Path.Combine(Environment.SystemDirectory, "WindowsPowerShell", "v1.0");
                var start = new ProcessStartInfo
                {
                    FileName = Path.Combine(powershellHome, "powershell.exe"),
                    Arguments = "-NoLogo -NoProfile -NonInteractive -File \"" + Path.Combine(temp, "use-ptb.ps1") +
                        "\" -Action " + (upgrade ? "Shortcut" : "Install"),
                    WorkingDirectory = temp,
                    UseShellExecute = false,
                    CreateNoWindow = true,
                    RedirectStandardOutput = true,
                    RedirectStandardError = true
                };
                start.EnvironmentVariables["PSModulePath"] = Path.Combine(powershellHome, "Modules");
                using (Process install = Process.Start(start))
                {
                    var output = install.StandardOutput.ReadToEndAsync();
                    var error = install.StandardError.ReadToEndAsync();
                    install.WaitForExit();
                    string details = (error.Result + Environment.NewLine + output.Result).Trim();
                    if (install.ExitCode != 0) return new InstallResult(false, DescribeError(details), details);
                    if (!File.Exists(shortcut) || !File.Exists(Path.Combine(launcher, "Bomzhikhi.PTB.exe")) ||
                        !File.Exists(Path.Combine(launcher, "use-ptb.ps1")) ||
                        details.Contains("The Start menu shortcut was not registered"))
                    {
                        return new InstallResult(false,
                            "Панель установлена. Для завершения требуется ярлык в меню «Пуск». Откройте подробности.", details);
                    }
                }

                return new InstallResult(true, upgrade
                    ? "Комплект готов. Откройте «Discord PTB с Бомжихами» в меню «Пуск»."
                    : "Откройте «Discord PTB с Бомжихами» в меню «Пуск».");
            }
            catch (Exception error)
            {
                return new InstallResult(false, "Установка остановилась. Откройте подробности и повторите попытку.", error.Message);
            }
            finally
            {
                try { if (Directory.Exists(temp)) Directory.Delete(temp, true); }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
            }
        }

        private static string DescribeError(string details)
        {
            if (details.Contains("Close Discord PTB completely"))
                return "Полностью закройте Discord PTB, включая значок в трее. Затем повторите установку.";
            if (details.Contains("No Discord PTB installation"))
                return "Сначала установите официальный Discord PTB и запустите его хотя бы один раз.";
            if (details.Contains("pending host update") || details.Contains("has not selected") ||
                details.Contains("identify the current PTB"))
                return "Откройте обычный Discord PTB и дождитесь окончания обновления. Закройте PTB и повторите установку.";
            if (details.Contains("signature is missing") || details.Contains("build is not PTB"))
                return "Проверьте, что установлена официальная версия Discord PTB. Затем повторите установку.";
            if (details.Contains("another client mod") || details.Contains("already has a client mod") ||
                details.Contains("Moonlight PTB configuration already exists"))
                return "В PTB уже есть клиентский мод или его настройки. Проверьте существующую установку.";
            return "Установка остановилась. Откройте подробности, чтобы узнать причину.";
        }

        private static ZipArchive OpenPackage()
        {
            return new ZipArchive(typeof(Program).Assembly.GetManifestResourceStream(PackageResource), ZipArchiveMode.Read);
        }

        private static void ExportSources(string path)
        {
            using (var source = OpenPackage())
            using (var output = new ZipArchive(File.Create(path), ZipArchiveMode.Create))
            {
                foreach (var entry in source.Entries)
                {
                    if (entry.Name.Length > 0 && (entry.FullName == "SOURCES.txt" ||
                        entry.FullName.StartsWith("licenses/", StringComparison.Ordinal) ||
                        entry.FullName.StartsWith("sources/", StringComparison.Ordinal)))
                    {
                        using (Stream input = entry.Open())
                        using (Stream destination = output.CreateEntry(entry.FullName).Open()) input.CopyTo(destination);
                    }
                }

                foreach (string file in new[] { "Program.cs", "build.ps1" })
                {
                    using (Stream input = typeof(Program).Assembly.GetManifestResourceStream("Bomzhikhi.PTB.Setup." + file))
                    using (Stream destination = output.CreateEntry("sources/setup/" + file).Open()) input.CopyTo(destination);
                }
            }
        }

        private sealed class InstallResult
        {
            internal InstallResult(bool succeeded, string message, string details = "")
            {
                Succeeded = succeeded;
                Message = message;
                Details = details.Length > 6000 ? details.Substring(0, 6000) : details;
            }

            public bool Succeeded { get; private set; }
            public string Message { get; private set; }
            public string Details { get; private set; }
        }

        private sealed class SetupWindow : Form
        {
            private readonly Label heading;
            private readonly Label status;
            private readonly Button install;
            private readonly Button close;
            private readonly LinkLabel details;
            private bool busy;
            private bool completed;
            private string installDetails;

            internal SetupWindow()
            {
                Text = "Установка Бомжих для Discord PTB";
                Font = SystemFonts.MessageBoxFont;
                AutoScaleMode = AutoScaleMode.Font;
                StartPosition = FormStartPosition.CenterScreen;
                FormBorderStyle = FormBorderStyle.FixedDialog;
                MinimizeBox = false;
                MaximizeBox = false;
                ClientSize = new Size(455, 214);

                heading = new Label {
                    Text = "Бомжихи для Discord PTB", AutoSize = true, Location = new Point(22, 22),
                    Font = new Font(Font.FontFamily, 17, FontStyle.Bold)
                };
                status = new Label {
                    Text = "Полностью закройте Discord PTB, включая значок в трее. Установщик подключит или обновит панель и ярлык в меню «Пуск».",
                    Location = new Point(24, 66), Size = new Size(408, 73)
                };
                var licenses = new LinkLabel { Text = "Лицензии и исходники", AutoSize = true, Location = new Point(23, 172) };
                licenses.LinkClicked += SaveSources;
                details = new LinkLabel { Text = "Подробности", AutoSize = true, Location = new Point(23, 138), Visible = false };
                details.LinkClicked += ShowDetails;

                install = new Button { Text = "Установить", Location = new Point(238, 164), Size = new Size(98, 30) };
                install.Click += InstallClicked;
                close = new Button { Text = "Закрыть", Location = new Point(346, 164), Size = new Size(85, 30) };
                close.Click += (sender, args) => Close();
                AcceptButton = install;
                CancelButton = close;
                Controls.AddRange(new Control[] { heading, status, details, licenses, install, close });
            }

            internal int ExitCode { get; private set; }

            protected override void OnFormClosing(FormClosingEventArgs args)
            {
                if (busy && args.CloseReason == CloseReason.UserClosing) args.Cancel = true;
                base.OnFormClosing(args);
            }

            private async void InstallClicked(object sender, EventArgs args)
            {
                if (busy || completed) return;
                busy = true;
                install.Enabled = false;
                close.Enabled = false;
                details.Visible = false;
                status.Text = "Проверяем выбранную версию Discord PTB и устанавливаем расширение…";
                UseWaitCursor = true;
                InstallResult result = await Task.Run((Func<InstallResult>)Program.Install);
                UseWaitCursor = false;
                busy = false;
                completed = result.Succeeded;
                ExitCode = completed ? 0 : 1;
                status.Text = result.Message;
                installDetails = result.Details;
                details.Visible = installDetails.Length > 0;
                close.Enabled = true;
                if (completed)
                {
                    heading.Text = "Установлено";
                    close.Text = "Готово";
                    install.Visible = false;
                    AcceptButton = close;
                    close.Focus();
                }
                else
                {
                    install.Text = "Повторить";
                    install.Enabled = true;
                }
            }

            private void SaveSources(object sender, LinkLabelLinkClickedEventArgs args)
            {
                using (var dialog = new SaveFileDialog { Filter = "Архив ZIP (*.zip)|*.zip", FileName = "Bomzhikhi-PTB-sources.zip" })
                {
                    if (dialog.ShowDialog(this) != DialogResult.OK) return;
                    try { Program.ExportSources(dialog.FileName); }
                    catch (Exception error) { MessageBox.Show(this, error.Message, "Лицензии и исходники", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
                }
            }

            private void ShowDetails(object sender, LinkLabelLinkClickedEventArgs args)
            {
                using (var dialog = new Form { Text = "Подробности установки", ClientSize = new Size(520, 265), StartPosition = FormStartPosition.CenterParent })
                {
                    dialog.Controls.Add(new TextBox {
                        Dock = DockStyle.Fill, Text = installDetails, ReadOnly = true, Multiline = true, ScrollBars = ScrollBars.Both
                    });
                    dialog.ShowDialog(this);
                }
            }
        }
    }
}
