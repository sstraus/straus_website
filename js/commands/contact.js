/**
 * contact command - Display contact information
 */
import { commandRegistry } from './CommandRegistry.js';
import { ContentLoader } from '../content/ContentLoader.js';
import { MarkdownParser } from '../content/MarkdownParser.js';
import { scrollToTopTrick } from '../utils/scrollTrick.js';
import { setPageTitle } from '../utils/pageTitle.js';
import { MetaManager } from '../seo/MetaManager.js';
import { config } from '../config.js';

const contact = {
  name: 'contact',
  description: 'Get in touch',
  usage: 'contact',
  aliases: ['email', 'social'],

  async execute(args, terminal) {
    const { output } = terminal;

    output.print('Loading contact info...', 'system');

    try {
      const markdown = await ContentLoader.load(`${config.paths.content}/contact.md`);
      const html = MarkdownParser.parse(markdown);

      // Update page title for GA tracking
      setPageTitle('Contact');

      // Reset meta tags to default
      MetaManager.resetToDefault();

      // Clear the loading message and render content
      output.clear();
      output.renderHtml(html);
      output.newline();

      terminal.showSuggestions([
        { label: 'about', command: 'about' },
        { label: 'blog', command: 'blog' },
        { label: 'projects', command: 'projects' },
        { label: 'skills', command: 'skills' },
      ]);

      // Trigger scroll-to-top trick if content is long
      scrollToTopTrick(terminal);

      return { success: true };
    } catch (err) {
      return { error: true, message: `Failed to load contact info: ${err.message}` };
    }
  },
};

commandRegistry.register(contact);
