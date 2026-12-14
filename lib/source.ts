import { llms, loader } from 'fumadocs-core/source';
import { lucideIconsPlugin } from 'fumadocs-core/source/lucide-icons';
import { docsRoute } from './shared';
import { i18n } from './i18n';
import { defineCollections, defineDocs } from 'fumadocs-mdx/macro';
import { z } from 'zod';
import { metaSchema, pageSchema } from 'fumadocs-core/source/schema';

// The browser title can name competitors or a use case while the page title stays short for the sidebar.
const docsSchema = pageSchema.extend({
  seoTitle: pageSchema.shape.title.optional(),
});

const docs = defineDocs({
  dir: 'content/docs',
  docs: {
    schema: docsSchema,
    postprocess: {
      includeProcessedMarkdown: true,
    },
  },
  meta: {
    schema: metaSchema,
  },
});

export const source = loader({
  baseUrl: docsRoute,
  i18n,
  source: docs.toFumadocsSource(),
  plugins: [lucideIconsPlugin()],
});

// Blog posts are written in English only and served under every language prefix.
const blogPosts = defineCollections({
  type: 'doc',
  dir: 'content/blog',
  schema: pageSchema.extend({
    date: z.string(),
  }),
});

export const blog = loader({
  baseUrl: '/blog',
  source: blogPosts.toFumadocsSource(),
});

export function getBlogPosts() {
  return [...blog.getPages()].sort((a, b) => b.data.date.localeCompare(a.data.date));
}

export const docsLlms = llms(source, {
  renderPage: async (page) => `# ${page.data.title} (${page.url})

${await page.data.getText('processed')}`,
});
