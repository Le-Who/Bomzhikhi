using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Text;

// Single Windows Shell COM creation implementation, not an executable. Called by the QA harness
// only with its fresh private Unicode folder. It cannot launch anything or choose the target app.
internal static class ReleaseInfoShortcut
{
    internal const string App="BomzhikhiReleaseInfo.exe", Link="Bomzhikhi Release Info.lnk";
    [ComImport, Guid("00021401-0000-0000-C000-000000000046")] internal class ShellLink {}
    [ComImport, Guid("000214F9-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IShellLinkW {
        void GetPath([Out,MarshalAs(UnmanagedType.LPWStr)] StringBuilder s,int n,IntPtr unused,uint flags);
        void GetIDList(out IntPtr p); void SetIDList(IntPtr p);
        void GetDescription([Out,MarshalAs(UnmanagedType.LPWStr)] StringBuilder s,int n);
        void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string s);
        void GetWorkingDirectory([Out,MarshalAs(UnmanagedType.LPWStr)] StringBuilder s,int n);
        void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string s);
        void GetArguments([Out,MarshalAs(UnmanagedType.LPWStr)] StringBuilder s,int n);
        void SetArguments([MarshalAs(UnmanagedType.LPWStr)] string s);
        void GetHotkey(out short s); void SetHotkey(short s);
        void GetShowCmd(out int n); void SetShowCmd(int n);
        void GetIconLocation([Out,MarshalAs(UnmanagedType.LPWStr)] StringBuilder s,int n,out int i);
        void SetIconLocation([MarshalAs(UnmanagedType.LPWStr)] string s,int i);
        void SetRelativePath([MarshalAs(UnmanagedType.LPWStr)] string s,uint flags);
        void Resolve(IntPtr hwnd,uint flags); // NO_UI | NOUPDATE | NOSEARCH | NOTRACK only
        void SetPath([MarshalAs(UnmanagedType.LPWStr)] string s);
    }
    internal static void Create(string root) {
        if(!Path.IsPathRooted(root) || !File.Exists(Path.Combine(root,App)))throw new IOException("Нет проверенного соседнего приложения справки.");
        if(File.Exists(Path.Combine(root,Link)))throw new IOException("Ярлык уже существует.");
        var com=new ShellLink();
        try {var link=(IShellLinkW)com;link.SetPath(Path.Combine(root,App));link.SetWorkingDirectory(root);link.SetArguments("");
             ((IPersistFile)com).Save(Path.Combine(root,Link),true);}
        finally {Marshal.FinalReleaseComObject(com);}
    }
}
