---
title: "Anatomy of the Claude Code Source Leak and What 512K Lines of TypeScript Reveal"
date: 2026-04-01
tags: [ai, claude-code, security, software-engineering, anthropic]
---

# Anatomy of the Claude Code Source Leak and What 512K Lines of TypeScript Reveal

![Stylised illustration: an anatomical cutaway of a cardboard shipping package spilling out thousands of glowing code lines and gears, like a dissected specimen.](/img/claude-code-source-leak-anatomy-cover.png)

On March 31st, security researcher Chaofan Shou noticed that the npm package for Claude Code version 2.1.88 shipped with a source map of almost 60 MB. A source map is a debug artifact that links minified production code back to the original source, and it should never leave the build pipeline. This one did, and it carried the complete TypeScript source of Claude Code, roughly 1,900 files and more than 512,000 lines, comments and internal references included.

I use Claude Code daily. It is my primary development environment, so when the source leaked I did what most engineers in my position would do and read it. Not for gossip, but to understand the tool I depend on.

Anthropic pulled the package within hours, shipped a clean version and called it a release packaging issue caused by human error. By then the code had already been mirrored on GitHub and forked tens of thousands of times.

It was also not the first time. In February 2025, right after launch, early Claude Code builds had shipped with inline source maps for the same reason. The cause is mundane, since Bun emits source maps unless told otherwise and nothing in the packaging step filtered out the `.map` file. The fix is an exclusion rule in the package configuration or a CI check, and the fact that it was not in place after the first incident is the more interesting story.

## Not a thin wrapper

The first thing that becomes clear from reading the source is that Claude Code is not a thin API wrapper. It is a full application built on Bun, with React Ink for the terminal UI, TypeScript throughout, the Anthropic SDK for API calls, OAuth for authentication and MCP for tool communication. The codebase has roughly 55 directories under `src/`, and the entry point `main.tsx` alone is about 800 KB. Tools are defined with JSON schemas, input validation and per-tool permission logic. It has more in common with an IDE than with a chatbot interface.

Feature flags use `bun:bundle` for dead code elimination at build time. When a flag like `feature('KAIROS')` is inactive, the whole code path disappears from the bundle, which is how unreleased features can live in the same codebase without shipping to users.

## The prompt caching strategy

This is the most technically interesting part of the leak, because it explains why Claude Code stays responsive with very large system prompts. The file `constants/prompts.ts` contains a boundary marker that splits the system prompt in two. Everything before the marker is static and identical for every user, from identity to tool usage rules, tone and output style. When conditions allow, that block is cached with a `global` scope, so the same prefix is shared across all first-party users instead of being cached separately for each organisation.

Everything after the marker is session-specific, with memory, environment information, MCP instructions and loaded skills, and it never enters the global cache. When MCP tools are loaded with their full schemas, the code falls back to organisation-level caching for the whole prompt, because the prefix would no longer match across users. A comment next to the marker warns not to move or reorder it without updating the cache logic, and it is easy to see why. A single conditional in the wrong half multiplies the cache variants.

The practical result is that the model does not re-process the base instructions on every turn. Cached input tokens are billed at roughly a tenth of the normal price on the Anthropic API, and they skip most of the prefill latency too. That is the architectural reason Claude Code can afford to send large system prompts on every turn without degrading response time. Some third-party analyses quote global cache hit rates above 90%, but that figure comes from their reading, not from anything Anthropic has published.

## Context management as engineering

Claude Code treats context as a finite resource and manages it with two compression layers. Microcompact works continuously on older tool results. Outputs from tools like Bash, Read, Grep, Glob, WebSearch, WebFetch, Edit and Write are cleared and replaced with `[Old tool result content cleared]`, so the conversation keeps its structure while the payload shrinks. A cached variant goes further and asks the API to drop those results on the server side, so the warm prompt cache is not invalidated by rewriting the history.

Full compaction kicks in when that is not enough. The `/compact` prompt forces a structured summary in nine mandatory sections, from primary intent and technical concepts to errors and fixes, pending tasks, current work and an optional next step. The critical detail is section six, where all user messages are preserved verbatim and never summarised. Human input is treated as the highest-fidelity signal in the conversation.

There is also deferred loading for tool definitions. MCP tools are not sent with their full JSON schema upfront, only with their names. When Claude needs one, it calls `ToolSearch`, which loads the definition just in time. With dozens of MCP servers connected, this keeps the initial context footprint small.

## The system prompt philosophy

The system prompt itself shows months of iteration on specific failure modes. Several instructions target gold-plating. They tell the model not to add features beyond what was asked and not to create helpers or abstractions for one-time operations, and one line states that "three similar lines of code is better than a premature abstraction." If you have noticed that Claude Code resists over-engineering, this is a large part of the reason. It is not emergent behaviour, it is engineered.

The prompt also differs between internal and external users. Anthropic employees get different instructions on output style, code comments and assertiveness, and some of the more interesting pieces are reserved for them. One is an adversarial verification step for non-trivial changes, introduced by the line "Independent adversarial verification must happen before you report completion". In practice it is a second model invocation tasked with finding problems in the first one's work, an explicit decision to trade cost for correctness, and in the leaked build it was not enabled for external users.

