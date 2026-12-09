"""Offline release-entrypoint tests: inert ZIP fixture, only explicitly seeded JSON reads.
The named historical setup is metadata only; these tests never fetch or execute that file.
"""
from contextlib import redirect_stderr, redirect_stdout
from copy import deepcopy
from hashlib import sha256
import importlib.util
import io
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from zipfile import ZipFile

SCRIPT = Path(__file__).resolve().parents[1] / ".github/scripts/verify_ptb_release.py"
spec = importlib.util.spec_from_file_location("ptb_contract_under_test", SCRIPT)
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)

PROJECT = "https://github.com/Le-Who/Bomzhikhi"
SOURCE, TARGET = "ptb-v1.11.1", "ptb-v1.13.0"
OLD = "133e864ab82a9f13d38be1b6ce0f1f7aab4a4b10"
COMMIT = "2" * 40
EXE = "Bomzhikhi-PTB-1.11.1-r3-Windows-Setup.exe"
SETUP_SHA = "82b9897ba7b56f114a7a26b0389daf26877fbd0bcf2e250951a01d29f7116691"
SOURCE_ID, DRAFT_ID = 471755114, 700001233
SP, TP = "/releases/"+str(SOURCE_ID), "/releases/tags/"+TARGET
DP = "/releases/"+str(DRAFT_ID)
def ref(tag,commit):
    return {"ref":"refs/tags/"+tag,"object":{"type":"commit","sha":commit}}
def asset(id, name, sha, size, mime, tag):
    return {"id":id,"name":name,"label":None,"size":size,"state":"uploaded","digest":"sha256:"+sha,
            "content_type":mime,"browser_download_url":f"{PROJECT}/releases/download/{tag}/{name}"}
def info(id,tag,assets,body):
    return {"id":id,"tag_name":tag,"draft":False,"prerelease":True,"html_url":f"{PROJECT}/releases/tag/{tag}",
            "target_commitish":"main","assets":assets,"body":body}

