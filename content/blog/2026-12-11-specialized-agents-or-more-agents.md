---
title: "Specialized agents or just more agents?"
date: 2026-12-11
tags: [ai, agents, orchestration, architecture]
---

# Specialized agents or just more agents?

In recent months, a very appealing idea has taken hold: building "teams" of specialized bots. A sales bot, a support bot, a development bot, a review bot. The corporate org chart transferred into the world of agents.

It's a powerful metaphor. It's easy to explain and easy to sell. But operationally, it's often a mistake.

A frontier model doesn't have a "sales brain" and a "technical brain." It has general capabilities that become specialized the moment you give it context, tools, and a clear objective. Real specialization happens almost entirely through the prompt and the task, not through a permanent label on the bot.

When we lock in rigid roles, we introduce unnecessary complexity: more communication between bots, more fragility when one of them crashes or loses context, and more coordination overhead.

The result is a system that resembles a human organization, with all its bottlenecks, instead of leveraging what agents do best: working in parallel on well-defined units of work.

A more robust approach looks different:

- fungible bots (interchangeable)
- well-decomposed tasks with clear dependencies
- an orchestrator that mainly handles logistics (starting, monitoring, rate limits, verification), not role assignment
- routing intelligence that lives in the task graph, not in a "boss bot"

The kind of specialization that would actually make sense is another one entirely: model cost. Using a cheaper, faster model for simple tasks and a more powerful one only where it's truly needed. But in practice, this option is often unavailable or not natively managed by the systems we use.

In short: multiply raw capacity in parallel instead of replicating org charts. The "role" becomes something temporary and contextual (worn by the bot working on that specific task at that moment), not a fixed property of the instance.

This idea isn't new in the open-source world of people building serious agent-coding systems. It's still a minority view compared to the simpler, more reassuring narrative of "specialized bots."

I believe we'll see more systems move in this direction in the coming months, because it scales better, is more resilient, and drastically reduces coordination complexity.

How are you approaching this? Are you building teams of specialized bots or fleets of generalist agents?
