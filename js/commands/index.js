/**
 * Command loader - imports all commands after registry is initialized
 */
import './help.js';
import './clear.js';
import './about.js';
import './blog.js';
import './read.js';
import './skills.js';
import './contact.js';
import './projects.js';
import './zsh.js';
import './agents.js';
import './theme.js';
import { initTheme } from '../utils/theme.js';

// Initialize theme on load
initTheme();
