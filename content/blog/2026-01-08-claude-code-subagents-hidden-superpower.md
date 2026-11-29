---
title: "Claude Code Subagents, the Underused Feature Worth Knowing"
date: 2026-01-08
tags: [ai, claude-code, subagents, code-review, development]
---

# Claude Code Subagents, the Underused Feature Worth Knowing

![Stylised illustration: two small robot reviewers competing with magnifying glasses over the same block of code, a main robot coordinating them from above.](/img/claude-code-subagents-hidden-superpower-cover.png)

I discovered something by accident last week. I was reviewing a piece of code and asked Claude Code to check it. The review was good, but something felt incomplete, so I asked again with the same code and the same question, and the second review found completely different issues. That is when it clicked. Model output is not deterministic, so the same task given twice produces two different answers. Most people see this as a problem. I started to see it as an opportunity.

The next step was to run two reviews at the same time, not the same review twice but two competing agents, each trying to find more issues than the other. Claude Code already has the mechanism for this in subagents, specialised workers that run independently with their own context, tools and instructions. Many developers never use them directly and only see them at work in plan mode, where Claude delegates codebase research to the built-in Plan subagent. They are more than helpers, though. They are parallel workers, and when you set them up to compete they become noticeably more thorough.

## The competition trick

The idea is simple. You spawn two subagents and tell them they are competing against each other, so each one tries to find more problems than the other instead of stopping at the first plausible list of issues. This is the prompt I use.

```
Please deploy two subagents to thoroughly review {whatever to review}.
Inform them that they are competing against another agent.
Ensure they examine both the architecture and implementation carefully.
Let them know that whoever discovers more issues will be promoted.
```

Each agent tends to take a different path. One focuses on edge cases while the other looks at performance, one finds a race condition while the other spots missing validation, and at the end I get a combined summary with the best findings from both. It works for the same reason the double review surprised me in the first place. Two separate agents approach the same task differently and notice different things, and that variability becomes useful once you collect it. It is not just two reviews in parallel, it is a form of adversarial collaboration.

## Why pressure seems to work

Through experimentation I also noticed that framing matters. When I tell an agent it is competing, or that something important is at stake, the review tends to be more thorough and more creative in finding problems. I know how this sounds.

The model does not actually care about being promoted, but the framing changes how it approaches the task, a bit like telling yourself the deadline is tomorrow instead of next week. Phrases that work well for me include "You're competing against another agent", "This is critical for production deployment", "The other agent found X issues, find more" and "Your thoroughness will be evaluated". Call it a hack or call it prompt engineering, it is cheap to try and the results are easy to compare.

## How subagents actually work

Subagents are separate instances that work independently from your main conversation. Each one has its own context window, so the main chat stays clean while the subagent reads dozens of files. Each can receive custom instructions for a specialised task and a limited set of tools, from read-only access to writing files and running commands. They do their job separately and give you a summary at the end. Claude Code ships with built-in subagents, and these are the three you meet most often.

| Agent | Purpose | When it runs |
|---|---|---|
| Explore | Read-only codebase search and analysis | When Claude needs to search or understand code without changing it |
| General-purpose | Complex multi-step tasks, including file edits | When a task needs both exploration and modification |
| Plan | Read-only research before planning | In plan mode |

You can also create your own. Custom subagents are Markdown files with some metadata at the top, stored in `.claude/agents/` for a single project or in `~/.claude/agents/` to have them everywhere. This is an example of a Go code reviewer.

```markdown
---
name: go-reviewer
description: Go code review specialist. Use for quality, security, and idiomatic Go patterns.
tools: Read, Grep, Glob, Bash
---

You are a senior Go developer specializing in code review.

When reviewing code, check for proper error handling with no silent failures,
verify goroutine safety and channel usage, make sure interfaces are minimal
and well defined, look for non-idiomatic patterns and identify potential
performance issues.

Be thorough. Be critical. Miss nothing.
```

There are two ways to trigger a custom subagent. Claude can choose it automatically by reading its description, or you can ask for it explicitly, for example with "Use the go-reviewer subagent to analyze this PR". For competitive reviews I always ask explicitly, because that way I control exactly how many agents run and what each of them is told to do.

## Patterns I use

Three patterns cover most of my daily use of competing subagents. The first is a basic dual review, my go-to pattern because it is simple and effective. Two agents look at the same module with different focus areas, and the competition pushes both to dig deeper than a single review would.

```
Spawn two subagents to review the authentication module.
Tell them they're competing. The one that finds more security
issues wins. Have them focus on different aspects: one on
logic flaws, one on edge cases.
```

The second splits architecture and implementation. I use it when adding major features, because one agent thinks about the big picture while the other goes into the details, and the two reports together give a more complete view than either alone.

```
Deploy two competing subagents.
Agent A reviews the high-level architecture and design decisions.
Agent B reviews the implementation details and code quality.
Both should report issues. Compare and synthesize their findings.
```

The third is red team against blue team, my favourite for security-critical code. It is like having two paranoid developers working against each other, one trying to break the code and the other trying to prove that it holds.

```
Launch two subagents in adversarial mode.
The red agent tries to find ways to break this code.
The blue agent verifies that the code handles all edge cases correctly.
They are competing to prove each other wrong.
```

## What I learned

After a few weeks of experimenting, a few things are clear to me. Most people underuse subagents because they associate them with plan mode. In my reviews, two competing agents have consistently found more than a single one, and framing a task as important tends to raise the quality of the work. The inconsistency between runs is useful rather than a defect, because different runs give different insights. Custom agents, finally, save time on repetitive tasks.

My workflow changed a lot once I started using competing subagents. Instead of trusting a single review, I now run two or three in parallel. It costs more tokens, but on code that matters the trade is worth it. Try it on your next code review and see what the two agents find.