class OfflineRelease(unittest.TestCase):
    def setUp(self):
        self.tmp=TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.z=Path(self.tmp.name)/("Bomzhikhi-PTB-Plugin-"+TARGET[5:]+".zip")
        with ZipFile(self.z,"w") as z:
            z.writestr("manifest.json", json.dumps({"id":"bomzhikhi","version":TARGET[5:],
                       "environment":"desktop","apiLevel":2,"dependencies":["common","spacepack"]}))
            for path in ("index.js","webpackModules/bomzhikhi.js"):z.writestr(path,"// inert synthetic test document\n")
        old=asset(843608253,EXE,SETUP_SHA,5341184,"application/x-msdownload",SOURCE);old["label"]=""
        copied=asset(700003001,EXE,SETUP_SHA,5341184,"application/x-msdownload",TARGET)
        ext=asset(700003002,self.z.name,sha256(self.z.read_bytes()).hexdigest(),self.z.stat().st_size,"application/zip",TARGET)
        self.docs={
            "/git/ref/tags/"+SOURCE:ref(SOURCE,OLD),"/git/ref/tags/"+TARGET:ref(TARGET,COMMIT),
            SP:info(SOURCE_ID,SOURCE,[old],"Archived origin."),
            TP:info(DRAFT_ID,TARGET,[copied,ext],release.note(TARGET)),
        }
        self.requested=[]
    def run_gate(self,expected,*extra,docs=None):
        answers=self.docs if docs is None else docs
        def get(path):
            self.requested.append(path)
            if path not in answers: self.fail(f"Unexpected request outside JSON metadata fixture: {path!r}")
            result=answers[path]
            if callable(result): result=result()
            if type(result) is int: raise release.ReadError(result,path)
            return deepcopy(result)
        out=io.StringIO()
        with patch("socket.socket.connect",side_effect=AssertionError("real network")), \
             patch("subprocess.Popen",side_effect=AssertionError("external process")), \
             redirect_stdout(out),redirect_stderr(out):
            rc=release.main(["--tag",TARGET,"--commit",COMMIT,"--zip",str(self.z),*extra],get=get)
        self.assertEqual(rc,expected,out.getvalue())
    def test_complete_published_is_only_zero(self):
        self.run_gate(0)
        self.assertIn(TP,self.requested);self.assertIn(SP,self.requested);self.assertIn("/git/ref/tags/"+TARGET,self.requested)
    def test_first_publication_and_http_failures_never_succeed_or_write(self):
        for status in (404,403,429,503,0):
            with self.subTest(status=status):self.run_gate(1,docs={**self.docs,TP:status})
    def test_explicit_complete_draft_is_distinct_from_published(self):
        draft={**self.docs[TP],"draft":True}
        self.run_gate(2,"--draft-id",str(DRAFT_ID),docs={**self.docs,TP:404,DP:draft})
        self.run_gate(1,"--draft-id",str(DRAFT_ID),docs={**self.docs,TP:404,DP:{**draft,"assets":draft["assets"][1:]}})
        self.run_gate(1,"--draft-id",str(DRAFT_ID+1))  # a published tag does not authorize another draft ID
        self.run_gate(0,"--draft-id",str(DRAFT_ID))    # already published, not a pending draft
    def test_reused_setup_requires_original_exact_identity(self):
        for key,value in (("id",843608254),("name","new-setup.exe"),("size",5341183),("digest","sha256:"+"3"*64),
                          ("state","new"),("content_type","text/plain")):
            with self.subTest(key=key):
                docs=deepcopy(self.docs);docs[SP]["assets"][0][key]=value;self.run_gate(1,docs=docs)
    def test_published_download_url_is_the_unambiguous_url_used_by_the_old_updater(self):
        for endpoint,i in ((SP,0),(TP,0),(TP,1)):
            for forged in ("https://example.invalid/file",None,
                           f"{PROJECT}/releases/download/untagged-deadbeef/{self.docs[endpoint]['assets'][i]['name']}"):
                with self.subTest(endpoint=endpoint,i=i,url=forged):
                    docs=deepcopy(self.docs);docs[endpoint]["assets"][i]["browser_download_url"]=forged
                    self.run_gate(1,docs=docs)
        # Some genuine draft snapshots use the untagged download spelling. It never qualifies published assets.
        draft=deepcopy(self.docs[TP]);draft["draft"]=True
        for a in draft["assets"]:a["browser_download_url"]=f"{PROJECT}/releases/download/untagged-deadbeef/{a['name']}"
        self.run_gate(2,"--draft-id",str(DRAFT_ID),docs={**self.docs,TP:404,DP:draft})

    def test_zip_boundary_matches_historical_updater(self):
        cap=4*1024*1024
        def pack(n):
            with ZipFile(self.z,"w") as z:
                z.writestr("manifest.json",json.dumps({"id":"bomzhikhi","version":TARGET[5:],"apiLevel":2,
                           "environment":"desktop","dependencies":["common","spacepack"]}))
                z.writestr("index.js","// inert")
                z.writestr("webpackModules/bomzhikhi.js",b" "*n)
        pack(0);overhead=self.z.stat().st_size
        for size,expected in ((cap,0),(cap+1,1)):
            pack(size-overhead);data=self.z.read_bytes();self.assertEqual(len(data),size)
            docs=deepcopy(self.docs);docs[TP]["assets"][1].update(size=size,digest="sha256:"+sha256(data).hexdigest())
            self.run_gate(expected,docs=docs)
    def test_target_asset_shape_and_locally_built_zip_digest(self):
        for i in (0,1):
            for key,value in (("name","incorrect.zip"),("size",8192),("digest","sha256:"+"4"*64),("state","new")):
                with self.subTest(asset=i,key=key):
                    docs=deepcopy(self.docs);docs[TP]["assets"][i][key]=value;self.run_gate(1,docs=docs)
        docs=deepcopy(self.docs);docs[TP]["assets"].append(dict(docs[TP]["assets"][0],id=700003099))
        self.run_gate(1,docs=docs)
        self.z.write_bytes(b"another fixture, same local basename")
        self.run_gate(1)
    def test_tag_commit_origin_and_release_booleans(self):
        for endpoint,field,value in ((TP,"tag_name",SOURCE),(TP,"prerelease",False),(SP,"draft",True),
                                      (SP,"id",SOURCE_ID+1),("/git/ref/tags/"+TARGET,"object",{"type":"commit","sha":"9"*40})):
            with self.subTest(endpoint=endpoint,field=field):
                docs=deepcopy(self.docs);docs[endpoint][field]=value;self.run_gate(1,docs=docs)
        # A tag can change after the first read; a completed read on the previous ref must not certify it.
        path="/git/ref/tags/"+TARGET
        successive=iter([self.docs[path],ref(TARGET,"9"*40)])
        self.run_gate(1,docs={**self.docs,path:lambda: next(successive)})
    def test_missing_setup_or_extension_never_complete(self):
        for idx in (0,1):
            with self.subTest(removed=idx):
                docs=deepcopy(self.docs);docs[TP]["assets"].pop(idx);self.run_gate(1,docs=docs)
    def test_misleading_copied_setup_label_and_body(self):
        docs=deepcopy(self.docs);docs[TP]["assets"][0]["label"]="New full 1.13.0 installer";self.run_gate(1,docs=docs)
        intro=release.note(TARGET)
        body=intro+"\n\n### Что изменилось\n- Сохранена выбранная тема."
        self.run_gate(0,docs={**self.docs,TP:{**self.docs[TP],"body":body}})
        false_intro=f"New full 1.13.0 installer: {EXE}; update: {self.z.name}."
        for notes in ("",false_intro,"<!-- "+intro+" -->",false_intro+"\n\n"+body,"Новые возможности\n\n"+body):
            docs=deepcopy(self.docs);docs[TP]["body"]=notes;self.run_gate(1,docs=docs)
    def test_print_notes_cli_offline_without_credentials(self):
        # For this one genuine subprocess, deny all network/child programs inside the interpreter.
        t=Path(self.tmp.name)
        (t/"sitecustomize.py").write_text("import sys\ndef deny(ev,args):\n if ev.startswith('socket.') or ev=='subprocess.Popen': raise RuntimeError('external access in note-only mode')\nsys.addaudithook(deny)\n")
        env={"PATH":os.defpath,"PYTHONPATH":str(t),"HOME":str(t),"PYTHONDONTWRITEBYTECODE":"1","PYTHONIOENCODING":"utf-8",
             **({k:os.environ[k] for k in ("SystemRoot","WINDIR") if k in os.environ})}
        p=subprocess.run([sys.executable,str(SCRIPT),"--print-notes",TARGET],env=env,cwd=t,
                         capture_output=True,text=True,encoding="utf-8",timeout=8,check=False)
        self.assertEqual(p.returncode,0,p.stderr)
        self.assertEqual(p.stdout.strip(),release.note(TARGET).strip())
        self.assertIn(EXE,p.stdout);self.assertIn(self.z.name,p.stdout)
if __name__=="__main__":unittest.main(verbosity=2)
