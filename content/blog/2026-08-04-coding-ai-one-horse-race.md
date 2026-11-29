---
title: "Coding AI Is No Longer a One-Horse Race"
date: 2026-08-04
tags: [ai, llm, coding, tooling, orchestration]
---

# Coding AI Is No Longer a One-Horse Race

![Stylised illustration: a horse race where several different stylised mechanical horses run neck and neck, a conductor figure in the stands orchestrating them.](/img/coding-ai-one-horse-race-cover.png)

For a long time Anthropic was the undisputed reference for AI-assisted software development. Today the landscape looks very different. Every few weeks a new model appears that is genuinely competitive, and this is no longer just about Chinese labs trying to catch up.

OpenAI has done an excellent job with Codex and the Sol and Luna models. Beyond benchmark scores, what impressed me most is the overall experience of using them every day. They are fast, responsive and consistently produce high-quality code. In direct comparison I currently find them ahead, mainly because of execution speed and interaction quality, at a comparable cost.

## The metric nobody measures

One aspect that still receives surprisingly little attention is user experience. Benchmarks appear almost daily, but very few people measure what it actually feels like to spend eight or ten hours working with a model. Response latency, reasoning flow, how often you need to rephrase prompts, how well the model keeps context and how pleasant it is to iterate on a complex task all have a huge impact on productivity.

This is also where xAI is making remarkable progress. Since SpaceX, which now owns xAI, teamed up with Cursor and moved to acquire it, Grok 4.5 seems to have improved dramatically. I still don't think it reaches the level of the current leaders in raw coding capability, but the cost is only a fraction of most competitors, it has become genuinely enjoyable to use, and its research capabilities are excellent. That combination makes it much more interesting than benchmark tables alone would suggest.

## The four Chinese models worth watching

Then come what I currently consider the four strongest Chinese models. Kimi K3 is probably the most competitive overall, although its biggest weakness is speed, and it often feels noticeably slower than the alternatives. GLM 5.2 is perhaps the most balanced option, with solid quality and excellent cost efficiency, and it is a very practical model for day-to-day engineering work.

MiniMax M3 and DeepSeek V4 are the two I have not tested deeply enough to draw firm conclusions yet. Both look very promising, especially considering how quickly open-weight models keep improving in efficiency, reasoning and inference speed.

## One orchestrator, many specialists

The interesting part is that I no longer think in terms of choosing a single model. The best results come from combining several models, each with a specific role. I typically use one orchestrator, in my case Sol, to coordinate the workflow, while delegating implementation, research, review and validation to different specialised models depending on their strengths.

The review stage is particularly important. Having independent models validate assumptions, inspect code quality and challenge implementation choices usually produces far more robust results than relying on a single model from start to finish. In professional environments the difference is substantial. You reduce costs, shorten execution time and often get better quality, simply because every model is doing the work it is best suited for.

## Why I built TUICommander

The practical problem then becomes how to orchestrate all these models efficiently. General-purpose AI clients certainly work, but they often hide many of the native capabilities that differentiate providers. This is particularly true for the newest models, which increasingly rely on their own agent frameworks and native tools.

For this reason I built TUICommander, and it has become the environment I use every day. It is more than an orchestrator. It is an AI-first coding environment meant to replace traditional development tools while making multi-model work feel natural. Every provider keeps its native capabilities, agent tools and MCP channels, and TUICommander brings them together into a single workflow, with a set of productivity features built specifically for AI-assisted development.

After working this way for months, I find it difficult to go back. Using the right model for the right task consistently gives me better code, lower costs and faster execution than relying on a single provider. If you work with several models, whether two or ten, TUICommander may be worth a try as a way to orchestrate them without giving up the strengths of their native environments, and I am interested in hearing how it fits into other people's workflows.
