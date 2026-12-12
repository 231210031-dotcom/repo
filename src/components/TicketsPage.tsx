import { useState } from 'react';
import { RotateCcw, AlertCircle } from 'lucide-react';
import type { RoleProfile, TicketRecord } from '../types';

interface TicketsPageProps {
  tickets: TicketRecord[];
  profile: RoleProfile;
  onTicketAction: (
    ticketId: string,
    action: 'validate_close' | 'reopen' | 'mark_delivered' | 'follow_up',
    note: string
  ) => Promise<void>;
}

const TICKET_STATUS_TEXT: Record<TicketRecord['status'], { label: string; cls: string }> = {
  open: { label: 'Open', cls: 'text-sky-300' },
  in_progress: { label: 'In Progress', cls: 'text-sky-300' },
  blocked: { label: 'Blocked / Escalated', cls: 'text-red-300 font-semibold' },
  pending_approval: { label: 'Pending Approval', cls: 'text-amber-300' },
  delivered_awaiting_validation: { label: 'Delivered · Awaiting Validation', cls: 'text-emerald-300 font-semibold' },
  validated_closed: { label: 'Validated & Closed', cls: 'text-emerald-300' },
  reopened: { label: 'Reopened', cls: 'text-red-300 font-semibold' },
};

export function TicketsPage({ tickets, profile, onTicketAction }: TicketsPageProps) {
  const [selectedId, setSelectedId] = useState<string>(tickets[0]?.id || '');
  const [ticketNotes, setTicketNotes] = useState<Record<string, string>>({});
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'closed'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const canValidateOrReopen =
    profile.permissions.includes('validate_ticket') || profile.permissions.includes('reopen_ticket');
  const canManageTicket = profile.permissions.includes('manage_ticket');

  const filtered = tickets.filter((t) => {
    if (statusFilter === 'active') return t.status !== 'validated_closed';
    if (statusFilter === 'closed') return t.status === 'validated_closed';
    return true;
  });

  const activeTicket = filtered.find((t) => t.id === selectedId) || filtered[0] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-white">Engineering & Ops Tickets</h1>
          <p className="text-sm text-blue-200 mt-0.5">
            Track blockers, stakeholder follow-ups, delivery validation, and issue reopen history.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#0A1B3B] border border-blue-800 rounded-lg text-xs">
          {[
            ['all', `All (${tickets.length})`],
            ['active', 'Active'],
            ['closed', 'Closed'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key as 'all' | 'active' | 'closed')}
              className={`px-3 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                statusFilter === key ? 'bg-blue-600 text-white' : 'text-blue-200 hover:text-white hover:bg-[#102652]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-4 bg-[#0D2042] border border-blue-800/80 rounded-lg p-4 space-y-2">
          <h2 className="text-xs font-semibold text-blue-200 pb-2 border-b border-blue-800/70">
            Ticket Queue ({filtered.length})
          </h2>
          {filtered.length === 0 ? (
            <p className="text-xs text-blue-300 py-4">No tickets match this filter.</p>
          ) : (
            <div className="divide-y divide-blue-800/70">
              {filtered.map((t) => {
                const st = TICKET_STATUS_TEXT[t.status];
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedId(t.id)}
                    className={`w-full text-left py-2.5 px-2.5 -mx-2.5 rounded-md transition-colors ${
                      t.id === activeTicket?.id ? 'bg-[#122B59]' : 'hover:bg-[#102652]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold text-sky-300">{t.id}</span>
                      <span className="font-mono text-blue-300">{t.priority} · {t.type}</span>
                    </div>
                    <p className="text-xs font-medium text-white mt-1 line-clamp-2">{t.title}</p>
                    <p className={`text-[11px] mt-1 ${st.cls}`}>{st.label}</p>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        <section className="lg:col-span-8">
          {activeTicket && (
            <div className="bg-[#0D2042] border border-blue-800/80 rounded-lg p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-blue-800/70">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-blue-300">
                    <span className="font-mono font-semibold text-sky-300">{activeTicket.id}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{activeTicket.priority}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeTicket.type}</span>
                    <span aria-hidden="true">·</span>
                    <span>Owner: {activeTicket.owner}</span>
                    <span aria-hidden="true">·</span>
                    <span>Requester: {activeTicket.requester}</span>
                    {activeTicket.reopenCount > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-red-300 font-medium tabular-nums">
                          Reopened {activeTicket.reopenCount}x
                        </span>
                      </>
                    )}
                  </div>
                  <h2 className="text-base font-semibold text-white mt-1">
                    {activeTicket.title}
                  </h2>
                </div>
                <div className={`text-xs ${TICKET_STATUS_TEXT[activeTicket.status].cls}`}>
                  {TICKET_STATUS_TEXT[activeTicket.status].label}
                </div>
              </div>

              <p className="text-sm text-blue-100 leading-relaxed">{activeTicket.description}</p>

              {activeTicket.investigationDetails && (
                <div className="bg-[#081630] border border-blue-800 rounded-md p-3.5 text-xs text-blue-100">
                  <div className="font-semibold text-white mb-1 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-red-300" />
                    <span>Investigation & Diagnostic Bundle</span>
                  </div>
                  <div className="whitespace-pre-wrap font-mono text-[11px] text-blue-200">
                    {activeTicket.investigationDetails}
                  </div>
                </div>
              )}

              {(activeTicket.blockers.length > 0 || activeTicket.dependencies.length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div>
                    <div className="font-medium text-white mb-1">Blockers</div>
                    {activeTicket.blockers.length === 0 ? (
                      <span className="text-blue-300">None</span>
                    ) : (
                      <ul className="list-disc pl-4 text-red-300 space-y-0.5">
                        {activeTicket.blockers.map((b, i) => (
                          <li key={i}>{b}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div>
                    <div className="font-medium text-white mb-1">Dependencies</div>
                    {activeTicket.dependencies.length === 0 ? (
                      <span className="text-blue-300">None</span>
                    ) : (
                      <ul className="list-disc pl-4 text-blue-200 space-y-0.5">
                        {activeTicket.dependencies.map((d, i) => (
                          <li key={i}>{d}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-blue-800/70">
                <div className="text-xs font-medium text-white mb-2">
                  Ownership & Follow-up Log
                </div>
                <div className="space-y-1.5">
                  {activeTicket.followUpLog.map((f, idx) => (
                    <div key={idx} className="text-xs text-blue-200 flex items-start gap-2">
                      <span className="font-mono text-blue-300 tabular-nums shrink-0">
                        {new Date(f.timestamp).toLocaleTimeString()}
                      </span>
                      <span className="font-medium text-white shrink-0">{f.actor}:</span>
                      <span>{f.note}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-blue-800/70 flex flex-wrap items-center justify-between gap-3">
                <input
                  type="text"
                  value={ticketNotes[activeTicket.id] || ''}
                  onChange={(e) =>
                    setTicketNotes((p) => ({ ...p, [activeTicket.id]: e.target.value }))
                  }
                  placeholder="Add follow-up, validation, or reopen note..."
                  className="flex-1 min-w-[220px] px-3 py-2 text-xs bg-[#081630] text-white placeholder-blue-400 border border-blue-700 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === activeTicket.id}
                    onClick={async () => {
                      setBusyId(activeTicket.id);
                      try {
                        await onTicketAction(
                          activeTicket.id,
                          'follow_up',
                          ticketNotes[activeTicket.id] || ''
                        );
                        setTicketNotes((p) => ({ ...p, [activeTicket.id]: '' }));
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="px-3 py-2 text-xs font-medium bg-[#102652] border border-blue-700 text-blue-100 hover:bg-blue-800 rounded-md whitespace-nowrap shrink-0"
                  >
                    Log Follow-Up
                  </button>

                  {canManageTicket &&
                    activeTicket.status !== 'delivered_awaiting_validation' &&
                    activeTicket.status !== 'validated_closed' && (
                      <button
                        type="button"
                        disabled={busyId === activeTicket.id}
                        onClick={async () => {
                          setBusyId(activeTicket.id);
                          try {
                            await onTicketAction(
                              activeTicket.id,
                              'mark_delivered',
                              ticketNotes[activeTicket.id] || ''
                            );
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="px-3 py-2 text-xs font-medium bg-[#102652] border border-sky-500/70 text-sky-200 hover:bg-blue-800 rounded-md whitespace-nowrap shrink-0"
                      >
                        Mark Delivered
                      </button>
                    )}

                  {canValidateOrReopen &&
                    activeTicket.status === 'delivered_awaiting_validation' && (
                      <button
                        type="button"
                        disabled={busyId === activeTicket.id}
                        onClick={async () => {
                          setBusyId(activeTicket.id);
                          try {
                            await onTicketAction(
                              activeTicket.id,
                              'validate_close',
                              ticketNotes[activeTicket.id] || ''
                            );
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="px-3 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-md whitespace-nowrap shrink-0"
                      >
                        Validate & Close
                      </button>
                    )}

                  {canValidateOrReopen &&
                    (activeTicket.status === 'delivered_awaiting_validation' ||
                      activeTicket.status === 'validated_closed') && (
                      <button
                        type="button"
                        disabled={busyId === activeTicket.id}
                        onClick={async () => {
                          setBusyId(activeTicket.id);
                          try {
                            await onTicketAction(
                              activeTicket.id,
                              'reopen',
                              ticketNotes[activeTicket.id] || ''
                            );
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-red-950/60 border border-red-700/70 text-red-200 hover:bg-red-900/60 rounded-md whitespace-nowrap shrink-0"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reopen Issue</span>
                      </button>
                    )}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
