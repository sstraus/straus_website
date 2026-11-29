---
title: "MiniMax, Kimi, and the End of the US-Only AI Narrative"
date: 2026-02-13
tags: [ai, benchmarks, minimax, kimi, model-selection]
---

# MiniMax, Kimi, and the End of the US-Only AI Narrative

![Stylised illustration: a globe with several glowing AI towers rising from different continents connected by light, East Asian towers as tall as American ones.](/img/minimax-kimi-multipolar-ai-cover.png)

Last week I was setting up a new agent pipeline for a side project and caught myself doing something I would not have done six months ago. I was reading comments on X about Kimi K2.5's benchmark results next to Claude's, not out of curiosity but out of genuine uncertainty about which model would handle the tool-calling layer better. The better these models get, the higher the expectations grow, and somehow it is never enough.

That moment stuck with me because it broke a habit I did not know I had. For the past year, model selection in my work has been a two-body problem, Anthropic or OpenAI and occasionally Google. The rest was noise, sometimes interesting and sometimes impressive, but not something I would seriously evaluate for production workflows. That assumption no longer holds.

## The numbers that matter

I am not going to walk through every benchmark, because most of them measure things that do not affect how I build software. A handful do matter for teams running AI-driven development pipelines, and on those the results have converged enough to change how you think about model selection. One caveat applies to everything below. These are mostly vendor-reported scores, produced with different harnesses and settings, so small gaps say less than they seem to.

SWE-Bench Verified measures whether a model can fix real bugs in real GitHub repositories, validated by running the project's actual test suite. It is the closest thing we have to a benchmark that reflects day-to-day engineering work.

| Model | Score |
|-------|-------|
| Opus 4.6 | 80.8 |
| MiniMax M2.5 | 80.2 |
| GPT-5.2 | 80.0 |
| Kimi K2.5 | 76.8 |

MiniMax M2.5 is essentially tied with Anthropic and OpenAI. Kimi K2.5 from Moonshot AI sits slightly below the top cluster but in the same performance tier, and for an open-weight model iterating at this speed a gap of four points is strategically small. Its variants tell a deeper story, with 73.0 on SWE-Bench Multilingual and 50.7 on SWE-Bench Pro, which points to robustness well beyond standard English-language repositories.

BFCL evaluates structured tool use and API integration across multiple turns. If you are building agent systems, orchestration layers or anything that chains tool calls, it is the benchmark closest to real-world reliability.

| Model | Score |
|-------|-------|
| MiniMax M2.5 | 76.8 |
| Opus 4.6 | 68.0 |
| GPT-5.2 | 61.0 |

On MiniMax's own numbers the gap is not marginal, and if it holds in practice it means fewer tool-call failures and less corrective scaffolding in production. It is a self-reported multi-turn score, though, so it is worth testing on your own workload before trusting it. Kimi K2.5 has no comparable BFCL score, but it approaches the problem from a different angle. Its Agent Swarm mode coordinates up to 100 parallel sub-agents for decomposition, retrieval and tool chaining. That is a different execution model entirely, and one that single-pass scoring does not capture.

Multi-SWE-Bench measures bug fixing across multiple heterogeneous codebases and languages, testing whether a model generalises beyond the repositories it was likely trained on.

| Model | Score |
|-------|-------|
| MiniMax M2.5 | 51.3 |
| Opus 4.6 | 50.3 |
| Gemini 3 Pro | 42.7 |

MiniMax edges out Opus and clearly outperforms Google here. That matters the moment you move beyond well-known open-source projects into the proprietary, messy codebases most companies actually maintain.

## Where the models diverge

The picture gets more interesting beyond pure code benchmarks. On BrowseComp, which measures multi-step research and reasoning over web content, the ranking shifts.

| Model | Score |
|-------|-------|
| Opus 4.6 | 84.0 |
| MiniMax M2.5 | 76.3 |
| Kimi K2.5 | 74.9 |

Opus leads clearly here. For tasks that require deep comprehension and long-form integration of what the model reads, the western frontier models keep an edge. Kimi and MiniMax are close enough to each other that the difference is noise, and both scores were obtained with context management strategies that discard history when the context fills up.

Humanity's Last Exam with tools evaluates hard, long-horizon reasoning with active tool use, and this is where Kimi made the most noise.

| Model | Score |
|-------|-------|
| Opus 4.6 | 53.1 |
| Kimi K2.5 | 50.2 |
| GPT-5.2 | 45.5 |
| Opus 4.5 | 43.2 |

In Moonshot's own comparison Kimi K2.5 beats GPT-5.2 and Opus 4.5 by a clear margin, and this is where the Agent Swarm design seems to pay off. Tasks that require decomposition, parallel retrieval and multi-step tool chaining play to its structural strengths. Opus 4.6, released at the beginning of February, reports a higher score, so Kimi does not lead outright, but an open model sitting this close to the newest frontier release on agentic reasoning is the real news. For anyone building autonomous systems rather than chat-based copilots, this benchmark matters more than SWE-Bench.

## What this actually means

The pattern is not that one model wins everywhere. Different models win on different workloads, and the winners are no longer exclusively American. MiniMax competes at the top tier for real bug fixing and, on its own numbers, for structured tool orchestration. Kimi is slightly behind on SWE-Bench Verified but strong on agentic reasoning and multilingual generalisation. Anthropic still leads on web research and long-horizon reasoning with tools, and keeps a thin edge on SWE-Bench Verified. OpenAI remains competitive across the board but no longer holds a clear structural margin on engineering-heavy tasks.

For teams building AI-native development platforms, autonomous remediation systems or multi-agent toolchains, model selection is no longer a regional decision. It is a workload decision.

I have been running my entire development workflow through Anthropic for the past year, and I still think Claude is the best general-purpose model for the way I work. But I can no longer say it with the certainty I had six months ago, and I find myself testing alternatives in ways I used to consider a waste of time.

Anthropic still leads with Opus, but the margin is thin and getting thinner. Improving at the top of the performance curve is much harder than catching up from behind, and each extra point on SWE-Bench costs more research, more compute and more time. The challengers do not have that problem yet. They are still on the steep part of the curve, where iteration is fast and gains are large, and if Anthropic's release cadence does not accelerate the lead could evaporate within a few quarters.

The benchmark layer is now multipolar. Defaulting to US-only models without evaluating MiniMax or Kimi for your specific workload means deciding on habit rather than data. 2026 could be the year the map gets redrawn entirely, and it is going to be an interesting race.
