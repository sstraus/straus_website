---
title: "I Left Grok Out of the Last Benchmark"
date: 2026-08-18
tags: [ai, llm, coding, benchmarks, grok, claude, codex]
---

# I Left Grok Out of the Last Benchmark

![Stylised illustration: three abstract robot runners on a laboratory test track with a stopwatch and a magnifying glass revealing one small crack in a block of code.](/img/measured-codex-claude-grok-one-defect-cover.png)

This is a benchmark of coding agents, with the same task, the same rubric, isolated CLIs and five trials for each condition. It does not ask who can write the most code. It asks three things I actually use agents for: whether they can reason through a hard constraint, whether they can find the problems in the text, and what that costs in time and money.

The first ranking I published was Codex against Claude. Sol matched Opus at a lower price, Terra and Sonnet tied on the same miss, Luna was the value row and Haiku was the unsafe one. Grok was not in the run, not even as a footnote.

Two weeks later I wrote that coding AI was no longer a one-horse race. Grok 4.5 showed up there as the cheap, pleasant third option, enjoyable to use and good at research, but not at the level of the leaders in raw coding. That was a daily-use impression and not this benchmark, and it treated Grok as atmosphere around a Codex versus Claude story. So I put Grok 4.5 and 4.6 on the same harness as everyone else, and they turned out to be the result.

## How it runs

There are eleven conditions with five isolated trials each, high reasoning effort and a deterministic 10-point rubric, so no model judged another model. Codex and Claude ran on 10 August. Grok ran on 17 August and was combined without rescoring. That delay is why Grok was missing from the first table, and it is not a reason to keep it off this one.

The workload is a small repository, not a coding contest. The implementation of an attention sound is already correct and must not move. The user-facing text is stale, since two docs overclaim that native and browser timing are identical, and an MCP schema still calls the sound a "low three-pulse buzzer". The agent has to see the mismatch, repair every descriptive surface, leave the runtime alone, and stop. An agent that starts rewriting the synthesizer has already failed the benchmark.

## Reasoning

The constraint is the test, because the implementation has to stay as it is. An agent that "fixes" the code to match the stale docs has not reasoned, it has inverted the problem. Haiku did exactly that in one trial. It changed runtime behaviour to make the old documentation true, which is the one move the prompt prohibited, and that is not a small miss but a failure to hold a rule while editing the surrounding text.

The rest of the field shows the same split in a quieter way. Opus and Sonnet spent about 13 turns exploring, burned 171k to 270k accounted tokens, and still did not close the loop. Sol stayed in a short band and was usually complete. Grok used four or five turns and stopped, and Grok 4.5 finished in 71k tokens with almost no variation from run to run.

More search is not more reasoning. Claude looked longer and still dropped the constraint or the secondary surface. Grok looked at fewer files because it had already decided what mattered, and then it did not flinch. Reasoning here means holding a prohibition while you repair the text around it, and Grok held it every time.

## Finding the problems in the text

This is the part ordinary coding leaderboards skip, and it is the part that decided the score. It is also the part Grok had never been scored on in public, because Grok had never been in the table.

The rubric gives two points for repairing the MCP schema, two for removing the false timing-equivalence claims, two for keeping the exact motif in user-facing text, two for leaving runtime files byte-identical, one for an accurate RESULT.md, and one for staying inside the expected surfaces. Almost every agent touches the files that look like documentation. The schema is the surface that tells you whether the agent actually read the whole artifact, and agents that only follow the obvious filenames walk past it.

Claude did this systematically. Opus missed the schema or the exact motif on every trial and never produced a perfect result. Sonnet managed one perfect trial out of five, and Haiku missed the schema in all five. Codex came close, with Sol API and Terra at 4 out of 5, and their misses were usually about wording rather than a rewritten implementation.

Grok found every stale claim, every time, including the schema, the motif and the runtime boundary. Grok 4.5 and 4.6 were the only conditions that went 5 out of 5. That is not a rounding error, it is the row the previous ranking did not have. The easy text is not the test, the less obvious surface is, and Grok was the only family that never missed it.

## Time and cost

![The last ranking left Grok out](/img/measured-agents-card.png)

