---
title: "Beads, External Memory for AI Agents"
date: 2026-01-07
tags: [ai, claude-code, beads, task-tracking, development]
---

# Beads, External Memory for AI Agents

![Stylised illustration: a string of glowing beads forming a dependency graph that a robot holds like a memory necklace, git branch lines in the background.](/img/beads-task-tracking-for-ai-agents-cover.png)

I found Beads last week, and it solved a problem I had not managed to fix on my own. It is not a new AI model and not a new IDE, it is a task tracker, but it changes quite a lot in how AI agents handle long projects. The interesting part is not the tool itself but the problem it targets, which is how an agent keeps track of a plan when its context window, its session and sometimes its branch keep changing under it.

## The problem I had

Markdown TODO lists do not work well with AI agents. They work fine for me, because I remember context between sessions and track dependencies in my head, but agents cannot. What kept happening was this. I would be two hundred messages deep in a session, with the agent halfway through my plan, and when I asked what came next it would either hope the markdown TODO was still in its context window, ask me to paste it again or simply guess.

Then I would hit the context limit, switch git branches or close the laptop and come back the next day, and the plan would fall apart. Early tasks were forgotten, and dependencies were just text notes like "TODO: fix auth (blocked on bd-3)". The agent could not actually query what was ready to work on. I was using markdown as write-only memory. The agent could write tasks down but could not read them back in any effective way, which is exactly backwards.

## What Beads actually is

Beads is an issue tracker that lives in git. It behaves like a database but stores everything as files in your repository, so you get both the ability to query tasks and full version control. Think of it as external memory for AI agents, memory they can actually search. Issues are stored as JSONL in a `.beads/` directory, with a local SQLite cache for fast queries and a background daemon that keeps the two in sync. IDs are hash-based, so tasks created on different branches or by different agents do not collide, and every command can output JSON.

The clever part is that dependencies are real relationships, not text. You do not write "blocked by X" in a comment, you create an actual link between tasks. When you find a bug while building a feature, you create an issue and link it with `discovered-from`. The resulting graph shows how the work actually unfolded instead of a flat list, and the agent can ask it which tasks have no open blockers.

## How I use it

The setup is simple. After initializing Beads in the repository, I tell Claude Code "We track work in Beads instead of Markdown. Run bd quickstart to see how." That is all, with no config files, no long explanations and no system prompt. Claude figures it out immediately. It starts running `bd ready --json` to find what is not blocked, creates tasks with `bd create`, updates their status and links dependencies, all without me explaining the commands. It works well because Beads was designed around how agents actually operate.

The first difference is that agents can query instead of just reading. Rather than parsing a markdown file and interpreting text, Claude runs `bd ready --json` and gets a clear list of real data. The second is that sessions stop losing context. When I come back the next day the work is still there, Claude does not need the TODO list pasted again and simply picks up where it left off. The third is that multiple agents stop conflicting. With markdown, two agents fight over the same TODO list and duplicate work, while with Beads both read the same database through git, see what is in progress and pick different tasks.

It also works across machines. Agents on different computers can share the same task database through git, and the hash-based IDs mean that tasks created in parallel do not end up with the same identifier. Finally there is a full history. Every change to a task is recorded with a timestamp and its author, and Claude can read that audit trail. With markdown you would need git blame, and even then you only see changed lines, not that a status went from open to in_progress.

## A real example

Steve Yegge, who built Beads, shared a story that shows how well this works. He installed Beads and Sourcegraph Amp on an old computer and asked the agent to file issues for the decade-old TODO list of Wyvern, a long-running side project of his. In less than thirty seconds Amp understood the system and started filing issues. Half an hour later there were 128 issues, six of them main epics with five sub-epics, and all the dependencies mapped out. He could then ask which top priority tasks were ready to work on and get an immediate, correct answer.

That is the difference. You can create issues fast, update them in batches, split them and merge them, and you always know what is open, what is blocked and what matters most, and your agents know it too. For me this changes how I work on long projects. I can give Claude Code work that takes days, across multiple sessions and git branches, and it does not lose track or ask me to explain everything again. It runs `bd ready --json` and continues.

## How to install it

Installation is the least interesting part, which is a good sign for a tool like this. At the time of writing Beads can be installed through npm, Homebrew or Go, and it runs on Linux, macOS and Windows. Any one of these three commands is enough.

```bash
npm install -g @beads/bd
brew install steveyegge/beads/bd
go install github.com/steveyegge/beads/cmd/bd@latest
```

Then, in your project, `bd init` sets up the `.beads/` directory once and `bd quickstart` prints a short guide to the main workflows, which takes a couple of minutes to read and is also what the agent uses to learn the tool.

## Why this matters

The bottleneck in AI development is increasingly not the models but the infrastructure around them, and in particular how agents keep track of long-term plans without you constantly reminding them. Markdown does not scale, GitHub Issues is built for humans rather than agents and JIRA is too heavy.

Beads targets something different, external working memory for agents. That means data they can query instead of text they have to interpret, memory that survives when you close the laptop, real dependency graphs instead of dependencies written in comments, several agents working without stepping on each other and version control for the tasks themselves. It does all of this while staying small enough that agents learn it just from reading `bd --help`.

This is what useful infrastructure tends to look like, not flashy and not heavily marketed, just solving a real problem that was blocking real work. Beads changed how I work with AI, not because it is exciting but because it removed friction I had stopped noticing. If you use Claude Code, Cursor or any other AI assistant on real projects, task persistence is something you need to solve, and in my experience markdown does not solve it. Beads does, so run `bd quickstart` and watch how Claude behaves when it has a memory it can query.
