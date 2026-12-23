import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowLeftRight, CalendarDays, FileSignature, ListChecks, RefreshCw, ScrollText, Share2, Users } from 'lucide-react';
import api from '@/api/client';
import { Badge, Button, FormCard, PANEL_CLASS } from '@/components/form';
import { AdminPageActions } from '@/components/admin/ui';
import { formatDetails, formatWita, monthLabel, timeAgo } from '@/utils/adminFormat';

const ACTIONS = {
  swaps: { icon: ArrowLeftRight, label: 'Tukar shift menunggu persetujuan', to: '/admin/schedules?tab=swaps', button: 'Tinjau' },
  sosmed: { icon: Share2, label: 'Kiriman sosmed gagal atau belum dikonfirmasi', to: '/', button: 'Buka Dashboard' },
  ttd: { icon: FileSignature, label: 'Forecaster belum punya tanda tangan', to: '/admin/forecasters', button: 'Lengkapi' },
};
const HEALTH = {
  ok: { tone: 'success', text: 'Normal' },
  warn: { tone: 'warning', text: 'Perlu dicek' },
  error: { tone: 'danger', text: 'Bermasalah' },
};
const SCHEDULE = {
  PUBLISHED: { tone: 'success', text: 'Sudah dipublikasikan' },
  ARCHIVED: { tone: 'neutral', text: 'Diarsipkan' },
  DRAFT: { tone: 'warning', text: 'Masih draf' },
  NONE: { tone: 'warning', text: 'Belum dibuat' },
};
const LINK_CLASS = 'font-display text-[13px] font-semibold text-[#1A499A] hover:underline whitespace-nowrap';

function Unavailable() {
  return <p className="text-sm text-slate-600">Data ini tidak dapat dimuat.</p>;
}

function ActionRow({ item }) {
  const a = ACTIONS[item.id];
  const Icon = a.icon;
  const failed = item.count === null;
  return (
    <li className="flex items-center gap-3 py-3">
      <Icon size={18} className="shrink-0 text-[#1A499A]" aria-hidden="true" />
      <span className="flex-1 min-w-0 text-sm text-[#182168]">
        {a.label}{item.days ? ` (${item.days} hari terakhir)` : ''}
        {failed && <span className="block text-[13px] text-slate-600">Tidak dapat diperiksa</span>}
      </span>
      {!failed && <Badge tone="warning">{item.count}</Badge>}
      <Link to={a.to} className={LINK_CLASS}>{a.button}</Link>
    </li>
  );
}

export default function AdminSummary() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await api.getAdminSummary());
      setError('');
    } catch (err) {
      setError(err.message || 'Gagal memuat ringkasan');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const now = data ? new Date(data.generatedAt).getTime() : 0;
  const todo = data?.actions.filter((a) => a.count !== 0) || [];

  return (
    <div className="space-y-5">
      <AdminPageActions>
        {data && <span className="text-[13px] text-slate-600">Per {formatWita(data.generatedAt)}</span>}
        <Button variant="secondary" size="sm" icon={RefreshCw} loading={loading} onClick={load}>Muat Ulang</Button>
      </AdminPageActions>

      {error && (
        <p role="alert" className="rounded-xl border border-[#DD101A]/30 bg-[#DD101A]/10 px-4 py-3 text-sm text-[#DD101A]">{error}</p>
      )}
      {!data && loading && <p className="py-10 text-center text-sm text-slate-600">Memuat ringkasan...</p>}

      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          <FormCard title="Perlu Tindakan" icon={ListChecks} tone={todo.length ? 'warning' : 'success'}>
            {todo.length === 0
              ? <p className="text-sm text-slate-600">Tidak ada yang menunggu tindakan admin.</p>
              : <ul className="divide-y divide-[#E6E7E8] -my-3">{todo.map((a) => <ActionRow key={a.id} item={a} />)}</ul>}
          </FormCard>

          <FormCard title="Kesehatan Sistem" icon={Activity}>
            <ul className="divide-y divide-[#E6E7E8] -my-3">
              {data.health.map((h) => (
                <li key={h.id} className="flex items-center gap-3 py-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-[#182168]">{h.label}</p>
                    <p className="text-[13px] text-slate-600">{h.text}{h.at ? `, ${timeAgo(h.at, now)}` : ''}</p>
                  </div>
                  <Badge tone={HEALTH[h.state].tone}>{HEALTH[h.state].text}</Badge>
                </li>
              ))}
            </ul>
          </FormCard>

          <FormCard title="Jadwal Dinas" icon={CalendarDays} actions={<Link to="/admin/schedules" className={LINK_CLASS}>Buka Jadwal</Link>}>
            {!data.schedules ? <Unavailable /> : (
              <ul className="divide-y divide-[#E6E7E8] -my-3">
                {data.schedules.map((s, i) => {
                  const st = SCHEDULE[s.status || 'NONE'];
                  return (
                    <li key={`${s.year}-${s.month}`} className="flex items-center justify-between gap-3 py-3">
                      <span className="text-sm text-[#182168]">
                        <strong className="font-semibold">{monthLabel(s.month, s.year)}</strong>
                        <span className="text-slate-600"> ({i === 0 ? 'bulan ini' : 'bulan depan'})</span>
                      </span>
                      <Badge tone={st.tone}>{st.text}</Badge>
                    </li>
                  );
                })}
              </ul>
            )}
          </FormCard>

          <FormCard title="Akun" icon={Users} actions={<Link to="/admin/users" className={LINK_CLASS}>Kelola Akun</Link>}>
            {!data.accounts ? <Unavailable /> : (
              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  ['Total akun', data.accounts.total],
                  ['Login 7 hari terakhir', data.accounts.active7],
                  ['Belum pernah login', data.accounts.never],
                  ['Admin & superadmin', data.accounts.admins],
                ].map(([label, value]) => (
                  <div key={label} className={`${PANEL_CLASS} p-3 flex flex-col-reverse justify-end`}>
                    <dt className="text-xs text-slate-600">{label}</dt>
                    <dd className="font-display text-2xl font-semibold text-[#182168]">{value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </FormCard>

          <FormCard
            title="Aktivitas Terakhir"
            icon={ScrollText}
            className="lg:col-span-2"
            actions={<Link to="/admin/audit-log" className={LINK_CLASS}>Lihat Audit Log</Link>}
          >
            {!data.activity ? <Unavailable /> : data.activity.length === 0 ? (
              <p className="text-sm text-slate-600">Belum ada aktivitas yang tercatat.</p>
            ) : (
              <ul className="divide-y divide-[#E6E7E8] -my-3">
                {data.activity.map((l) => (
                  <li key={l.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2.5 text-sm">
                    <span className="font-semibold text-[#182168]">{l.name}</span>
                    <span className="text-[#182168]">{l.label}</span>
                    <span className="flex-1 min-w-0 truncate text-[13px] text-slate-600">{formatDetails(l.details)}</span>
                    <time dateTime={l.createdAt} className="text-[13px] text-slate-600">{timeAgo(l.createdAt, now)}</time>
                  </li>
                ))}
              </ul>
            )}
          </FormCard>
        </div>
      )}
    </div>
  );
}
