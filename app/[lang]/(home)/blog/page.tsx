import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/site-footer';
import { alternates } from '@/lib/seo';
import { getBlogPosts } from '@/lib/source';

export async function generateMetadata({ params }: PageProps<'/[lang]/blog'>): Promise<Metadata> {
  const { lang } = await params;
  return {
    title: 'Blog',
    description: 'Releases and articles about Casvisor, the open-source bastion host.',
    alternates: alternates(lang, '/blog'),
  };
}

export default async function Page({ params }: PageProps<'/[lang]/blog'>) {
  const { lang } = await params;
  const posts = getBlogPosts();

  return (
    <>
      <main className="mx-auto w-full max-w-3xl px-4 py-12">
        <h1 className="mb-8 text-3xl font-bold">Blog</h1>
        <div className="flex flex-col gap-8">
          {posts.map((post) => (
            <Link key={post.url} href={`/${lang}${post.url}`} className="group block">
              <p className="text-sm text-fd-muted-foreground">{post.data.date}</p>
              <h2 className="mt-1 text-xl font-semibold group-hover:underline">{post.data.title}</h2>
              {post.data.description && <p className="mt-2 text-fd-muted-foreground">{post.data.description}</p>}
            </Link>
          ))}
        </div>
      </main>
      <SiteFooter lang={lang} />
    </>
  );
}
