import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, LifeBuoy, Search, Send, ShieldCheck } from 'lucide-react';
import type { VocationId } from '../shared/gameData';
import { PLAYABLE_VOCATION_ORDER, formatVocationsLabel, getVocationDisplayName } from '../shared/portalCatalog';
import { filterSpellsByQueryAndVocation, getBreadcrumbTrail } from '../shared/portalShowcase';
import type { PublicAccount, SupportTicket } from '../shared/portalTypes';
import { portalApi } from '../services/portalApi';
import { formatDateTime, PageBannerHeader } from './portalHelpers';

interface SupportPageProps {
  account: PublicAccount | null;
  onNavigate: (path: string) => void;
}

const FAQS = [
  {
    q: 'How do I claim my character after registering on the portal?',
    a: 'Open Account Management after logging in and create up to the realm limit of characters. Clicking Play launches directly into Eldoria Citadel with that character synced to your account.',
  },
  {
    q: 'How do spells work in combat?',
    a: 'Cast vocation spells with hotkeys 1–8, H (Solis Mend), or by typing incantation words such as "exura", "exori ico", "exori mort", "exevo mas flam", or "exevo mas frigo" directly in Local chat.',
  },
  {
    q: 'What happens if my character dies outside Eldoria Protection Zone?',
    a: 'You respawn safely at Eldoria Temple. A small XP and gold penalty applies based on how many Temple Blessings you carry from Master Aldric.',
  },
  {
    q: 'How do I trade items or bank my gold safely?',
    a: 'Speak with Treasurer Thorne at Royal Bank to deposit gold, Vaultkeeper Garrik at Eldoria Vault for item storage, or use the Social drawer to open secure two-player trades.',
  },
];

