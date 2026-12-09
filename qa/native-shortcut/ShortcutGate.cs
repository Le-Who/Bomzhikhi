using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Threading;

// Standalone test only: immutable names, pinned embedded neutral binary, only --com-only is understood by the QA harness; the demo receives no arguments.
internal static class ShortcutGate
{
    const string App = ReleaseInfoShortcut.App, Link = ReleaseInfoShortcut.Link, Title = "Бомжихи 1.12.0";
    static string Expected; // digest of the PE embedded at trusted build after fixed C source pin verification
    const string Resource = "TrustedNeutralPE";
    const string Missing = "Не найдено приложение справки. Ярлык не запущен.";
    const string Refused = "Открытие не разрешено. Ярлык не запущен.";
    const string Wrong = "Приложение не прошло проверку. Ярлык не запущен.";

    [DllImport("user32.dll",SetLastError=true)] static extern IntPtr OpenInputDesktop(uint flags,bool inherit,uint desired);
    [DllImport("user32.dll")] static extern bool CloseDesktop(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr GetDlgItem(IntPtr dialog,int control);
    [DllImport("user32.dll")] static extern int GetDlgCtrlID(IntPtr control);
    [DllImport("user32.dll")] static extern IntPtr GetParent(IntPtr control);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window,out uint pid);
    [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr control);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr control,StringBuilder name,int capacity);
    [DllImport("user32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern IntPtr SendMessageTimeout(IntPtr window,uint message,UIntPtr wParam,IntPtr lParam,uint flags,uint milliseconds,out UIntPtr result);
    [DllImport("advapi32.dll",SetLastError=true)] static extern bool GetTokenInformation(IntPtr token,int kind,out int elevation,int size,out int used);

    static string phase="initialization";
    static void Mark(string value){phase=value;Console.WriteLine("PHASE: "+value);}
    static string Detail(Exception e){return e.GetType().Name+" HRESULT=0x"+e.HResult.ToString("X8")+": "+e.Message;}
    static void Require(bool b,string msg){if(!b)throw new InvalidOperationException(msg);}
    static bool Same(string a,string b){return string.Equals(a,b,StringComparison.OrdinalIgnoreCase);}
    static string Digest(Stream stream){using(var sha=SHA256.Create())return BitConverter.ToString(sha.ComputeHash(stream)).Replace("-","").ToLowerInvariant();}
    static string Decision(bool permitted,bool present,bool authentic){
        if(!permitted)return Refused; if(!present)return Missing; return authentic?null:Wrong;
    }
    static void ReadLink(string root){
        var com=new ReleaseInfoShortcut.ShellLink();
        try {((IPersistFile)com).Load(Path.Combine(root,Link),0);var link=(ReleaseInfoShortcut.IShellLinkW)com;
             var b=new StringBuilder(32768); // GetPath reports what the Shell persisted. No target search or rewriting.
             link.GetPath(b,b.Capacity,IntPtr.Zero,0);
             Require(Same(b.ToString(),Path.Combine(root,App)),"Unexpected shortcut target.");
             b.Length=0;link.GetArguments(b,b.Capacity);Require(b.Length==0,"Unexpected shortcut arguments.");
             b.Length=0;link.GetWorkingDirectory(b,b.Capacity);Require(Same(b.ToString(),root),"Unexpected shortcut directory.");}
        finally {Marshal.FinalReleaseComObject(com);}
    }
    static bool Ready(string root,bool permitted,ref int starts,out string reason) {
        string target=Path.Combine(root,App); bool present=File.Exists(target);
        reason=Decision(permitted,present,true);if(reason!=null)return false;
        using(var exe=File.Open(target,FileMode.Open,FileAccess.Read,FileShare.Read))
        using(var locked=File.Open(Path.Combine(root,Link),FileMode.Open,FileAccess.Read,FileShare.Read)) {
            reason=Decision(true,true,Digest(exe)==Expected);if(reason!=null)return false;
            ReadLink(root);
            var si=new ProcessStartInfo(Path.Combine(root,Link)){UseShellExecute=true,Verb="open",WorkingDirectory=root};
            Mark("round "+(starts+1)+" verified link and file; Shell open");
            starts++;using(var started=Process.Start(si)){Console.WriteLine("Shell open returned PID="+(started==null?"none":started.Id.ToString()));} // A link may hand off without returning the target's process handle.
            return true;
        }
    }
    static Process FindOwnWindow(string target) {
        var wait=Stopwatch.StartNew();do {
            foreach(var p in Process.GetProcessesByName(Path.GetFileNameWithoutExtension(App))) {
                bool keep=false;try{p.Refresh();keep=p.MainWindowHandle!=IntPtr.Zero && IsWindowVisible(p.MainWindowHandle) && p.MainWindowTitle==Title && Same(p.MainModule.FileName,target);
                if(keep)return p;}catch(InvalidOperationException){}catch(System.ComponentModel.Win32Exception){}finally{if(!keep)p.Dispose();}
            } Thread.Sleep(50);
        }while(wait.ElapsedMilliseconds<8000);throw new InvalidOperationException("Не появилось окно ожидаемой справки.");
    }
    static void Round(string root,ref int starts) {
        string operation="round "+(starts+1)+" ";
        Mark(operation+"before Ready");string status;Require(Ready(root,true,ref starts,out status),status);
        Mark(operation+"locate exact fixture window");
        using(var p=FindOwnWindow(Path.Combine(root,App))) {
            Mark(operation+"verified fixture window, PID="+p.Id+"; recheck dialog and IDOK");
            p.Refresh();
            IntPtr dialog=p.MainWindowHandle;uint parentPid,buttonPid;
            Require(dialog!=IntPtr.Zero && GetWindowThreadProcessId(dialog,out parentPid)!=0 && parentPid==(uint)p.Id &&
                p.MainWindowTitle==Title && Same(p.MainModule.FileName,Path.Combine(root,App)), "Не совпало собственное окно или приложение.");
            const int IDOK=1;const uint BM_CLICK=0x00F5, SMTO_BLOCK_ABORTIFHUNG=0x0003;
            IntPtr button=GetDlgItem(dialog,IDOK);var cls=new StringBuilder(32);UIntPtr ignored;
            Require(button!=IntPtr.Zero && GetParent(button)==dialog && GetDlgCtrlID(button)==IDOK &&
                GetWindowThreadProcessId(button,out buttonPid)!=0 && buttonPid==(uint)p.Id &&
                GetClassName(button,cls,cls.Capacity)>0 && Same(cls.ToString(),"Button") && IsWindowVisible(button) && IsWindowEnabled(button),
                "Не найдена штатная кнопка ОК в проверенном окне.");
            Mark(operation+"verified HWND/PID/button; activate IDOK");
            if(SendMessageTimeout(button,BM_CLICK,UIntPtr.Zero,IntPtr.Zero,SMTO_BLOCK_ABORTIFHUNG,2000,out ignored)==IntPtr.Zero)
                throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error(),"Не удалось активировать собственную кнопку ОК.");
            Mark(operation+"WaitForExit on verified PID="+p.Id);
            Require(p.WaitForExit(5000),"Проверенное приложение не завершилось за 5 секунд.");
            Require(p.ExitCode==0,"Проверенное приложение завершилось с кодом "+p.ExitCode+".");
            Console.WriteLine("Observed exact application exit code 0 after activating its own visible native IDOK button.");
        }
    }
    static void Refusal(string root,bool allow,string expected,ref int starts) {
        int before=starts;string msg;
        Require(!Ready(root,allow,ref starts,out msg)&&msg==expected&&starts==before,"Unexpected refusal.");
        Console.WriteLine(msg);
    }
    [STAThread] public static int Main(string[] args) {
        bool comOnly=args.Length==1 && args[0]=="--com-only";
        if(args.Length!=0&&!comOnly){Console.Error.WriteLine("No user command or path accepted.");return 2;}
        try {
            Require(Decision(true,true,true)==null&&Decision(false,true,true)==Refused&&Decision(true,false,true)==Missing&&Decision(true,true,false)==Wrong,"guard");
            if(Environment.OSVersion.Platform!=PlatformID.Win32NT){Console.WriteLine("UNVERIFIED platform: Windows Shell required; portable guards 4/4.");return 77;}
            bool standard,interactive;
            using(var id=WindowsIdentity.GetCurrent()) {
                bool admin=new WindowsPrincipal(id).IsInRole(WindowsBuiltInRole.Administrator);int e,u,t,ut;
                bool tokenKnown=GetTokenInformation(id.Token,20,out e,sizeof(int),out u) && u==sizeof(int);
                bool typeKnown=GetTokenInformation(id.Token,18,out t,sizeof(int),out ut) && ut==sizeof(int);
                var desk=OpenInputDesktop(0,false,1);bool desktop=desk!=IntPtr.Zero;if(desktop)CloseDesktop(desk);
                int session;using(var current=Process.GetCurrentProcess())session=current.SessionId;
                interactive=Environment.UserInteractive && desktop && session!=0;
                standard=tokenKnown && e==0 && typeKnown && t==1 && !admin; // Default, not an administrator's split Limited token.
                Console.WriteLine("WindowsPrincipalAdmin={0} TokenElevation={1} ElevationType={2} UserInteractive={3} InputDesktopRead={4} SessionZero={5}",admin,tokenKnown?e.ToString():"unknown",typeKnown?t.ToString():"unknown",Environment.UserInteractive,desktop,session==0);
            }
            string temp=Path.GetTempPath();
            Require(temp.Length>=3 && char.IsLetter(temp[0]) && temp[1]==':' && temp[2]==Path.DirectorySeparatorChar && Same(Path.GetFullPath(temp),temp) &&
                new DriveInfo(temp.Substring(0,3)).DriveType==DriveType.Fixed, "Only an existing local fixed-drive temporary directory is supported.");
            string root=Path.Combine(temp,"Проверка ярлыка Ж № "+Guid.NewGuid().ToString("N"));
            Require(!Directory.Exists(root),"Unexpected existing fixture.");Directory.CreateDirectory(root);
            string target=Path.Combine(root,App),receipt=Path.Combine(root,"пользовательская заметка.txt");
            Exception primary=null;int starts=0;string note="Данные пользователя • ѣ "+Guid.NewGuid().ToString("N");
            try {
                using(var source=Assembly.GetExecutingAssembly().GetManifestResourceStream(Resource)) {
                    Require(source!=null && source.Length>0,"No embedded neutral fixture; no shell dispatch.");Expected=Digest(source);
                    source.Position=0;using(var copy=File.Open(target,FileMode.CreateNew,FileAccess.Write,FileShare.None))source.CopyTo(copy);
                }
                File.WriteAllText(receipt,note,Encoding.UTF8);
                byte[] original=File.ReadAllBytes(receipt);
                ReleaseInfoShortcut.Create(root);ReadLink(root); // the same factory, not a re-created or handwritten link
                Console.WriteLine("A=PASS Windows Shell COM author/readback: exact local Unicode path, empty arguments, exact working directory; no launch yet.");
                if(interactive&&!comOnly) {
                    Round(root,ref starts);Require(Convert.ToBase64String(File.ReadAllBytes(receipt))==Convert.ToBase64String(original),"Changed note after first launch.");
                    Round(root,ref starts);Require(Convert.ToBase64String(File.ReadAllBytes(receipt))==Convert.ToBase64String(original),"Changed note after reopen.");
                    Console.WriteLine("B=PASS two Shell dispatches of the actual COM-authored link, exact visible window and path, clean closes, unchanged user note.");
                } else Console.WriteLine(comOnly?"B=NOT_REQUESTED metadata-only gate.":"B=UNVERIFIED no usable interactive desktop.");
                Mark("refusal controls");Refusal(root,false,Refused,ref starts); // explicitly simulated refusal, not real corporate policy.
                using(var f=File.Open(target,FileMode.Open,FileAccess.Write,FileShare.None)){f.SetLength(0);} // only the isolated disposable test copy.
                Refusal(root,true,Wrong,ref starts);
                File.Delete(target);Refusal(root,true,Missing,ref starts);
                Require(starts==(interactive&&!comOnly?2:0),"Unexpected launch count.");Console.WriteLine("N=PASS simulated refusal, damaged target and missing target: zero dispatches.");
                if(comOnly){Console.WriteLine("C=NOT_REQUESTED metadata-only gate.");return 0;}
                Console.WriteLine(standard&&interactive ? "C=PASS observed non-elevated default standard effective token; permanent account membership not inferred." : "C=UNVERIFIED standard non-elevated default interactive token not observed.");
                return standard&&interactive?0:77;
            } catch(Exception e) {
                primary=e;Console.Error.WriteLine("PRIMARY ["+phase+"]: "+Detail(e));throw;
            } finally {
                // Best-effort once per known owned item; report cleanup failures separately.
                Exception cleanup=null;
                foreach(string name in new[]{Link,App,Path.GetFileName(receipt),"."}) {
                    try {Console.WriteLine("CLEANUP attempt: "+name);
                        if(name==".")Directory.Delete(root,false);else File.Delete(Path.Combine(root,name));
                    } catch(Exception e){if(cleanup==null)cleanup=e;Console.Error.WriteLine("CLEANUP ["+name+"]: "+Detail(e));}
                }
                if(cleanup!=null && primary==null)throw new IOException("Не завершена очистка только проверочной папки.",cleanup);
            }
        }catch(Exception ex){Console.Error.WriteLine("FAIL: "+Detail(ex));return 1;}
    }
}
