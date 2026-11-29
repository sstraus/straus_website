---
title: "The Option+P Trap, Why Claude Code's Model Switcher Doesn't Work on macOS"
date: 2026-01-15
tags: [ai, claude-code, macos, keyboard-shortcuts, troubleshooting]
---

# The Option+P Trap, Why Claude Code's Model Switcher Doesn't Work on macOS

![Stylised illustration: a macOS-style keyboard with one Option key glowing, a small pi symbol floating out of it instead of a menu, inside a terminal window frame.](/img/option-key-model-switcher-cover.png)

When Claude Code added the Option+P shortcut for switching models on the fly, I tried it immediately. The idea is simple. While you are writing a prompt, Option+P opens the model picker and you move between Haiku, Sonnet and Opus without leaving the conversation, which is exactly what you want for cost control. Instead of a model selector I got a π symbol in my terminal, every time. After a few more attempts and a few more Greek letters I assumed the feature was broken and moved on.

The problem kept nagging me, because the savings matter. Starting with Haiku for simple tasks and moving to Sonnet when complexity increases is a sensible workflow, but without the shortcut the alternative was typing /model, which breaks the flow of a prompt you are in the middle of writing. Then I found an issue about it on the Claude Code GitHub tracker and realised I was not alone. Several macOS users had reported the same thing in Terminal.app, iTerm2, the VS Code terminal, Warp and Ghostty, while the same shortcut, as Alt+P, works on Linux and Windows.

## The real problem

It is not really a Claude Code bug, it is a macOS convention. By default, macOS terminals do not treat the Option key as Meta. They treat it as a character modifier, so Option+P produces π, Option+S produces ß and Option+D produces ∂. This is by design and goes back to the original Macintosh, where Option gave access to accented letters and special symbols. Terminals on Linux and Windows send Alt as Meta by default, macOS terminals do not. Claude Code expects to receive Meta+P, but the terminal turns the keystroke into a character before the application ever sees it.

## The fix

Every common macOS terminal has a setting that makes Option behave as Meta. You only need to find it and turn it on. In Terminal.app this is also what the /terminal-setup command of Claude Code changes for you, so if you ran it at some point the shortcut may already work there. Elsewhere you have to do it yourself.

- Terminal.app: Settings > Profiles > Keyboard, enable "Use Option as Meta key".
- iTerm2: Settings > Profiles > Keys, set the left or right Option key to "Esc+".
- VS Code: enable `terminal.integrated.macOptionIsMeta` in the settings.
- Warp: Settings > Features, enable "Left Option key is Meta" or the right one.
- Ghostty: add `macos-option-as-alt = true` to `~/.config/ghostty/config`.

After enabling it, Option+P works as intended. The model picker appears, you can change model in the middle of a conversation, and it is as fast as it should be. There is one trade-off worth knowing. With Option as Meta, that key no longer types special characters in the terminal, and several European keyboard layouts, Italian included, rely on Option for characters like @ and square brackets. This is why some terminals let you give the Meta role to only the left or only the right Option key, which is a reasonable compromise.

## The missing piece

What bothers me is that the application could do more. I use iTerm2, and modern terminals, iTerm2 among them, support extended keyboard protocols that an application can switch on to receive modifier keys in a more precise form. I would have expected Claude Code to take advantage of that, or at least to detect the problem. In the first versions with the shortcut nothing told you why it failed. You pressed Option+P, got a π and concluded the feature did not exist, and many users probably still do not know the model switcher is there. Later releases added a hint for macOS users when Alt shortcuts fail, which helps.

The configuration, however, is still left to the user, along with reading GitHub issues to understand why it does not work.

## The takeaway

Keyboard shortcuts look simple until you realise that every platform handles modifier keys differently, every terminal has its own quirks and users still expect things to just work. The Option+P model switcher is genuinely useful, because moving between Haiku for quick tasks and Sonnet for complex work saves time and money, but only when the keystroke reaches the application. If Option+P produces π on your Mac, now you know why. Enable Option as Meta in your terminal, decide which Option key keeps typing characters, and the switcher will work. It is also a small reminder of why cross-platform terminal applications are harder than they look.
