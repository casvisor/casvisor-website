import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SiteFooter } from '@/components/site-footer';
import { getMDXComponents } from '@/components/mdx';
import { i18n } from '@/lib/i18n';
import { appName, siteUrl } from '@/lib/shared';
import { blog } from '@/lib/source';

export default async function Page({ params }: PageProps<'/[lang]/blog/[slug]'>) {
  const { lang, slug } = await params;
  const post = blog.getPage([slug]);
  if (!post) notFound();

  const MDX = post.data.body;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.data.title,
    description: post.data.description,
    datePublished: post.data.date,
    url: `${siteUrl}/en${post.url}`,
    publisher: { '@type': 'Organization', name: appName, url: siteUrl },
  };

  return (
    <>
      <main className="mx-auto w-full max-w-3xl px-4 py-12">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        <Link href={`/${lang}/blog`} className="text-sm text-fd-muted-foreground hover:underline">
          ← Blog
        </Link>
        <h1 className="mt-4 text-3xl font-bold">{post.data.title}</h1>
        <p className="mt-2 text-sm text-fd-muted-foreground">{post.data.date}</p>
        <article className="prose mt-8 max-w-none">
          <MDX components={getMDXComponents()} />
        </article>
      </main>
      <SiteFooter lang={lang} />
    </>
  );
}

export const dynamicParams = false;

export function generateStaticParams() {
  return i18n.languages.flatMap((lang) => blog.getPages().map((post) => ({ lang, slug: post.slugs[0] })));
}

export async function generateMetadata({ params }: PageProps<'/[lang]/blog/[slug]'>): Promise<Metadata> {
  const { slug } = await params;
  const post = blog.getPage([slug]);
  if (!post) notFound();

  // Posts exist only in English, so every language prefix points search engines at the English URL.
  return {
    title: post.data.title,
    description: post.data.description,
    alternates: { canonical: `${siteUrl}/en${post.url}` },
    openGraph: { type: 'article', title: post.data.title, description: post.data.description, publishedTime: post.data.date },
  };
}
