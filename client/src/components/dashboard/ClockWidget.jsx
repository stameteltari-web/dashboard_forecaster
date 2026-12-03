import React, { useState, useEffect } from 'react';

export default function ClockWidget() {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formatOptions = { weekday: 'long', year: 'numeric', month: 'short', day: 'numeric' };
  
  // Format dates (using id-ID locale for Indonesian)
  const dateStr = time.toLocaleDateString('id-ID', formatOptions).toUpperCase();

  // Format UTC time manually to ensure exact format
  const utcHours = String(time.getUTCHours()).padStart(2, '0');
  const utcMinutes = String(time.getUTCMinutes()).padStart(2, '0');
  const utcSeconds = String(time.getUTCSeconds()).padStart(2, '0');
  
  // WITA is UTC+8
  const witaTime = new Date(time.getTime() + (8 * 60 * 60 * 1000));
  const witaHours = String(witaTime.getUTCHours()).padStart(2, '0');
  const witaMinutes = String(witaTime.getUTCMinutes()).padStart(2, '0');
  const witaSeconds = String(witaTime.getUTCSeconds()).padStart(2, '0');

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm flex flex-col md:flex-row gap-6 items-center justify-center">
      
      {/* UTC Clock */}
      <div className="flex-1 text-center border-b md:border-b-0 md:border-r border-slate-100 pb-4 md:pb-0">
        <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 flex items-center justify-center gap-2">
          <i className="fas fa-globe text-blue-400"></i> Waktu UTC
        </h3>
        <div className="text-4xl font-black text-slate-800 tracking-tighter mb-1 font-mono">
          {utcHours}<span className="text-blue-500 animate-pulse">:</span>{utcMinutes}<span className="text-blue-500 animate-pulse">:</span>{utcSeconds}
        </div>
        <div className="text-[10px] font-bold text-slate-500">
          {dateStr}
        </div>
      </div>

      {/* WITA Clock */}
      <div className="flex-1 text-center">
        <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 flex items-center justify-center gap-2">
          <i className="fas fa-clock text-emerald-400"></i> Waktu WITA
        </h3>
        <div className="text-4xl font-black text-slate-800 tracking-tighter mb-1 font-mono">
          {witaHours}<span className="text-emerald-500 animate-pulse">:</span>{witaMinutes}<span className="text-emerald-500 animate-pulse">:</span>{witaSeconds}
        </div>
        <div className="text-[10px] font-bold text-slate-500">
          {dateStr}
        </div>
      </div>

    </div>
  );
}
