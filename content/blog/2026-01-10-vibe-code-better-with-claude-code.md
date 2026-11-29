---
title: Building the System Around Claude Code
date: 2026-01-10
tags: [ai, claude-code, vibe-coding, productivity, development]
---

# Building the System Around Claude Code

![Stylised isometric illustration: a developer at a desk at the centre of a control room with floating terminals, a checklist, an archive and several small robots working in parallel, connected to servers and databases.](/img/vibe-code-better-with-claude-code-cover.png)

Vibe coding works, but not the way most people do it. The IDE does not matter much. Cursor, RooCode or a terminal agent like Claude Code, Codex or OpenCode, the tools change every month. What makes the difference between frustrating sessions and productive ones is rarely the prompt. It is the system around the prompt, and how you set up the relationship between you and the model. These are the eight things that, in my experience, actually change the outcome.

## A CLAUDE.md that explains how you work

Before skills, before memory, before anything else, write a `CLAUDE.md` file that explains how you work: your conventions, your preferences, what you hate, what you expect. Claude Code loads it at the start of every session, so it is your chance to turn a generic assistant into something that understands your codebase. Put in your coding style, the architecture patterns you follow, what "done" means in your projects and the things Claude should never do. Keep it short and concrete, because it costs context in every session. This single file prevents more problems than anything else here.

## A tasks file as shared backlog

Chats are terrible backlogs. You lose track of what is done, what is blocked and what comes next. A simple `tasks.md` becomes the source of truth. Claude reads it, updates it and plans against it, and you both look at the same list. This moves state out of the conversation. When the context is compacted or a session restarts, the tasks file is still there, and the classic "what were we doing" problem that kills long sessions mostly disappears.

## Automated feedback

Manual copy and paste breaks the flow. Every time you leave the agent to run a test yourself, you lose momentum. Tests after code changes, linters before commits, formatters and type checkers should run mechanically, and Claude Code hooks are a good place to wire them. The loop becomes simple: Claude proposes a change, the system validates it, and when something breaks the agent sees the error and fixes it. Reasoning stays on design instead of syntax cleanup. For repetitive fixes you can go further with a Ralph Wiggum loop and let Claude iterate until the tests pass.

## Real services via MCP

Claude becomes far more useful when it can talk to real systems. The Model Context Protocol lets you expose APIs, databases, repositories and internal tools in a controlled way. That moves the work from speculative coding to grounded engineering, because the agent can check actual data, query real schemas and verify assumptions. Fewer hallucinations, more changes that respect the intent. The servers I use every day are Context7 for up-to-date library documentation, Chrome DevTools for browser automation and debugging, and Serena for code intelligence and symbol search. Each server also adds tool definitions to the context, so it pays to enable only the ones a project needs.

## Skills used deliberately

Skills are not decoration. They are behavioural constraints. A good skill reduces ambiguity, narrows the solution space and prevents stylistic drift. Instead of restating rules in every prompt, you encode expectations once and they are loaded when the task calls for them. This is how you get consistency across long sessions and complex refactors. I write them for code review standards, test generation patterns, documentation style and the conventions of specific frameworks.

## A memory layer

Stateless prompting kills momentum. A lightweight memory layer stores decisions, conventions, rejected approaches and active assumptions, and feeds them back selectively. The goal is continuity, not perfect recall. When Claude knows why something exists, it stops fighting your architecture and starts extending it. Journal files the agent writes and reads, Beads for structured task memory with dependencies, or a custom MCP server that persists context all work. The format matters less than having something, and almost any persistent memory beats starting fresh every session.

## Several agents on repetitive work

Do not waste the main agent on mechanical tasks. Refactors across many files, test generation for existing code, documentation updates, data migrations and reviews from different angles are good candidates for focused subagents. Parallelism is where AI really saves time. One agent thinks while others grind, and you can run several at once while the main session stays on design decisions. Claude Code subagents make this easy: define the task, let it run, check the results. The cost grows with every agent, so this is worth it only when the work is truly parallel.

## A workspace with multiple terminals

Claude works best inside a real workspace. Several terminals side by side with services, logs, tests and builds, all visible at once. It mirrors how experienced engineers work, where context is spatial and not only textual. The model does better when the environment reflects reality, because it can see what is running and read logs as they happen instead of guessing from fragments. Set up the workspace as you would for a pairing session, because in practice that is what it is.

## What they have in common

None of this is about prompting better. It is about building a system where Claude can do its best work, with persistent context from the instructions file, tasks and memory, real feedback from pipelines and MCP, clear constraints from skills, and throughput from parallel agents. Vibe coding is not about letting a model run wild. It is about creating conditions where it keeps context, stays on track and adds value over time instead of noise. Set up the system first, then let it work, and keep reviewing what comes out.