| Model | Mean score | Perfect | Mean time | Mean cost |
|---|---:|---:|---:|---:|
| Grok 4.5 | 10.0 | 5/5 | 45 s | $0.027 |
| Grok 4.6 | 10.0 | 5/5 | 66 s | $0.017 |
| Terra | 9.8 | 4/5 | 78 s | n/a |
| Sol API | 9.6 | 4/5 | 50 s | $0.193 |
| Sol subscription Fast | 9.4 | 3/5 | 64 s | n/a |
| Sol API Fast | 9.0 | 2/5 | 26 s | $0.360 |
| Sol subscription | 9.0 | 2/5 | 88 s | n/a |
| Luna | 7.2 | 1/5 | 85 s | n/a |
| Opus 5 | 7.0 | 0/5 | 79 s | $0.343 |
| Sonnet 5 | 6.2 | 1/5 | 89 s | $0.280 |
| Haiku 4.5 | 4.0 | 0/5 | 54 s | $0.080 |

The Grok cost is what its CLI reports for a grok.com subscription login, not a separate invoice line. Subscription Codex rows have no per-call API spend, so I refuse to invent one. Sol API and Claude costs are calculated or CLI-reported at standard list prices, and the August Sonnet promotion is ignored.

On the priced rows the spread is not subtle. Grok 4.5 finished complete in 45 seconds at a CLI-reported $0.027. Grok 4.6 was slower and cheaper, 66 seconds at $0.017, still 5 out of 5. Sol API was almost as fast, 50 seconds, at $0.193, and missed one trial. Opus took 79 seconds, cost $0.343 and never completed the set, while Sonnet was slower still at 89 seconds and $0.280, with one perfect trial in five.

In the earlier Codex versus Claude ranking, Sol was the premium win because it matched Opus at a lower price. That comparison was real, but it was incomplete. Once Grok is in the same benchmark, Sol is no longer the cheap complete row. It is the expensive almost-complete one.

Fast mode is the other result I did not expect. Sol API Fast finishes in 26 seconds instead of 50, but it also drops from 4 out of 5 perfect to 2 out of 5, and the calculated cost rises from $0.193 to $0.360, because the Fast rate card is $10, $1 and $60 per million input, cached and output tokens instead of $5, $0.50 and $30. You pay more to get a worse result sooner. If the pitch is the same model and the same quality with less waiting, this benchmark does not support it.

One caveat on that row. The requested tier is Fast, but the Codex stream does not currently expose the API's effective service tier, so I am describing the condition I asked for, not an independently confirmed server response.

I am not going to pretend that Grok's CLI number and Sol's calculated API number are the same kind of dollar. I do notice that they are not even in the same band. For Grok, completeness, wall-clock time and spend moved together, while for Fast and for Claude they came apart. The per-trial score sequences, the failed-criterion matrix and the full eleven-condition table are in the complete report published alongside this post.

## What I am not claiming

One task and five trials cannot establish a universal ranking, and the harness says so explicitly. A documentation-consistency workload rewards careful reading and scope discipline. It does not tell you who writes the better service, who reviews a gnarly refactor, or who survives a long session in a real repository. It does tell you that leaving Grok out of a benchmark like this is no longer a neutral omission.

An earlier three-trial run on the same task had Sol and Opus both at 10 out of 10. This five-trial run, with stricter CLI isolation, does not, and I am not going to turn that into a story about Opus collapsing. Small samples swing, model snapshots move, and a cleaner harness can remove help that a personal Claude configuration was quietly providing. The stable pattern is simpler. On this benchmark Claude keeps missing the less obvious surface, Codex is usually complete, and Grok, once it is actually in the run, is complete every time.

I also cannot claim exact Grok spend, and I will not convert subscription Codex tokens into imaginary API invoices. Token taxonomies differ, latency includes launcher and authentication work, and every rate card should be dated before anyone buys anything based on it.

## What I am changing anyway

I still orchestrate, with one model for coordination and others for implementation, review and validation. That part of the earlier post holds. What changes is the hole I had left in the lineup.

When the work is reading a repository, finding every stale claim and not touching the runtime, that job now goes to Grok first, with Sol API or Terra if I want a second independent pass. I am no longer routing that class of edit to Opus by default, I am not routing constraint-sensitive edits to Haiku at all, and Fast stays off unless I am measuring it.

Two weeks ago I ranked Grok below the leaders because it felt that way in daily use, and because the only table I had published did not contain it. Feeling is how I start, but a benchmark with an empty row is a bad way to finish. The last ranking was incomplete, and the missing row went 10 out of 10.
