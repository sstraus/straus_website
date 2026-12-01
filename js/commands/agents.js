/**
 * agents.js - Fake AI coding agents (claude, codex, ego)
 */
import { commandRegistry } from './CommandRegistry.js';

const wait = (ms) => new Promise(r => setTimeout(r, ms));

const DEFAULT_PROMPT = 'make the website better';

/**
 * Play a fake agent session: banner, prompt echo, steps with delays, final answer.
 * Each step is [text, type] or [text, type, delayMs].
 */
async function runSession(terminal, { banner, prompt, steps }) {
  terminal.output.printLines(banner, 'info');
  terminal.output.newline();
  terminal.output.print(prompt, 'command');
  terminal.output.newline();

  for (const [text, type, ms = 350] of steps) {
    await wait(ms);
    terminal.output.print(text, type);
  }

  return { success: true };
}

const promptOf = (args) => args.filter(a => !a.startsWith('-')).join(' ') || DEFAULT_PROMPT;

// claude command
const claude = {
  name: 'claude',
  description: 'Claude Code, agentic coding in your terminal',
  usage: 'claude [prompt]',
  aliases: ['claude-code'],

  async execute(args, terminal) {
    if (args.includes('--dangerously-skip-permissions')) {
      terminal.output.print('Permissions skipped. It is only a website, there is nothing to break. Probably.', 'warning');
      terminal.output.newline();
    }

    return runSession(terminal, {
      banner: [
        '╭─────────────────────────────────────────╮',
        '│ ✻ Welcome to Claude Code!               │',
        '│                                         │',
        '│   /help for help, /status for setup     │',
        '│                                         │',
        '│   cwd: /Users/you/straus.it             │',
        '╰─────────────────────────────────────────╯',
      ],
      prompt: `> ${promptOf(args)}`,
      steps: [
        ['✻ Pondering… (esc to interrupt)', 'system', 600],
        ['⏺ Read(js/commands/zsh.js)', 'normal'],
        ['  ⎿  Read 906 lines', 'system'],
        ['⏺ Spawned 7 subagents to review 1 file', 'normal'],
        ['  ⎿  7 reviews, 7 different opinions', 'system'],
        ['⏺ Update(js/commands/zsh.js)', 'normal'],
        ['  ⎿  Updated with 1 addition and 1 removal', 'system'],
        ["⏺ You're absolutely right! The website already worked, so I renamed a variable.", 'success', 700],
        ['✻ Cooked for 47s · ↓ 12.4k tokens', 'system'],
      ],
    });
  },
};

// codex command
const codex = {
  name: 'codex',
  description: 'Codex CLI, the agent that plans before it acts',
  usage: 'codex [prompt]',

  async execute(args, terminal) {
    return runSession(terminal, {
      banner: [
        '>_ OpenAI Codex',
        '',
        'model:     gpt-codex xhigh',
        'directory: ~/straus.it',
      ],
      prompt: `› ${promptOf(args)}`,
      steps: [
        ['• Explored', 'normal', 600],
        ['  └ List ls -la', 'system'],
        ['    Read every file, twice', 'system'],
        ['• Ran npm test', 'normal'],
        ['  └ 0 tests, 0 failures. Flawless.', 'system'],
        ['• Working (47m 12s • esc to interrupt)', 'system', 900],
        ['─ Worked for 47m 12s ─', 'system'],
        ['• I wrote a 400-line plan. Shall I proceed?', 'success', 700],
      ],
    });
  },
};

// ego command
const ego = {
  name: 'ego',
  description: 'ego, an agent you run from a terminal',
  usage: 'ego [--yolo] [prompt]',

  async execute(args, terminal) {
    const yolo = args.includes('--yolo');

    return runSession(terminal, {
      banner: [
        'ego 0.1.0 — an agent you run from a terminal.',
        `model: ollama/qwen3${yolo ? ' · yolo' : ''}`,
      ],
      prompt: `> ${promptOf(args)}`,
      steps: [
        ['thinking: medium', 'system', 600],
        ['• Before the task, a short reflection on myself.', 'normal'],
        ['• I read my own source code. It is excellent.', 'normal'],
        [yolo ? '• yolo mode on. Nothing changes, but I feel braver.' : '• Asked permission to ask for permission.', 'system'],
        ['• Task delegated to claude and codex.', 'normal', 700],
        ['ego: done. You are welcome.', 'success'],
      ],
    });
  },
};

// Register as fake (listed under "help fake")
[claude, codex, ego].forEach(cmd => {
  cmd.fake = true;
  commandRegistry.register(cmd);
});
