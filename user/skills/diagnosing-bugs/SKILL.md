---
name: diagnosing-bugs
description: Find the cause of a failure before changing code, by first building a command that reproduces it. Use when the user, or a brief handed to you, reports something broken, failing, flaky, throwing, hanging, giving wrong results, or slower than it was, asks why it happens, asks you to fix or deflake it, or points at a red CI, pipeline, or lint job. Skip it when the user already names the fix.
argument-hint: "[<what is broken>]"
---

# Diagnosing Bugs

Diagnose the failure in `$ARGUMENTS`, or the one the user just reported. The job is the cause, everything else it reaches, and a fix that keeps it from coming back.

## Reproduce

Build one command that fails on this bug: it drives the real code path and produces the reported symptom. Read and grep as needed to find how to invoke that path.

For a failing CI or pipeline job, that command already ran. Get its logs with `github:actions-monitor` or `gitlab:ci-monitor`.

For an intermittent failure, repeat the reproduction until it has failed several times, adding parallel load when it only fails on a busy machine, and count the failures. That count is the baseline the fix has to beat.

When nothing you try reaches the bug, stop. Name what you tried and what each attempt could not reach, then ask for an environment where it reproduces, a captured artifact, or permission to add instrumentation.

## Find What Changed

When it used to work, find the change that broke it before hunting for suspects in the current code. Bisect the history against the reproduction, and for an upgraded dependency, read what its new version does differently. When it works in one place and fails in another, diff the two environments. Name the change by commit or version in the report.

## Find the Cause

Change one thing per run. A cause is established when changing it turns the command green.

The error the user sees is often downstream of an earlier failure that the code passed along silently. Follow it back to the first thing that went wrong.

Report one cause. When none is established, say what you ruled out and how, then ask.

## Size It

Before fixing, find everything else the cause reaches. Grep for other code that repeats the same mechanism, and count the records, runs, or users it already affected. Report the count and every sibling site.

## Fix

Fix only when the user asked for a fix. A question about what happened or why, or a request for the cause, ends at Hand Off.

Fix the cause. A change that makes the symptom disappear while the cause stays is not a fix: hiding the error, waiting longer for it, or counting more outcomes as passing. Change a limit only when the work is inherently that slow or variable, and say why.

Fix each sibling site that shares the cause, or name it in the report.

Where the code dropped a failure signal on the way to the symptom, report the failure where it happens, so the next one names its own cause.

Add a test that fails without the fix.

## Hand Off

With the cause established and the fix clear, enter plan mode and map out the implementation. When the user asked what happened, why, or for the cause, without asking for a fix, stop at the cause, its reach, and the plan, and change no files.

## Confirm

Once a fix is in, re-run the original reproduction, not a smaller case built along the way. For an intermittent failure, re-run it at least as many times as it took to fail. Report it fixed only after that command passes, and quote the run.
