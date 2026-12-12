---
name: verify-ptb-recovery
description: Check PTB plugin update crash recovery when changing staging, moves, the managed receipt, backup cleanup, or retry behavior in moonlight/use-ptb.ps1.
---

# Verify PTB recovery

Run `powershell.exe -NoProfile -NonInteractive -File tests/ptb-update.qa.ps1` from the repository root on Windows. The fixture imports functions into a temporary installation. Check the exit code and the recovery assertions.

Use pstack `/statechart` with TLC 2.19 from TLA+ tools 1.7.4 on a scratch copy of `tests/recovery/PtbUpdate.tla` and its adjacent `.cfg`. Read the report and graph. The corrected model must satisfy `ReceiptSafe`, `NoDeadlock`, `Completes`, and `RetryStable`. Use `Baseline.cfg` as a negative control. Requiring an intact backup after committing the new receipt leaves recovery stuck after partial deletion.

Check the mapping before relying on the result. `Install-PtbPluginUpdate` publishes the journal and moves the old and new directories. The commit point is the replacement of the receipt in `Write-ExistingJson`. `Recover-PtbPluginUpdate` restores the old version before commit and removes the verified backup after commit. `Clear-PtbPluginStage` removes stage and owner before recovery removes the journal. With no journal, recovery returns without writing.

The model covers one update with distinct verified contents, atomic moves and receipt publication, one writer, and eventual retry progress. It excludes permanent I/O failure, corrupt metadata, power loss, and external edits. Replay any counterexample in the fixture before attributing it to the script. Keep both checks aligned when changing the sequence.

Last reviewed against base `4a57c6b9ad1ee46c387a38efbbe811259fa1c5e8` plus LF-normalized script SHA-256 `3254B9AB2390D5C149D9F134B6BD8A2435185E796B01008B0B2625EEB4C0434F`. Advance this reference only after rechecking the mapping and both results.
