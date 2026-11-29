---
title: "Building Software Without Writing It First"
date: 2026-01-01
tags: [ai, development, llm, vibe-coding]
---

# Building Software Without Writing It First

![Stylised illustration: an architect shaping a glowing software system from abstract building blocks with hand gestures, while robotic arms fill in the small details.](/img/building-software-without-writing-it-first-cover.png)

Over the past twelve months I have been building software without following a traditional code-first path. I have not abandoned programming. I have shifted my focus from writing code to observing and shaping systems while they are being built. This is not about replacing programming skills, it is about changing where the leverage comes from, and after a year of working this way inside AI-driven development I think it is worth writing down what that actually looks like in practice.

## The beginning

With the rise of modern large language models I saw the potential immediately and started exploring what is often called vibe coding. The space is evolving very quickly. At first it was mostly useful for analyzing or refining small scripts and workflows. Today it is mature enough to support significantly more complex systems, and the distance between those two stages was covered in a surprisingly short time.

## How I work now

I now work almost entirely from the terminal. Every project starts from a concrete need, not from an academic exercise. I spin something up, grow it quickly, test it and inevitably break it, and the real learning happens precisely when something stops working. Errors reveal what I do not yet fully understand, not what I am incapable of doing. I no longer write most code by hand. I work through a large number of prompts of varying complexity, switching between models such as Sonnet and Opus depending on the task and on cost constraints.

The goal is not syntax but understanding how the pieces fit together: data flows, dependencies, failure points and implicit conventions. Reading the generated output carefully is often more educational than writing the code manually. Over time patterns emerge, become reusable and differ in meaningful ways depending on the model in use.

## Tools and models

For me Anthropic is the leader here. It is very expensive, but it is the way to go for reliable results. At the same time it pays to keep an eye on how models and tools evolve. I changed setup many times during the year, because almost every week brings a discovery, a new MCP server or a new IDE that performs better than the others. Right now I am with Claude Code, and I have no idea what I will be using a year from now.

## What I have built

During this period I have built a wide range of things, from personal tools, small internal products and analytical systems to automations, interfaces and prototypes, up to a full application layer that one of my teams is now adapting for production readiness. Some of these projects reached production, others were abandoned without hesitation. Fast discard is part of the process. The value is not the artifact itself but the understanding accumulated along the way.

## The method

The method is consistent. I start with a vague idea and clarify it by asking questions. I define what must exist and what must not, then let the system take shape, intervening only to correct direction and not to micromanage. Throughout, I force the LLM to test, observe and iterate. Each project improves the next one, and successes are recorded and documented as they happen. In practice the LLM handles most of this automatically, which keeps the process fast and low on friction.

## What matters most

Over time it became clear that discipline matters more than raw technical skill. Repeatable rules, clear conventions, automated tests and configurations that persist across projects are the essential elements. The point is not to follow best practices dogmatically but to avoid repeating the same avoidable mistakes. This approach also makes it possible to work from anywhere. The boundary between writing code and using software becomes increasingly blurred, because the system responds, adapts and is guided, and my focus stays on outcomes rather than on syntax.

## A new abstraction layer

Rather than learning a new language, I am learning a new abstraction layer. In the past this was no-code, visual tools connected together with a minimum of code to glue the logic. Today it is interaction with systems capable of building other systems, and the core skill is not memorizing rules but framing problems, providing context and recognizing sound solutions. Over this period I moved from small projects with a few hundred lines of code, like translators and productivity tools, to a multi-backend data abstraction layer that adds up to more than four million lines of code, tests included.

## Continuous learning

Following how the community of engineers working with LLMs evolves accelerates everything. Reddit, Discord and X are my sources, and I spend at least one hour a day keeping up. Studying open source software, taking it apart and adapting it also challenges the assumption that complex architectures are always necessary. Simplicity works more often than expected, and KISS is the first thing in my opening prompt every time.

In many cases the solutions proposed by LLMs go beyond what I learned over decades of experience. They bring new patterns and approaches I would not have considered, or would not have explored for lack of time, and entire stacks get assembled in hours instead of weeks. The result is not perfect, but it is already beyond what all my teams could realistically produce in the same timeframe.

## Language agnostic

The choice of programming language is no longer a limiting factor. Initially I tried to stay within languages I knew well, C#, TypeScript and Python. Eventually it became clear that the language should serve the goal, not my prior familiarity. You do not need to master every nuance of a language, but you do need to understand how systems evolve and which patterns tend to fail. From there, choosing the right language for the product matters more. This is how I moved to Go and Rust, reaching strong productivity within weeks of focused practice.

## Embracing errors

I am not building large-scale, mission-critical infrastructure, so errors are acceptable and often necessary. Each bug exposes a boundary of my understanding and suggests how to avoid it next time. Even seemingly trivial concepts only become obvious when you collide with a real constraint. The key is being explicit about style and expectations, not only about the results but also about how those results should be achieved.

## Practical strategies

This way of working is fundamentally different from traditional programming education. It does not start from abstract exercises but from real systems, and anyone already familiar with architectures, workflows and products will find immediate leverage. These are the practices that made the biggest difference for me.

- Continuous testing, because test-driven development is critical for long-term sustainability.
- Logging everywhere, because logs are the primary way an LLM can observe how the application behaves and apply corrective actions.
- Starting monolithic, because a monolith that can be decomposed later often works best.
- Hexagonal architecture, which was a major turning point for me.

Once you have established your own working framework, no software feels out of reach. You can prompt it, test it, break it and understand it. Naive questions are not a weakness here, they are the engine of progress when there is no external judgment.

## What this is

This is not improvisation, and it is not classical programming either. It is a form of technical competence that does not yet have a precise name, and it does not require perfection, only curiosity and tolerance for failure. The process feels closer to play than to formal study, with rapid exploration, low cost and constant experimentation. Ideas do not need to be good to be useful. They only need to exist long enough to teach something.

Learning in this context means building beyond your current capability and accepting failure before trying again. You need to pick a system, use it seriously and stop searching for the perfect one. In the end what matters is reducing the friction between an idea and its realization, and everything else is noise. Plan, fail, understand, repeat. That is how I am relearning how to work with code.
