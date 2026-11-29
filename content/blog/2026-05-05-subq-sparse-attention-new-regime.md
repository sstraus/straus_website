---
title: "SubQ and the End of Quadratic Attention, Breakthrough or Familiar Promise"
date: 2026-05-05
tags: [ai, architecture, attention, infrastructure, model-design]
---

# SubQ and the End of Quadratic Attention, Breakthrough or Familiar Promise

![Stylised illustration: a vast grid of glowing connection lines between tokens thinning out into a sparse elegant network, a question mark shaped constellation above.](/img/subq-sparse-attention-new-regime-cover.png)

I have been waiting for this one. Not for SubQ specifically, but for the moment someone would credibly claim to have cracked the quadratic attention problem at frontier scale. Today a startup called Subquadratic launched with $29M in seed funding and a model that, if the claims hold, changes the cost structure of everything we build on top of LLMs.

The pitch is straightforward. Standard transformer models spend much of their compute on relationships between tokens that do not matter. Every token attends to every other token, so doubling the context quadruples the attention cost. This is a big part of why frontier models top out around one or two million tokens, and why many of them degrade well before their advertised limit. It is elegant math that scales terribly.

SubQ replaces it with what the company calls Subquadratic Sparse Attention, or SSA. Instead of evaluating all pairwise interactions, the model learns which ones carry signal, based on content rather than fixed positions, and skips the rest. It is not presented as an approximation of dense attention, but as a different execution model in which compute grows linearly with context length.

## The numbers they are claiming

The headline benchmarks are aggressive. On RULER at 128K tokens, SubQ 1M-Preview scores 95.6% against 94.8% for Claude Opus 4.6, and the company told the press that its run cost about $8 compared with roughly $2,600 for Opus. Its sparse attention is reported to be 52 times faster than FlashAttention at one million tokens while using 63% less compute. At 12 million tokens, the research model is claimed to cut attention compute by almost 1,000 times compared with other frontier models.

On SWE-Bench Verified they report 81.8, slightly ahead of Opus 4.6 at 80.8 and DeepSeek 4.0 Pro at 80.0. On MRCR v2, a benchmark for retrieving and reasoning over several pieces of information spread across a long context, the research result reaches 83 against 74 for GPT-5.5 and 32.2 for Claude Opus 4.7. The production model, verified by a third party, sits at 65.9. These numbers would be remarkable from an established lab. From a seed-stage startup they demand scrutiny.

## Why this is architecturally different

I have written before about efficiency gains in AI infrastructure, from TurboQuant to DeepSeek's MLA and the various advances in quantization. Those are optimizations within the existing paradigm. They make the same computation cheaper. SubQ claims something else, which is not the same computation done faster but less computation needed in the first place. If most token-to-token interactions are irrelevant, then dense attention overcomputes by design, and the question shifts from how big the model can get to how much work is actually needed.

This matters because of what it implies for system design. Today we build entire engineering stacks around the scarcity of context. We chunk documents, build retrieval pipelines, prune aggressively and maintain elaborate indexing systems to compensate for the fact that models cannot see enough at once. We do it not because these approaches are optimal, but because attention makes full-context processing too expensive.

If a model can genuinely work on millions of tokens without the quadratic explosion, much of that infrastructure becomes overhead. You feed the full corpus instead of partial views, keep continuity instead of short sessions with careful context management, and optimize for completeness instead of compression.

The SubQ Code product leans into this directly. It is a command-line coding agent that loads an entire codebase into a single context window, with no chunking, no multi-agent coordination and no retrieval layer. One call, full repository. If it works as described, it removes a whole category of engineering complexity that we have spent the last two years building.

## The skepticism is earned

Here I have to be honest about the history, because we have been here before. Mamba promised linear complexity and delivers it mathematically, but it has underperformed quadratic attention at frontier scale. RWKV followed a similar trajectory. Kimi Linear uses linear attention in three out of four layers but keeps full Multi-head Latent Attention in the remaining quarter, because, as its own paper admits, pure linear attention still struggles with precise memory retrieval and exact copying. DeepSeek Sparse Attention relies on a lightning indexer that still scores every token against the others, so the overall mechanism stays quadratic, only with a much smaller constant.

An analysis published in January concluded that every subquadratic attention mechanism that works in practice either remains quadratic in its real implementation, improving efficiency by only a constant factor, or underperforms on downstream benchmarks at frontier scale. The author's verdict was blunt. These are better seen as incremental improvements to the transformer than as a new architecture.

SubQ claims to break this pattern, with an architecture that is fully subquadratic from first principles, no hybrid fallback to quadratic layers and frontier-competitive benchmarks. If that is true, they have solved a problem that Google, Meta and every major lab have worked on for years, with $29M and a team of eleven PhD researchers and research engineers. That is either extraordinary or implausible, and possibly both.

## The real test

The technical risk is specific and well understood. Sparse selection must be stable. If the model decides a token relationship is unimportant and skips it, but that relationship was critical for the reasoning, the output degrades silently. Dense attention is wasteful but robust, since it never misses a dependency because it computes all of them. Sparse attention is efficient but fragile. Its failure mode is not slowness but subtle reasoning errors that do not show up on standard benchmarks and surface in production under adversarial or unusual inputs.

This is why benchmarks alone cannot validate the architecture. RULER, SWE-Bench and MRCR measure average performance on known distributions, while what matters here is stability at the edges. When the model meets a dependency pattern at three in the morning that the sparse selector did not anticipate, dense attention would compute it anyway and sparse attention might not.

The team behind SubQ is credible, with researchers coming from Meta, Google, Oxford, Cambridge and ByteDance. The CTO, Alex Whedon, previously worked as an engineer at Meta and led generative AI at TribeAI, where he ran more than 40 enterprise implementations. The CEO, Justin Dangel, is a five-time founder, and the investors include early backers of Anthropic and OpenAI. This is not a weekend project.

Credibility and correctness are different things, though. The model is only available in a private beta. Apart from the third-party checks on two of the scores, there has been no independent evaluation yet, and the full technical report is still to come. The production version also scores well below the research version on MRCR, 65.9 against 83, which suggests that the gap between lab results and deployed performance is real and meaningful.

## What changes if it works

If SubQ's architecture holds up under independent evaluation, the implications are not incremental. Cost curves flatten. At a small fraction of the cost of Opus with comparable quality, as the company claims, the economics of LLM-powered systems change for every company running inference at scale. Context stops being something to manage and becomes something to use directly, and much of the retrieval-augmented generation stack, which absorbs significant engineering effort across the industry, turns into an optimization for a constraint that matters far less.

It also introduces a new scaling axis. So far progress has been driven by more parameters and more data. SubQ suggests a third direction, which is reducing the amount of useless work the model does. If that scales, the competition shifts from who has the most GPUs to who wastes the least compute. That is a very different game, and one where incumbents do not necessarily have the advantage.

## Waiting with informed skepticism

I am not going to pretend I know whether SubQ delivers what it promises. The claims are extraordinary, the history of subquadratic attention is full of promising ideas that did not survive contact with frontier scale, and the gap between research and production numbers in their own benchmarks suggests the team knows it is not fully there yet.

The direction is right, though. Dense attention computing every pairwise interaction at quadratic cost is wasteful, and the question was always whether you could be selective without losing critical signal. If SubQ has found a reliable way to do that, it is more than another model release. It would be a structural change in how LLMs use compute.

I have requested early access. When it arrives I will test it the way I test everything, not on benchmarks but on real work. That means loading a full codebase, running a complex refactor and checking whether the output holds up when the context is adversarial rather than cooperative. Until then, cautious attention, which is ironically exactly what SubQ is selling.