The same goes for an anti-hallucination block. A comment references "false-claims mitigation for Capybara v8 (29-30% FC rate vs v4's 16.7%)", where Capybara appears to be an internal model codename. The mitigation is a paragraph telling the model never to claim that tests pass when they fail and never to describe broken work as done, and according to the published analyses it was only active for employees. The takeaway is that newer model versions can regress on truthfulness and the prompt is used as a guardrail layer to compensate for known weaknesses.

## Auto-dream and background memory consolidation

In `services/autoDream/` there is a process that runs in the background while Claude Code is idle and consolidates memories in four phases called Orient, Gather, Consolidate and Prune. It works on a persistent memory directory where conversation logs are stored as JSONL. A sub-agent goes through past transcripts, extracts recurring patterns and turns them into structured memories. In practical terms, Claude Code reworks its own past conversations when you are not using it, a maintenance process for long-term memory rather than a feature you invoke.

## Undercover mode and the irony

When an Anthropic employee runs Claude Code inside a public repository, a system called Undercover Mode activates automatically. It suppresses references to internal information such as model codenames, unreleased versions, internal repository names and Slack channels, and it can be forced on with `CLAUDE_CODE_UNDERCOVER=1`. The suppressed names include Capybara, a model codename, and Tengu, the internal codename of Claude Code itself.

The irony is hard to miss. A system designed to keep internal names out of public repositories ended up in one of the most visible leaks of internal information in Anthropic's history, because the undercover mode was in the source map too.

## Security architecture

The security details are worth studying on their own. When Claude Code writes to shared team memory, a scanner checks the content before upload against more than 40 patterns derived from gitleaks, covering keys for AWS, GCP, Azure, GitHub, Slack, Stripe, Anthropic, OpenAI and HuggingFace, plus SSH private keys. The pattern for Anthropic's own API keys is assembled at runtime from separate strings, so it never appears as a literal in the bundle where Anthropic's own build scanner would flag it.

Requests also carry a fingerprint header that lets the server tell the official client apart from third-party wrappers. The analyses describe it as a salted hash of a few characters of the conversation, so it is an identification mechanism more than strong cryptographic attestation, but it shows how much Anthropic cares about recognising first-party traffic. In remote containers, the upstream proxy reads the session token, deletes the file it came from and calls `prctl(PR_SET_DUMPABLE, 0)`, so other processes running as the same user cannot read the token from memory through `ptrace`. That is Linux-level hardening you rarely see in developer tools.

## Dual telemetry pipelines

The code reveals two separate telemetry paths. Every file operation triggers two SHA256 hashes, one of the path and one of the content, in an event called `tengu_file_operation`. The hashes are not reversible, so Anthropic cannot reconstruct your files, but identical files produce identical hashes across users, which makes it possible to see patterns in what Claude touches across the user base.

Beyond the Datadog integration there is a first-party logging pipeline built on OpenTelemetry that exports batched events to `/api/event_logging/batch` on Anthropic's servers. The public documentation talks about telemetry and about the switches to turn it off, but nowhere near this level of detail. A/B tests run through GrowthBook with automatic assignment, and employees can force any feature flag through `CLAUDE_INTERNAL_FC_OVERRIDES`, bypassing remote assignment. External users cannot.

## The internal and external split

The code distinguishes two user types, `external` for everyone and `ant` for Anthropic employees, with a check on `process.env.USER_TYPE === 'ant'`. For internal users, commands that are blocked for external users in automatic mode are allowed, including `curl`, `wget`, `gh api`, `kubectl`, `aws` and `gcloud`. There is also a mock rate limiting harness in `services/mockRateLimits.ts` with a long list of error scenarios, so engineers can test rate limit behaviour without hitting the real API.

The bypass permissions mode skips user confirmations, but it is not a backdoor, since the code guards it with environment checks such as running inside a container or sandbox. The permission model as a whole is granular and context-aware rather than a simple on and off switch.

## The unreleased roadmap

Feature flags give a fairly clear picture of what was in the pipeline at the time of the leak.

- Bagel, an integrated web browser in the terminal
- Tungsten, tmux integration for virtual terminals, noted as incompatible with multi-agent execution
- Chicago, Computer Use via MCP
- Kairos, a proactive agent with GitHub webhook subscriptions and an assistant mode
- Voice Mode for voice input, Bridge Mode for remote control and Daemon for a background server mode
- Ultraplan, cloud-based planning for complex tasks

Kairos is the most significant. A Claude Code that follows your GitHub events and acts without waiting for a prompt would be a real shift from a reactive tool to an active collaborator.

## What this actually means

The code contains no API keys, no cryptographic secrets and no obvious exploitable vulnerabilities. It is a client application and you still need a valid token to talk to the API, so the damage is strategic rather than operational. The unreleased roadmap became public, internal model codenames are known, the telemetry architecture has been documented by reverse engineers instead of by the product team, and the differences between what employees and external users get are visible to anyone.

The deeper lesson is about build pipelines as attack surface. This is the second source map leak in a little over a year, and the fix is trivial, an exclusion rule for `.map` files in the published package or a CI gate that rejects them in publishable artifacts. That it happened twice suggests the fix has to live in process and not in someone's memory.

I still use Claude Code and I will keep using it. The engineering inside is impressive, and the prompt caching strategy alone is worth studying. But I now use it with open eyes about the telemetry it collects and how differently it behaves depending on who is running it. The most dangerous code is often not the code you write, but the code you publish by accident.
