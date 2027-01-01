import React, { useState } from 'react';
import { MessageSquare, FileText, Send, UserCheck, Lock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useSopToday } from '../../hooks/useSopToday';
import SupergraphicPattern from '../shared/SupergraphicPattern';

/**
 * Combined tabbed card for 24-hour Digital Logbook and account-scoped SOP Checklist.
 */
export default function LogbookSopCard({ logNotes = [], newLog, setNewLog, onSendLog }) {
  const [activeTab, setActiveTab] = useState('logbook');
  const { user, isAuthenticated } = useAuth();
  const { sop, shift: activeShift, points: activePoints, isDone, toggle, doneCount: completedCount } = useSopToday();
  const progressPercent =
    activePoints.length > 0 ? Math.round((completedCount / activePoints.length) * 100) : 0;

  return (
    <div className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm overflow-hidden flex flex-col h-[320px]">
      {/* Tab Header */}
      <div className="relative px-3 py-2 border-b border-slate-100 bg-[#182168]/[0.03] flex items-center justify-between gap-2 overflow-hidden shrink-0">
        <SupergraphicPattern position="top-right" size="xs" variant="light" opacity={0.04} />
        <div className="relative z-10 grid grid-cols-2 gap-1 bg-[#E6E7E8]/70 p-1 rounded-xl w-full">
          <button
            type="button"
            onClick={() => setActiveTab('logbook')}
            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
              activeTab === 'logbook'
                ? 'bg-[#182168] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#182168]'
            }`}
          >
            <MessageSquare size={13} className={activeTab === 'logbook' ? 'text-[#FAC016]' : ''} />
            <span>Logbook</span>
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded font-black ${
                activeTab === 'logbook'
                  ? 'bg-white/15 text-[#FAC016]'
                  : 'bg-white text-slate-500'
              }`}
            >
              24H
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('sop')}
            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
              activeTab === 'sop'
                ? 'bg-[#182168] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#182168]'
            }`}
          >
            <FileText size={13} className={activeTab === 'sop' ? 'text-[#FAC016]' : ''} />
            <span className="truncate">SOP {activeShift}</span>
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded font-black ${
                activeTab === 'sop'
                  ? 'bg-[#8DC341]/25 text-[#8DC341]'
                  : 'bg-white text-[#1A499A]'
              }`}
            >
              {progressPercent}%
            </span>
          </button>
        </div>
      </div>

      {/* Tab Body: Logbook */}
      {activeTab === 'logbook' ? (
        <>
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 custom-scrollbar bg-slate-50/30">
            {logNotes.map((log, i) => (
              <div
                key={i}
                className="relative pl-3 border-l-2 border-[#FAC016]/70 py-0.5 hover:bg-[#FAC016]/5 transition-colors rounded-r-lg"
              >
                <div className="flex justify-between items-center mb-0.5">
                  <span className="text-[10px] font-black text-[#182168] uppercase tracking-tight">
                    {log.user}
                  </span>
                  <span className="text-[10px] font-bold text-slate-400 italic">
                    {log.time}
                  </span>
                </div>
                <p className="text-[15px] text-slate-600 font-semibold leading-snug italic">
                  "{log.note}"
                </p>
              </div>
            ))}
            {logNotes.length === 0 && (
              <div className="text-center text-slate-400 italic text-[15px] mt-12">
                Buku log operasional (24 Jam Terakhir) masih kosong.
              </div>
            )}
          </div>
          <div className="p-2.5 bg-slate-50 border-t border-slate-100 shrink-0">
            <form onSubmit={onSendLog} className="flex gap-2 relative">
              <input
                type="text"
                value={newLog}
                onChange={(e) => setNewLog(e.target.value)}
                placeholder="Tulis catatan operasional..."
                className="flex-1 text-[15px] font-bold bg-white border border-[#E6E7E8] rounded-xl px-3 py-2 outline-none focus:border-[#1A499A] transition-all shadow-inner placeholder:italic pr-10"
              />
              <button
                type="submit"
                className="absolute right-1 top-1 bottom-1 bg-[#182168] text-white w-8 flex items-center justify-center rounded-lg shadow-xs hover:bg-[#1A499A] active:scale-95 transition-all"
              >
                <Send size={13} />
              </button>
            </form>
          </div>
        </>
      ) : (
        /* Tab Body: SOP Checklist */
        <>
          <div className="px-3.5 py-2 border-b border-slate-100 flex items-center justify-between bg-slate-50/70 shrink-0">
            {isAuthenticated && user ? (
              <>
                <span className="text-[10px] font-bold text-[#182168] flex items-center gap-1.5 truncate">
                  <UserCheck size={13} className="text-[#60A945] shrink-0" />
                  <span className="truncate">{user.name || user.username}</span>
                </span>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-[#4D99D3]/15 text-[#1A499A] shrink-0">
                  {user.role || 'forecaster'}
                </span>
              </>
            ) : (
              <div className="w-full flex items-center justify-between">
                <span className="text-[10px] font-semibold text-slate-500 flex items-center gap-1.5">
                  <Lock size={12} className="text-[#F36821]" />
                  Login untuk checklist pribadi
                </span>
                <Link
                  to="/forecaster-login"
                  className="text-[10px] font-black uppercase text-[#1A499A] hover:underline"
                >
                  Masuk
                </Link>
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-1 custom-scrollbar">
            {!sop || activePoints.length === 0 ? (
              <div className="h-full flex items-center justify-center text-[15px] text-slate-400 italic font-semibold">
                Titik SOP belum dikonfigurasi.
              </div>
            ) : (
              activePoints.map((point, idx) => {
                const isChecked = isDone(idx);
                return (
                  <label
                    key={idx}
                    className={`flex items-start gap-2 p-2 rounded-xl transition-all border border-transparent ${
                      isAuthenticated
                        ? 'hover:bg-slate-50 hover:border-slate-100 cursor-pointer'
                        : 'opacity-65 cursor-not-allowed'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      disabled={!isAuthenticated}
                      onChange={() => toggle(idx)}
                      className="mt-0.5 w-3.5 h-3.5 rounded border-slate-300 accent-[#1A499A] cursor-pointer disabled:cursor-not-allowed shrink-0"
                    />
                    <span
                      className={`text-[15px] font-bold leading-snug transition-all ${
                        isChecked ? 'text-slate-400 line-through' : 'text-slate-700'
                      }`}
                    >
                      {point}
                    </span>
                  </label>
                );
              })
            )}
          </div>

          <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-100 text-center text-[10px] text-slate-400 font-bold uppercase tracking-widest shrink-0">
            Tersimpan per akun & shift harian
          </div>
        </>
      )}
    </div>
  );
}
