---
title: "Supply Chain Attacks Love AI-Assisted Development"
date: 2026-03-24
tags: [ai, security, software-engineering]
---

# Supply Chain Attacks Love AI-Assisted Development

![Stylised illustration: a long conveyor belt of software package boxes feeding a fast robot builder, one box hiding a snake inside.](/img/supply-chain-attacks-love-ai-assisted-development-cover.png)

Every junior developer can now build a full application in an afternoon. AI assistants generate code, suggest packages and wire up integrations, and the barrier to shipping has never been lower. That is genuinely exciting, until you look at what is happening underneath.

## The trust decision nobody makes

When an AI suggests `pip install litellm` or `npm install some-wrapper`, it does not evaluate the dependency graph. It does not check who maintains the package, how many transitive dependencies it pulls in, or whether the supply chain is trustworthy. It suggests what works. The developer accepts because the code runs, and moves on to the next prompt.

This is creating a new category of software, applications assembled from hundreds of packages by people who have never read a line of what they are importing. Not out of laziness, but out of workflow. The AI-assisted development loop optimises for speed and functionality, and security, dependency hygiene and trust evaluation are simply not part of the feedback cycle.

## A few hours, one package, thousands of builds

The LiteLLM incident made this concrete. On March 24, two poisoned releases of a widely used Python package were published to PyPI using a publishing token that had been stolen through an earlier compromise of the Trivy security scanner. They stayed available for about two and a half hours before PyPI quarantined them. Nothing was asked of the victims beyond an ordinary install. Typing `pip install litellm` at the wrong moment was enough.

The package sits close to API keys and model routing by design. It is infrastructure glue that naturally sees the highest-value material in a system, so when you compromise something like this you do not need privilege escalation. The privileges are already there. And nobody installs it in isolation. Frameworks like DSPy pull it in transitively, and the trust boundary expands without the developer even knowing. You are not trusting one maintainer, you are trusting hundreds, recursively.

A couple of hours sounds short until you think about CI/CD. Pipelines run continuously and containers spin up fresh on every job, often installing whatever the latest version is. A window of that length is enough to land inside thousands of builds globally.

## Not smash-and-grab but key harvesting

The payload did not go after application data. It harvested identity material, meaning SSH private keys, cloud credentials for AWS, GCP and Azure, Kubernetes configs and tokens, API keys from environment variables and `.env` files, database passwords and shell history. Where it found a Kubernetes service account, it also tried to spread across the cluster and leave a persistent backdoor. These are long-lived secrets that can be replayed weeks later in a completely different context. The attacker was not trying to win immediately, they were building an inventory.

The discovery was partly accidental. One of the versions used a `.pth` file that runs on every Python startup, and a bug in the launcher turned it into a fork bomb that crashed the machine of a developer who had pulled the package in through an MCP plugin. That crash is what made people look. Most developer machines and CI environments have no outbound monitoring at all, so the exfiltration itself could easily have stayed silent. High privilege and zero observability is exactly backwards.

## An ecosystem designed for velocity, not trust

Python and Node share the same structural problem. Publishing is frictionless, version resolution is dynamic at install time, lockfiles are optional in practice and transitive dependencies are almost never audited. These are trade-offs for velocity, and they made sense when the average developer understood what they were importing. They make less sense when assembly is automated and the assembler has no concept of trust.

The attack surface is also worth more now. Ten years ago, environment variables might hold a database password. Today they hold LLM provider keys, cloud admin roles and access to production models. The stakes changed, but the security model did not.

## Shrinking the trust surface

There is a wide middle ground of glue code and thin wrappers where a dependency adds more attack surface than actual functionality. If a function is 40 lines and stable, copying it into your project is not a technical decision, it is a risk decision. The principle of reuse assumed a trust model that AI-assisted development is quietly dissolving. For everything else, some patterns are becoming baseline rather than optional.

- Pin everything, including transitive dependencies, and treat lockfiles as artifacts rather than suggestions. A version change should be a conscious event, not something that happens because a CI job ran at a different time.
- Separate build-time from run-time environments. The machine that installs dependencies should not have access to production credentials, so that exfiltration there yields nothing useful.
- Assume install-time code has full access to the machine, because it does. Post-install hooks, setup scripts, `.pth` files and dynamic imports are all execution points.
- Minimise what lives in the environment. If your shell history contains secrets or your home directory holds long-lived keys, you are pre-loading the attacker's loot.
- Treat every AI-suggested dependency as a trust decision, not a convenience.

The attacker needed one stolen token, one publish and one widely trusted node in the graph, and that was enough.
