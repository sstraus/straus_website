---
title: From Code to Intent, Why Software Development Is Changing Its Core Model
date: 2026-01-16
tags: [ai, development, intent-based-programming, paradigm-shift]
---

# From Code to Intent, Why Software Development Is Changing Its Core Model

![Stylised isometric illustration: a person on a platform looks at a glowing architectural plan from which light flows down and assembles blocks of code.](/img/from-code-to-intent-cover.png)

For decades programming meant translating ideas into precise instructions. You wrote exactly how the system should behave, and the code was the artifact you reviewed, owned and maintained. That model is not disappearing, but over the last months I have watched it start to break down in ways that matter, mostly because the speed at which implementations can now be produced no longer matches the speed at which humans can write and review them line by line.

## Where code-first thinking gets expensive

Modern software is distributed, adaptive and deeply interconnected. Behaviour emerges from interactions rather than from a single flow, and systems change faster than traditional development cycles allow. I have felt this friction directly. Line by line review slows down when a change spans dozens of files. Code ownership matters less when behaviour depends on dynamic configuration and data orchestration. Technical debt grows not because the code is bad, but because the pace of change forces trade-offs.

The issue is not that we write too much code. It is that writing it instruction by instruction is too slow for what AI-driven development now makes possible. The old mental model still works, but it needs large teams, complex organisation and a lot of coordination. It becomes slow and costly when AI can generate implementations far faster and systems have to evolve continuously instead of through periodic releases.

## Intent-based programming

A different approach is forming around this limitation, which I call intent-based programming. You describe what a system should achieve, under which constraints and with which acceptable trade-offs. You provide architectural guidance and implementation insight, but you do not write every line yourself.

The intent becomes a high-level executable specification. It captures functional requirements, non-functional constraints, security policies, performance goals and architectural direction in one coherent form. Code is still there, but it loses its central role. Implementation becomes a derived artifact that can change over time as long as the declared intent stays satisfied. What counts is not how the system is built at a given moment, but whether its behaviour keeps aligning with the goals and constraints that define it.

## AI as the execution engine

In this model AI is not an assistant that helps you type faster. It is the engine that interprets intent, proposes implementation choices, checks them against constraints and adapts them as conditions change. Calling it a copilot understates what it does. The relationship is less between a developer and a tool and more between a system designer and a runtime that can turn high-level intent into working structures.

The "stochastic parrot" view does not describe what current models do in practice. They hold context across long operations, reason about constraints and make choices that involve trade-offs and consequences. They still fail, sometimes in confident and subtle ways, which is exactly why the rest of this approach depends so much on verification.

## Control moves to intent and validation

Control shifts away from individual lines of code towards the clarity of the intent and the strength of the validation around it. Quality is no longer about how elegant a function looks. It is about how reliably the system fulfils its declared purpose as conditions change.

The skills that make a developer effective change accordingly. Understanding the problem domain matters more than mastery of a specific syntax. Stating intent precisely, with explicit trade-offs, constraints and implementation guidance, becomes a core engineering skill. Validation, observability and reasoning about behaviour over time become as important as writing the implementation used to be. A good prompt in this context is not a chat. It is a form of system design, and it deserves the same rigour.

## Software as declaration

This also changes the nature of software. Instead of something written, released and then patched incrementally, software increasingly becomes something declared and continuously shaped by its environment. Implementation details can move without a redesign, as long as the system stays aligned with its intent. For some classes of systems, where change outpaces manual intervention, I think this is the only approach that scales. For others, with stable requirements and strict certification, the classic model will probably hold for a long time.

## What it means for developers

In my own work the value has moved from instruction to intention, from syntax to semantics, from direct control to defining and verifying complex goals. Agents write most of the code and I review it, and that review is where the real work sits. It takes practice. You learn when a model is about to drift, where its limits are, and which habits prevent problems before they appear. This only works with solid foundations underneath. Test-driven development stops being optional, and you need clear expectations about results, both functionally and in terms of implementation.

The shift is not from caring about implementation to ignoring it. It is from writing implementation to guiding it. You still need deep knowledge of architectural patterns, performance characteristics and maintainability. You need to know what good code looks like in your context and spot quickly when the agent produces something that will not scale or will be painful to maintain. What changes is that this knowledge is expressed as constraints and guidance rather than as explicit instructions.

Today this level of guidance is essential. I expect it to decrease as models improve and absorb what good implementation looks like in specific contexts, so that much of the explicit guidance we give now becomes implicit. We are not there yet, and how fast it happens remains to be seen. In practice this is a disciplined form of vibe coding, and it is not for everyone. Developers who adapt will not stop building software. They will work at a different level, where software is conceived and governed through intent rather than typed line by line.