export const SupportPage: React.FC<SupportPageProps> = ({ account, onNavigate }) => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [authorName, setAuthorName] = useState(account?.username || '');
  const [contactEmail, setContactEmail] = useState(account?.email || '');
  const [category, setCategory] = useState<SupportTicket['category']>('Gameplay');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);
  const [spellVocFilter, setSpellVocFilter] = useState<'all' | VocationId>('all');
  const [spellQuery, setSpellQuery] = useState('');

  const filteredSpells = useMemo(
    () => filterSpellsByQueryAndVocation(spellVocFilter, spellQuery),
    [spellVocFilter, spellQuery]
  );

  useEffect(() => {
    if (account) {
      setAuthorName(account.username);
      setContactEmail(account.email);
      portalApi
        .listMyTickets()
        .then((res) => setTickets(res.tickets || []))
        .catch(() => {});
    } else {
      setTickets([]);
    }
  }, [account]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSubmittedNotice(null);
    try {
      const res = await portalApi.submitTicket({
        authorName: authorName.trim(),
        contactEmail: contactEmail.trim(),
        category,
        subject: subject.trim(),
        message: message.trim(),
      });
      setSubmittedNotice(`Support ticket #${res.ticket.id.slice(-6)} received. Game Masters will review it shortly.`);
      setSubject('');
      setMessage('');
      if (account) {
        setTickets((prev) => [res.ticket, ...prev]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit support ticket.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageBannerHeader
        kicker="Help Desk & Manual"
        title="Support & Realm Guides"
        subtitle="Controls reference, spell words compendium, rules of conduct, and direct support tickets."
        breadcrumbs={getBreadcrumbTrail('/support')}
        onNavigate={onNavigate}
      />

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-10">
        {/* Controls & Spell Guide */}
        <section className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-5 space-y-4">
            <div className="flex items-center gap-2 font-display text-lg font-bold text-[#fff7e6]">
              <BookOpen className="h-4 w-4 text-[#f6d365]" />
              <span>Controls Reference</span>
            </div>
            <div className="grid gap-2 text-xs text-[#cbbda4]">
              <div className="flex justify-between border-b border-slate-800/70 py-1.5">
                <span className="text-white font-medium">Movement</span>
                <span className="font-mono-num">WASD / Arrows / Click Ground / Touch Stick</span>
              </div>
              <div className="flex justify-between border-b border-slate-800/70 py-1.5">
                <span className="text-white font-medium">Target &amp; Attack</span>
                <span className="font-mono-num">Left-Click Target · Space / Right-Click Attack</span>
              </div>
              <div className="flex justify-between border-b border-slate-800/70 py-1.5">
                <span className="text-white font-medium">Cycle Target / Loot</span>
                <span className="font-mono-num">Tab (Next Monster) · E (Open Corpse / Pickup)</span>
              </div>
              <div className="flex justify-between border-b border-slate-800/70 py-1.5">
                <span className="text-white font-medium">Spells</span>
                <span className="font-mono-num">H (Mend) · 1–8 (Vocation Spells)</span>
              </div>
              <div className="flex justify-between border-b border-slate-800/70 py-1.5">
                <span className="text-white font-medium">Panels</span>
                <span className="font-mono-num">B (Backpack) · K (Skills) · M (World Map)</span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-white font-medium">Diagnostics</span>
                <span className="font-mono-num">F3 (FPS &amp; Performance Overlay)</span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-5 space-y-4">
            <div className="flex items-center gap-2 font-display text-lg font-bold text-[#fff7e6]">
              <ShieldCheck className="h-4 w-4 text-[#f6d365]" />
              <span>Eternal Realms Code of Conduct</span>
            </div>
            <ul className="space-y-2 text-xs text-[#b9b2a4] leading-relaxed">
              <li>1. Respect fellow players across Global, Trade, and Local channels. Harassment or impersonation of Game Masters is prohibited.</li>
              <li>2. Automated macros, packet tampering, or exploiting server bugs results in account suspension. Report issues promptly via the ticket form below.</li>
              <li>3. Protect your account password and one-time Recovery Key; administrators will never ask for your credentials.</li>
              <li>4. Guild names and character names must stay appropriate for a public fantasy community.</li>
            </ul>
          </div>
        </section>

        {/* Spells Table with Vocation Tabs & Search */}
        <section className="rounded-xl er-surface overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800 px-5 py-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#fff7e6]">
                Incantations &amp; Spells ({filteredSpells.length})
              </h2>
              <p className="text-xs text-slate-400">
                Filter by class or search incantation words (for example, exura or mas flam).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-[#080b11] p-1">
                <button
                  type="button"
                  onClick={() => setSpellVocFilter('all')}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                    spellVocFilter === 'all'
                      ? 'bg-[#b8914c] text-[#090c12]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  All
                </button>
                {PLAYABLE_VOCATION_ORDER.map((vid) => (
                  <button
                    key={vid}
                    type="button"
                    onClick={() => setSpellVocFilter(vid)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                      spellVocFilter === vid
                        ? 'bg-[#b8914c] text-[#090c12]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {getVocationDisplayName(vid)}
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  aria-label="Filter spells by name or incantation"
                  value={spellQuery}
                  onChange={(e) => setSpellQuery(e.target.value)}
                  placeholder="Search spell or words..."
                  className="w-full rounded-lg border border-slate-700 bg-[#080b11] py-1.5 pl-8 pr-3 text-xs text-white outline-none focus:border-[#c5a059]"
                />
              </div>
            </div>
          </div>
          <div className="overflow-x-auto">
            {filteredSpells.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-slate-400">
                No spells match that class and query.
              </div>
            ) : (
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="border-b border-slate-800 bg-[#0b1019] text-xs uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Spell</th>
                    <th className="px-4 py-3">Words</th>
                    <th className="px-4 py-3">Vocations</th>
                    <th className="px-4 py-3 text-right">Min Lv</th>
                    <th className="px-4 py-3 text-right">Mana</th>
                    <th className="px-4 py-3 text-right">CD</th>
                    <th className="px-4 py-3 text-right">Range</th>
                    <th className="px-4 py-3">Effect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredSpells.map((sp) => (
                    <tr key={sp.id} className="hover:bg-[#121927]">
                      <td className="px-4 py-2.5 font-medium text-white whitespace-nowrap">{sp.name}</td>
                      <td className="px-4 py-2.5 font-mono-num text-[#f6d365] whitespace-nowrap">{sp.words}</td>
                      <td className="px-4 py-2.5 text-xs text-[#cbbda4]">
                        {formatVocationsLabel(sp.vocations)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-num text-slate-300">{sp.minLevel}</td>
                      <td className="px-4 py-2.5 text-right font-mono-num text-sky-300">{sp.manaCost}</td>
                      <td className="px-4 py-2.5 text-right font-mono-num text-amber-300 whitespace-nowrap">{(sp.cooldownMs / 1000).toFixed(1)}s</td>
                      <td className="px-4 py-2.5 text-right font-mono-num text-slate-300 whitespace-nowrap">{sp.range > 0 ? `${sp.range}m` : 'Self'}</td>
                      <td className="px-4 py-2.5 text-xs text-slate-400">{sp.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* FAQ + Ticket Form */}
        <section className="grid gap-8 lg:grid-cols-12 items-start">
          <div className="lg:col-span-5 space-y-3">
            <h2 className="font-display text-xl font-bold text-[#fff7e6]">Frequently Asked Questions</h2>
            <div className="space-y-2.5">
              {FAQS.map((item, idx) => {
                const open = openFaq === idx;
                return (
                  <div key={item.q} className="rounded-xl border border-slate-800 bg-[#0e131d] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(open ? null : idx)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left text-sm font-medium text-[#fff7e6] hover:bg-[#121927]"
                    >
                      <span>{item.q}</span>
                      {open ? (
                        <ChevronUp className="h-4 w-4 shrink-0 text-[#c5a059]" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                      )}
                    </button>
                    {open && (
                      <div className="border-t border-slate-800/80 px-4 py-3 text-xs text-[#b9b2a4] leading-relaxed">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-7 space-y-6">
            <form
              onSubmit={handleSubmit}
              className="rounded-xl border border-slate-800 bg-[#0e131d] p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center gap-2 font-display text-xl font-bold text-[#fff7e6]">
                <LifeBuoy className="h-5 w-5 text-[#f6d365]" />
                <span>Submit Support Ticket</span>
              </div>

              {error && (
                <div className="rounded-lg border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs text-red-200">
                  {error}
                </div>
              )}
              {submittedNotice && (
                <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-3 py-2 text-xs text-emerald-200">
                  {submittedNotice}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs text-[#cbbda4] mb-1">Name</label>
                  <input
                    type="text"
                    required
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    placeholder="Your name or character"
                    className="w-full rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-sm text-white outline-none focus:border-[#c5a059]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#cbbda4] mb-1">Contact Email</label>
                  <input
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-sm text-white outline-none focus:border-[#c5a059]"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs text-[#cbbda4] mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as SupportTicket['category'])}
                    className="w-full rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-sm text-white"
                  >
                    <option value="Gameplay">Gameplay</option>
                    <option value="Account">Account</option>
                    <option value="Bug Report">Bug Report</option>
                    <option value="Player Report">Player Report</option>
                    <option value="Payment / Billing">Payment / Billing</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#cbbda4] mb-1">Subject</label>
                  <input
                    type="text"
                    required
                    minLength={4}
                    maxLength={120}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Brief summary..."
                    className="w-full rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-sm text-white outline-none focus:border-[#c5a059]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#cbbda4] mb-1">Details</label>
                <textarea
                  rows={4}
                  required
                  minLength={10}
                  maxLength={2000}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe your question, character name, or bug reproduction steps..."
                  className="w-full rounded-lg border border-slate-700 bg-[#080c13] px-3 py-2 text-sm text-white outline-none focus:border-[#c5a059]"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                {!account ? (
                  <button
                    type="button"
                    onClick={() => onNavigate('/login')}
                    className="text-xs text-[#f6d365] hover:underline"
                  >
                    Sign in to track your ticket history
                  </button>
                ) : (
                  <span className="text-xs text-slate-400">Linked to account {account.username}</span>
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#c5a059] px-5 py-2.5 text-xs font-bold text-[#0b0e14] hover:bg-[#d8b46c] disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{busy ? 'Sending...' : 'Submit Ticket'}</span>
                </button>
              </div>
            </form>

            {account && tickets.length > 0 && (
              <div className="rounded-xl border border-slate-800 bg-[#0e131d] p-5 space-y-3">
                <h3 className="font-display text-base font-bold text-[#fff7e6]">Your Submitted Tickets</h3>
                <div className="divide-y divide-slate-800/80">
                  {tickets.map((t) => (
                    <div key={t.id} className="py-3 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white">{t.subject}</span>
                        <span
                          className={`capitalize font-semibold ${
                            t.status === 'answered'
                              ? 'text-emerald-300'
                              : t.status === 'closed'
                              ? 'text-slate-400'
                              : 'text-[#f6d365]'
                          }`}
                        >
                          {t.status}
                        </span>
                      </div>
                      <p className="text-slate-400">
                        {t.category} · {formatDateTime(t.createdAt)}
                      </p>
                      <p className="text-slate-300">{t.message}</p>
                      {t.adminReply && (
                        <div className="mt-1.5 rounded-lg border border-emerald-500/30 bg-emerald-950/20 px-3 py-2 text-emerald-200">
                          <strong>GM Reply:</strong> {t.adminReply}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
