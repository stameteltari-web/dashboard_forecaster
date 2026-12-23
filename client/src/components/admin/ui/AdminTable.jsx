import React, { useState } from 'react';
import { Button, CARD_CLASS } from '@/components/form';

const ALIGN = { left: 'text-left', center: 'text-center', right: 'text-right' };

/**
 * Tabel admin seragam: toolbar, status memuat/kosong, paginasi, dan geser horizontal di layar sempit.
 * columns: [{ key, header, render(row), align?, sticky?, className? }]
 *   sticky: kolom menempel di kanan saat tabel digeser (untuk tombol aksi).
 * server: { total, page, onPageChange } bila paginasi dikerjakan server; rows = isi halaman itu saja.
 * resetKey: nilai pencarian/filter; saat berubah, tabel kembali ke halaman 1.
 */
export default function AdminTable({
  columns,
  rows,
  rowKey = 'id',
  loading = false,
  emptyText = 'Belum ada data.',
  toolbar,
  pageSize = 10,
  resetKey = '',
  server = null,
}) {
  const [page, setPage] = useState(1);
  const [prevKey, setPrevKey] = useState(resetKey);
  if (prevKey !== resetKey) {
    setPrevKey(resetKey);
    setPage(1);
  }

  const total = server ? server.total : rows.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(server ? server.page : page, pageCount);
  const goTo = server ? server.onPageChange : setPage;
  const start = (current - 1) * pageSize;
  const visible = server ? rows : rows.slice(start, start + pageSize);
  const cellClass = (c) =>
    `px-4 py-3 ${ALIGN[c.align] || ALIGN.left} ${c.sticky ? 'sticky right-0 border-l border-[#E6E7E8]' : ''} ${c.className || ''}`;

  return (
    <section className={`${CARD_CLASS} overflow-hidden`}>
      {toolbar && <div className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-[#E6E7E8]">{toolbar}</div>}
      <div className="overflow-x-auto custom-scrollbar">
        <table className="w-full text-sm text-[#182168]">
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.key} scope="col" className={`${cellClass(c)} bg-[#F5F7FA] font-display text-xs font-semibold text-slate-600 whitespace-nowrap`}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6E7E8]">
            {visible.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-10 text-center text-slate-600">
                  {loading ? <><i className="fas fa-spinner fa-spin mr-2" aria-hidden="true" />Memuat data...</> : emptyText}
                </td>
              </tr>
            ) : (
              visible.map((row) => (
                <tr key={row[rowKey]} className="group">
                  {columns.map((c) => (
                    <td key={c.key} className={`${cellClass(c)} bg-white group-hover:bg-[#F5F7FA]`}>{c.render(row)}</td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {rows.length > 0 && (
        <footer className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-[#E6E7E8] text-[13px] text-slate-600">
          <span>{start + 1}–{start + visible.length} dari {total}</span>
          {pageCount > 1 && (
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" disabled={current === 1} onClick={() => goTo(current - 1)}>Sebelumnya</Button>
              <span>{current} / {pageCount}</span>
              <Button variant="secondary" size="sm" disabled={current === pageCount} onClick={() => goTo(current + 1)}>Berikutnya</Button>
            </div>
          )}
        </footer>
      )}
    </section>
  );
}
