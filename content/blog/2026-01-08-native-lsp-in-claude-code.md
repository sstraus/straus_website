---
title: "Native LSP in Claude Code, the End of Serena and Workarounds"
date: 2026-01-08
tags: [ai, claude-code, lsp, gopls, development]
---

# Native LSP in Claude Code, the End of Serena and Workarounds

![Stylised illustration: an AI assistant figure plugged directly into a glowing code map with symbol links and references, older tangled adapter cables discarded on the floor.](/img/native-lsp-in-claude-code-cover.png)

In December 2025 Anthropic added native LSP support to Claude Code, with version 2.0.74. For Go development this is a significant change. Serena MCP is no longer necessary for most of what I used it for, and the gopls commands I had documented in CLAUDE.md become optional. This is what changed, how I set it up and where the old approaches still have a place.

## The problem I had

Claude Code navigates code with grep, Glob and file reading. That works, but it becomes noisy when you need to find every real reference to a function rather than every text match, see who implements an interface or jump to a definition inside an external dependency. False positives, partial matches and comments that mention the same name all end up in the context. Until recently I had two ways around it, Serena MCP or teaching Claude the gopls commands through CLAUDE.md. Now there is a third one, official and cleaner.

## The native LSP plugins

Since 2.0.74 Claude Code has an LSP tool, and language support comes through plugins in Anthropic's official marketplace, each of which tells Claude Code how to start a language server. For Go the setup is two commands, and the first one is only needed if the official marketplace is not already registered in your installation.

```
/plugin marketplace add anthropics/claude-plugins-official
/plugin install gopls-lsp@claude-plugins-official
```

The agent then gets operations such as goToDefinition, which jumps to where a function or type is defined even inside external dependencies, findReferences, which returns the real usages of a symbol across the codebase including test files, hover for type signatures and inline documentation, and documentSymbol for the structure of a file at a glance.

There is nothing to configure after the install, Claude uses the tool when it needs it, and there is no bash intermediary in the flow. The plugins are maintained in the official marketplace. The only real downside is that the feature is young, and the first releases had some bugs, such as the tool answering that no server was available while a language server was still starting.

## Serena MCP

Serena is an open source MCP server that sits on top of language servers and exposes symbol-level tools to the agent. The chain is longer, because Claude Code talks MCP to Serena, a Python process, which drives gopls, which reads the codebase. It is usually started through uvx and registered in Claude Code with the claude mcp add command. Its strengths are real. One setup covers more than thirty languages with a uniform interface across them, and it can pre-index a large project. The cost is more moving parts and more breaking points, plus some memory and latency overhead. If you only work in Go, it is now largely redundant.

## My setup

For my work the native plugins are the right choice, simple and effective. There is one plugin per language, so I install the ones for the languages I actually use and leave the rest out, which keeps the setup small and the number of language servers running on my machine under control.

```
/plugin marketplace add anthropics/claude-plugins-official
/plugin install gopls-lsp@claude-plugins-official
/plugin install typescript-lsp@claude-plugins-official
/plugin install pyright-lsp@claude-plugins-official
/plugin install jdtls-lsp@claude-plugins-official
```

The plugins tell Claude Code how to run the language server, but they do not install it, so the binaries have to be on your system. This is easy to miss, because the plugin installs without complaining and the problem only shows up when Claude tries to use the tool.

- Go: `gopls`, with `go install golang.org/x/tools/gopls@latest`
- TypeScript: `typescript-language-server`, with `npm install -g typescript-language-server typescript`
- Python: `pyright`, with `pip install pyright` or `npm install -g pyright`
- Java: `jdtls`, for example with `brew install jdtls`, which needs Java 17 or later

That is all. From there Claude has semantic code navigation without anything else to set up. In practice, most of the time you do not even notice when it uses the LSP tool, you only notice that the answers about your code are more precise.

## What changes in practice

Take a rename of UserService.Create to UserService.CreateUser. With grep, a search for `.Create(` also finds OrderService.Create, os.Create and every other method with the same name, and someone has to filter the results by hand. With the LSP tool, Claude uses findReferences and gets only the call sites of that specific method, with no false positives and no manual filtering. On a refactoring that touches many files, this is the difference between trusting the change and reviewing every hit.

The same applies to other everyday requests. Asking Claude to rename processPayment to handlePayment touches the actual function calls and leaves strings and comments alone. Asking what breaks if the signature of UserService.authenticate changes returns the real usages across the codebase, tests included. Asking where DatabaseConnection.query is actually implemented goes through interfaces and base classes to the concrete implementation, and asking which methods OrderController uses from PaymentService traces the actual calls instead of matching text in the imports. The common thread is that Claude sees the structure of the code, not just text.

## Supported languages

At the time of writing, the official marketplace has LSP plugins for eleven languages. Each one needs its language server installed separately, as described above, and the list covers the mainstream languages most teams work with.

| Language | Plugin | Language server |
|---|---|---|
| Go | gopls-lsp | gopls |
| TypeScript and JavaScript | typescript-lsp | typescript-language-server |
| Python | pyright-lsp | pyright |
| Rust | rust-analyzer-lsp | rust-analyzer |
| Java | jdtls-lsp | jdtls |
| C and C++ | clangd-lsp | clangd |
| C# | csharp-lsp | csharp-ls |
| PHP | php-lsp | intelephense |
| Kotlin | kotlin-lsp | kotlin-lsp |
| Swift | swift-lsp | sourcekit-lsp |
| Lua | lua-lsp | lua-language-server |

## When Serena still makes sense

Less often than before. On huge codebases, where Serena's persistent index might be more efficient, and for languages that the official plugins do not cover, it still has a role. Serena also offers more than navigation, with symbol-level editing tools and its own project memories, which some people rely on. For most developers working in mainstream languages, though, the native plugins cover what matters.

## How symbol indexing works

This is the main architectural difference between the two approaches. Language servers like gopls work on demand. When Claude asks for references, gopls answers from the packages it has loaded and analyzes what it needs at that moment. Since version 0.12 gopls also keeps a compact per-package index in a file cache on disk, so reopening a workspace is faster and memory stays reasonable. Startup is quick, the first query on a cold workspace can be a little slower and the following ones are fast.

Serena can work differently. If you index a project once with its project index command, it keeps a persistent symbol cache that it updates as files change, so the first startup is slower but lookups are fast and the index survives between sessions. That is attractive for huge codebases with constant queries across the whole project, at the cost of a bigger memory footprint and one more piece to maintain. For most projects on-demand analysis is faster overall, because you avoid the upfront cost and pay for analysis only when you actually need it. Pre-indexing starts to win only on very large codebases that are queried continuously.

## What I learned

My own path went from grep and file reading in 2024, which worked but was imprecise, to Serena MCP in 2025, powerful but complex, and finally to native LSP with eleven languages at the end of 2025. Serena did its job. It solved a real problem when Claude Code had no LSP support of its own, and now Anthropic has integrated that capability directly into the product, with plugins for the mainstream languages. Two commands, no MCP server and no JSON configuration. The platform has matured, and for most of my use the simplest option is now also the best one.
