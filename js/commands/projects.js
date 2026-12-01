/**
 * projects command - Open the apps portfolio
 */
import { commandRegistry } from './CommandRegistry.js';

const projects = {
  name: 'projects',
  description: 'Browse my apps',
  usage: 'projects',
  aliases: ['apps'],

  async execute(args, terminal) {
    terminal.output.print('Opening projects...', 'system');
    window.location.href = '/apps/';
    return { success: true };
  },
};

commandRegistry.register(projects);
