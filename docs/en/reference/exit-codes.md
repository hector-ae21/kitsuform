---
title: Exit codes
description: What each exit code of Kitsuform means and which one wins.
---

| Code | Meaning |
| --- | --- |
| 0 | Nothing to do, or `apply` made every change. |
| 1 | There are pending changes or audit findings, or the changes were not confirmed. |
| 2 | Wrong usage or policy, or a project or group has moved. |
| 3 | Authentication or permission: no token, a rejected one, or a group it cannot see. |
| 4 | Something is blocked or could not be read, and nothing worse happened. |
| 5 | GitLab failed: unreachable, errors, rate limit or an unexpected answer. |

Since 1.3.0, running with no arguments shows the help with exit code 0; before it was wrong
usage, 2. Options without a command are still wrong usage.

When several apply, the first of 5, 3, 2, 4, 1, 0 wins.

In a pipeline, the [plan component](../guides/run-in-ci.md) fails the job at 2 or
higher.
