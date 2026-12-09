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

For an intermittent failure, run the command many times (in a loop, or several copies in parallel to add load) and count the failures. That count is the baseline the fix has to beat.

When nothing you try reaches the bug, stop. Name what you tried and what each attempt could not reach, then ask for an environment where it reproduces, a captured artifact, or permission to add instrumentation.

## Find What Changed

When it used to work, find the change that broke it before hunting for suspects in the current code. Walk the history with `git log -p` or `git bisect` against the reproduction, and check dependency bumps against the dependency's changelog and source. When it works in one place and fails in another, diff the two environments. Name the change by commit or version in the report.

## Find the Cause

Change one thing per run. A cause is established when changing it turns the command green.

The error the user sees is often a symptom of an earlier failure that the code swallowed: a failed step whose result is missing further on, a value that was never written, a slow setup step that eats the time budget. Follow it back to the first thing that went wrong.

Report one cause. When none is established, say what you ruled out and how, then ask.

## Size It

Before fixing, find everything else the cause reaches. Grep for other code that repeats the same mechanism, and count the records, runs, or users it already affected. Report the count and every sibling site.

## Fix

Fix only when the user asked for a fix. A question about what happened or why, or a request for the cause, ends at Hand Off.

Fix the cause. A default for the missing value, a longer timeout, a retry, or a looser assertion turns the check green while the failure stays. Raise a timeout only when the work is inherently that slow, and say why.

Fix each sibling site that shares the cause, or name it in the report.

Where the code swallowed an exit code, stderr, or an exception on the way to the symptom, surface it, so the next failure names its own cause.

Add a test that fails without the fix.

## Hand Off

With the cause established and the fix clear, enter plan mode and map out the implementation. When the user asked what happened, why, or for the cause, without asking for a fix, stop at the cause, its reach, and the plan, and change no files.

## Confirm

Once a fix is in, re-run the original reproduction, not a smaller case built along the way. For an intermittent failure, re-run it at least as many times as it took to fail. Report it fixed only after that command passes, and quote the run.
