"""Local test only. No network, policy edits, application scripts, existing installation or downloaded binary."""
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
PIN = {
    "BomzhikhiReleaseInfo.c": "558efd32fe6cc9c779247b2d8491b5f28705d01207920b81468ebbff626067e6",
    "ReleaseInfoShortcut.cs": "20f79db0aefbdf102f01f21b85d4ad5b42d51ae067dac8ff15afda7371e5ad7a",
}
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def main():
    if sys.argv[1:] not in ([], ["--com-only"]):
        print("No files, commands or arbitrary parameters accepted.", file=sys.stderr)
        return 2
    for name, expected in PIN.items():
        if sha(HERE/name)!=expected:
            print(f"FAIL: unreviewed input {name}; nothing started.",file=sys.stderr); return 1
    if sys.platform!="win32":
        print("UNVERIFIED: verified reviewed sources only; actual Windows Shell required."); return 77
    cl=shutil.which("cl.exe") # trusted local VS Developer Command Prompt only
    csc=Path(os.environ["SystemRoot"])/"Microsoft.NET"/"Framework64"/"v4.0.30319"/"csc.exe"
    if not cl or not csc.is_file():
        print("UNVERIFIED: preinstalled trusted MSVC and .NET Framework 4.x compiler required.");return 77
    env=os.environ.copy()
    for k in ("CL","_CL_","LINK","_LINK_"): env.pop(k,None)
    with tempfile.TemporaryDirectory(prefix="ReleaseInfoQA-build-") as td:
        t=Path(td); exe=t/"BomzhikhiReleaseInfo.exe";harness=t/"ShortcutGate.exe"
        def checked(cmd): subprocess.run(cmd,cwd=t,env=env,check=True,timeout=75,shell=False)
        checked([cl,"/nologo","/W4","/WX","/O1","/MT","/utf-8",str(HERE/"BomzhikhiReleaseInfo.c"),"/Fe:"+str(exe),"/link","/SUBSYSTEM:WINDOWS","user32.lib"])
        checked([str(csc),"/nologo","/warnaserror","/codepage:65001","/optimize+","/target:exe","/out:"+str(harness),"/resource:"+str(exe)+",TrustedNeutralPE",str(HERE/"ReleaseInfoShortcut.cs"),str(HERE/"ShortcutGate.cs")])
        print("trusted build SHA256:",exe.name,sha(exe),harness.name,sha(harness),flush=True)
        return subprocess.run([str(harness),*sys.argv[1:]],cwd=t,env=env,timeout=65,shell=False).returncode
if __name__=="__main__": sys.exit(main())
