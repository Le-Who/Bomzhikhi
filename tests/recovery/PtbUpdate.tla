--------------------------- MODULE PtbUpdate ---------------------------
\* One verified, owned staging tree. Distinct "old" and "new" hash vectors.
\* "part" is a proper subset of an owned tree after interrupted deletion.
CONSTANT AcceptPartialBackup
VARIABLES installing, journal, receipt, live, backup, stage, owner
disk == <<journal, receipt, live, backup, stage, owner>>
vars == <<installing, disk>>
Init ==
    /\ installing = TRUE /\ journal = FALSE /\ owner = TRUE
    /\ receipt = "old" /\ live = "old" /\ backup = "-" /\ stage = "new"

\* Install-PtbPluginUpdate. Only the published receipt survives a restart.
PublishJournal == installing /\ ~journal /\ journal' = TRUE
    /\ UNCHANGED <<installing, receipt, live, backup, stage, owner>>
MoveOld == installing /\ journal /\ live = "old"
    /\ live' = "-" /\ backup' = live
    /\ UNCHANGED <<installing, journal, receipt, stage, owner>>
MoveNew == installing /\ live = "-"
    /\ live' = stage /\ stage' = "-"
    /\ UNCHANGED <<installing, journal, receipt, backup, owner>>
ReplaceReceipt == installing /\ live = "new" /\ receipt = "old"
    /\ receipt' = "new" /\ UNCHANGED <<installing, journal, live, backup, stage, owner>>
Restart == installing /\ installing' = FALSE /\ UNCHANGED disk

\* Recover-PtbPluginUpdate. Re-evaluate the branch from disk after every
\* change, including a crash in recovery. No progress is a stuttering step.
Recovering == ~installing /\ journal
Restage == Recovering /\ receipt = "old" /\ backup = "old" /\ live = "new" /\ stage = "-"
    /\ stage' = live /\ live' = "-"
    /\ UNCHANGED <<installing, journal, receipt, backup, owner>>
Restore == Recovering /\ receipt = "old" /\ backup = "old" /\ live = "-"
    /\ live' = backup /\ backup' = "-"
    /\ UNCHANGED <<installing, journal, receipt, stage, owner>>
DeleteTree(tree) == IF tree = "part" THEN {"-"} ELSE {"-", "part"}
RemoveBackup == Recovering /\ receipt = "new" /\ live = "new"
    /\ (backup = "old" \/ (AcceptPartialBackup /\ backup = "part"))
    /\ backup' \in DeleteTree(backup)
    /\ UNCHANGED <<installing, journal, receipt, live, stage, owner>>
Cleanup == Recovering /\ live = receipt /\ backup = "-"
ClearStage == Cleanup /\ owner /\ stage # "-"
    /\ stage' \in DeleteTree(stage)
    /\ UNCHANGED <<installing, journal, receipt, live, backup, owner>>
ClearOwner == Cleanup /\ owner /\ stage = "-" /\ owner' = FALSE
    /\ UNCHANGED <<installing, journal, receipt, live, backup, stage>>
ClearJournal == Cleanup /\ ~owner /\ journal' = FALSE
    /\ UNCHANGED <<installing, receipt, live, backup, stage, owner>>
Settled == ~installing /\ ~journal
Retry == Settled /\ UNCHANGED vars

Next == PublishJournal \/ MoveOld \/ MoveNew \/ ReplaceReceipt \/ Restart
     \/ Restage \/ Restore \/ RemoveBackup \/ ClearStage \/ ClearOwner \/ ClearJournal \/ Retry
Spec == Init /\ [][Next]_vars /\ WF_vars(Next)

ReceiptSafe == live = receipt \/ (journal /\ receipt = "old" /\ backup = "old")
Completes == <>Settled
RetryStable == [][Settled => UNCHANGED disk]_vars
========================================================================
