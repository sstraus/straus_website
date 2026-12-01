/**
 * about command - Display personal profile
 */
import { commandRegistry } from './CommandRegistry.js';
import { ContentLoader } from '../content/ContentLoader.js';
import { MarkdownParser } from '../content/MarkdownParser.js';
import { scrollToTopTrick } from '../utils/scrollTrick.js';
import { setPageTitle } from '../utils/pageTitle.js';
import { MetaManager } from '../seo/MetaManager.js';
import { config } from '../config.js';

const about = {
  name: 'about',
  description: 'Learn about me',
  usage: 'about',
  aliases: ['me', 'profile'],

  async execute(args, terminal) {
    const { output } = terminal;

    output.print('Loading profile...', 'system');

    try {
      const markdown = await ContentLoader.load(`${config.paths.content}/profile.md`);
      const html = MarkdownParser.parse(markdown);

      // Update page title for GA tracking
      setPageTitle('About');

      // Reset meta tags to default
      MetaManager.resetToDefault();

      // Clear the loading message and render content
      output.clear();
      output.renderHtml(html);
      output.newline();

      terminal.showSuggestions([
        { label: 'blog', command: 'blog' },
        { label: 'projects', command: 'projects' },
        { label: 'skills', command: 'skills' },
        { label: 'contact', command: 'contact' },
      ]);

      // Trigger scroll-to-top trick if content is long
      scrollToTopTrick(terminal);

      return { success: true };
    } catch (err) {
      return { error: true, message: `Failed to load profile: ${err.message}` };
    }
  },
};

commandRegistry.register(about);
