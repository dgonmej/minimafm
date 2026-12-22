/*
 * Content Markdown (body of news, events and pages) to HTML.
 * Hand-written HTML is shown as text and only http(s), mailto and tel links are allowed:
 * even though it is written by someone on the team, a stolen account can't inject code into the website.
 */
import { Marked, type Tokens } from 'marked';

export type Heading = { depth: number; slug: string; text: string };

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const slugify = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export function renderMarkdown(source: string) {
  const headings: Heading[] = [];
  const used = new Map<string, number>();

  const marked = new Marked({
    gfm: true,
    renderer: {
      html: ({ text }: Tokens.HTML | Tokens.Tag) => escape(text),
      heading({ tokens, depth, text }: Tokens.Heading) {
        let slug = slugify(text) || 'seccion';
        const n = used.get(slug) ?? 0;
        used.set(slug, n + 1);
        if (n) slug = `${slug}-${n}`;
        headings.push({ depth, slug, text });
        return `<h${depth} id="${slug}">${this.parser.parseInline(tokens)}</h${depth}>\n`;
      },
      link({ href, title, tokens }: Tokens.Link) {
        const text = this.parser.parseInline(tokens);
        if (!/^(https?:|mailto:|tel:|\/|#)/i.test(href)) return text;
        const external = /^https?:/i.test(href);
        return `<a href="${escape(href)}"${title ? ` title="${escape(title)}"` : ''}${external ? ' rel="noopener noreferrer"' : ''}>${text}</a>`;
      },
      image: ({ text }: Tokens.Image) => escape(text),
    },
  });

  const html = marked.parse(source ?? '', { async: false }) as string;
  return { html, headings };
}
