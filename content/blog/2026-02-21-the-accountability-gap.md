---
title: "The Accountability Gap"
date: 2026-02-21
tags: [ai, enterprise, saas, governance, accountability]
---

# The Accountability Gap

![Stylised illustration: a cheap fast-built software tower made of blocks by robot cranes, cracking at the base, with a single human holding a pager standing alone beneath it at night.](/img/the-accountability-gap-cover.png)

Over the past weeks I have been speaking with several leaders in enterprise IT, across different industries, company sizes and levels of maturity. The same tension keeps surfacing in every conversation. Publicly, the debate looks technical. People ask whether AI can really replace SaaS, whether companies will rebuild Salesforce, SAP or Office with coding agents, whether vibe coding is good enough for production systems, and whether governance is ready for hundreds of AI agents committing code. After enough private discussions, though, a clearer pattern emerges. The common denominator is not capability, it is accountability.

## The build curve has shifted

AI has materially reduced the marginal cost of building software, and that is no longer hype. With modern coding agents, teams can assemble workflows, internal tools and even structured vertical systems in weeks instead of quarters. I see it in my own work every day, and I hear it from every engineering leader I talk to. The production curve has shifted. What has not shifted at the same speed is the cost of organisational risk.

Enterprise IT leaders are not primarily worried about whether something can be built. They know it can. Many of them already run pilots where AI generates code, tests, infrastructure and even documentation, and the capability gets more real every quarter. The question they keep returning to is a different one, which is who owns the system when it breaks.

## Why SaaS actually won

SaaS did not win because enterprises forgot how to build. It won because it externalised responsibility, meaning uptime, security patches, compliance, audit trails, regulatory updates, support escalation and, perhaps most importantly, political cover when something fails. When your Salesforce instance goes down, that is Salesforce's problem. When your internally built CRM goes down at 2 AM, it is your team's problem, your VP's problem and your name on the incident report.

SaaS bundled software with accountability. The subscription fee was never just for the features, it paid for the transfer of operational risk from the buyer to the vendor. Every enterprise IT leader I have spoken to understands this implicitly, even if they rarely put it in those terms.

## The gap

AI reopens the build option, but it does not automatically repackage the responsibility layer. When an internal AI-built system fails, the liability does not sit with a vendor. It sits with the organisation, with a named executive and with a team that may or may not have the operational maturity to run what it has built. That is why brand and SLAs still matter in enterprise procurement, and why "no one gets fired for buying IBM" is still a real dynamic in 2026, decades after anyone thought IBM was the most innovative option. The risk is not theoretical. It is personal and structural.

I have seen this play out directly. A team builds something impressive with AI in three weeks. It works in staging and handles the demo beautifully. Then it hits production and meets an edge case the original prompts never anticipated. Suddenly there is no vendor to call, no SLA to invoke and no contract forcing someone else to fix it by morning. The team that built it owns it, and they discover at the worst possible moment that building fast and operating reliably are two very different skills.

## The governance surface

There is also a second-order effect that not enough people are talking about. As enterprises experiment with fleets of AI agents generating and committing changes, the governance surface expands quickly. Capability is scaling faster than control frameworks, and hundreds of autonomous or semi-autonomous agents modifying production systems is not just a tooling problem. It is an operating model problem.

Someone has to review what an agent commits and approve the architectural decisions it makes at 3 AM. Someone has to answer for the subtle security vulnerability that passes every automated check but would have been caught by a senior engineer in code review. These are not hypothetical concerns. I hear them in conversations with CTOs and VPs of engineering who are running these pilots right now.

The organisations that figure this out first will have a genuine competitive advantage. But figuring it out means building internal governance infrastructure that is, ironically, about as complex as the SaaS platforms they are trying to replace.

## Two curves diverging

So the debate is not AI versus SaaS. It is about the divergence between two curves, the cost of building, which is collapsing, and the cost of being accountable, which is not. Until those curves realign, enterprises will neither simply abandon SaaS nor blindly internalise everything. What will change is pricing power and expectations. Vendors that relied on inertia and contractual lock-in will struggle, vendors that genuinely absorb operational complexity will stay relevant, and internal teams that choose to build will need to professionalise governance to a level historically associated with platform vendors.

After speaking with several enterprise IT leaders, I am convinced the next battleground is neither model quality nor feature parity. It is operational accountability. AI changes how fast we can build. It does not change who is responsible when something goes wrong, and in enterprise environments that is the variable that actually drives decisions.
