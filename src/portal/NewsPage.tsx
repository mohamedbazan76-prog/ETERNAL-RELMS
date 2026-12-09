import React, { useEffect, useState } from 'react';
import { portalApi } from '../services/portalApi';
import type { NewsArticle } from '../shared/portalTypes';
import { PageBannerHeader, formatDateTime } from './portalHelpers';

const CATEGORIES: ('All' | NewsArticle['category'])[] = [
  'All',
  'Update',
  'Patch Notes',
  'World Event',
  'Community',
];

export const NewsPage: React.FC = () => {
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<'All' | NewsArticle['category']>('All');

  useEffect(() => {
    let active = true;
    portalApi
      .getNews()
      .then((res) => {
        if (active) setArticles(res.articles || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered =
    category === 'All' ? articles : articles.filter((a) => a.category === category);

  return (
    <div>
      <PageBannerHeader
        kicker="Realm Chronicles"
        title="News & World Announcements"
        subtitle="Official patches, realm events, and dispatches from Eldoria Council."
      />

      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                category === cat
                  ? 'border-[#f6d365] bg-[#1e2636] text-[#f6d365]'
                  : 'border-slate-800 bg-[#0e131d] text-slate-300 hover:border-slate-700'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-8 text-sm text-slate-400">
            Loading chronicles...
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-8 text-sm text-slate-400">
            No announcements in this category yet.
          </div>
        ) : (
          <div className="space-y-5">
            {filtered.map((post) => (
              <article
                key={post.id}
                className="rounded-xl border border-slate-800 bg-[#0e131d] p-6 sm:p-8 space-y-3"
              >
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span className="font-semibold text-[#c5a059]">{post.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatDateTime(post.publishedAt)}</span>
                  <span aria-hidden="true">·</span>
                  <span>By {post.author}</span>
                  {post.pinned && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[#f6d365]">Pinned Dispatch</span>
                    </>
                  )}
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#fff7e6]">
                  {post.title}
                </h2>
                <p className="text-sm font-medium text-[#d5cab6]">{post.summary}</p>
                <div className="border-t border-slate-800/80 pt-3 text-sm leading-relaxed text-[#b9b2a4] whitespace-pre-line">
                  {post.content}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
