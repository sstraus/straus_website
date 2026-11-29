---
title: "I Built Claude's Computer Use Before Claude Did. Then I Forgot to Tell Anyone."
date: 2026-04-05
tags: [ai, claude-code, mcp, macos, automation, agents]
---

# I Built Claude's Computer Use Before Claude Did. Then I Forgot to Tell Anyone.

![Stylised illustration: a sleek desktop computer with robotic hands emerging from the screen, operating its own mouse and keyboard, a glowing border around the display signalling the AI is in control.](/img/mcpmaccontrol-computer-use-before-claude-cover.png)

Every AI lab is racing to ship agentic computer use right now. Anthropic first exposed computer use through its API in late 2024, refined it over the following releases, and in March 2026 brought it to the Mac inside Claude Code and Cowork. The narrative is that an AI driving your desktop is a new frontier.

For me it is not new. I was already using it on my own machine before that launch, with a tool I built myself in Go because I needed it to ship other software. It is called MCPMacControl, it is open source on GitHub under the MIT license, and the story of why it exists is more interesting than the tool itself.

## The problem nobody talks about

When I started building TUICommander, I hit a wall every desktop developer knows. Testing a TUI application is hard, and testing a native macOS app is harder. The web has Playwright, Cypress, Puppeteer and a decade of mature tooling, while the desktop has nothing comparable. You either write brittle AppleScript, pay for commercial QA tools built for the enterprise treadmill, or test by hand at 11 PM before a release and hope for the best.

I tried testing by hand, and it does not scale. Every time I changed a keybinding in TUICommander I had to walk through 20 flows manually, and more than once I shipped a bug because I skipped a flow I thought was unrelated. So I built an MCP server that gives Claude actual eyes and hands on my Mac. Not in a browser but on the whole machine, with Screen Recording and Accessibility permissions and a signed, notarized .app bundle. I wanted Claude to be able to open TUICommander, drive it, read the screen and tell me what broke, and that is what it does now.

## Why the token bill does not explode

A common complaint from people trying computer use out of the box is that it works but the token consumption is brutal, and a long QA session can burn through a serious share of a monthly budget. The reason is simple. Screenshots are large, and vision models charge by image size. I ran into this early and decided the only sane approach was to be aggressive about what gets sent to the model.

MCPMacControl defaults to lossy WebP screenshots at quality 25. That is not a typo. Claude reads UI elements, menus and text fine at that quality, and the files are far smaller than PNG. For small glyphs or icons you can raise the quality to 50 or more on a single call, which you rarely need.

Then there is region capture. Instead of capturing the whole 5K display every time, you capture the 400x300 region where the action is happening. The capture reports how to map its coordinates back, so clicks still land where they should, while the image and the token cost shrink dramatically. Screenshots are also scaled to window point dimensions rather than native pixels, which means a Retina display does not quietly quadruple your bill. None of these choices is clever. They are just the decisions you make when you are the one paying the bill and watching the counter go up in real time.

## The safety layer I care about most

Giving an AI mouse and keyboard control of the machine you are sitting at is unnerving the first time. A misfired keystroke at the wrong moment can type a prompt into your bank tab, and a misplaced click can delete a file. I was not willing to use something like this without knowing exactly when it was acting.

So every automated action produces three signals: a menu bar icon that lights up, a native popover describing the current operation and, the one I insisted on, an orange border flash around the screen together with a sound just before input is sent. You cannot miss it. If I see the flash and did not expect it, I can pull my hands off the keyboard before anything lands.

There is also a less visible check. Before any keystroke goes out, the tool verifies that the target app is actually focused. If Claude asks to type into Xcode but Slack grabbed focus half a second earlier, the input is blocked. This sounds obvious, until you notice how many automation setups do not do it.

## The macOS detail that shaped the architecture

One thing I learned the hard way is that macOS grants Screen Recording and Accessibility permissions per application, not per binary. If you run a plain Go binary from iTerm, macOS attributes the permission to iTerm, not to your binary. Rebuild the binary and the permissions evaporate, switch terminals and you have to grant them again. There is no entry in System Settings for your tool, because as far as macOS is concerned your tool does not exist.

The only way out is to wrap the binary in a signed .app bundle. macOS then gives it its own identity, permissions persist across updates and users can actually manage them. That is why MCPMacControl ships as `/Applications/MCPMacControl.app` rather than as a binary in `/usr/local/bin`. It still talks stdio like any MCP server, and the bundle is purely a permissions trick. I wish someone had told me this before I spent a weekend debugging disappearing permissions.
