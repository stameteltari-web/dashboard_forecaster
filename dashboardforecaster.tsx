import React from 'react';
import { 
  LayoutDashboard, CloudSun, AlertTriangle, Radar, Plane, Satellite, 
  Microscope, Archive, Activity, FileText, Settings, HelpCircle,
  Search, Bell, ChevronDown, CheckCircle2, Clock, FolderOpen, Share2,
  Download, Plus, Upload, Eye, Monitor, ClipboardList, Thermometer,
  Wind, Droplets, ArrowDownToLine, Facebook, Send, Globe, XCircle, Info,
  CloudRain, ArrowRight, Sun, MoreHorizontal, FileCheck2, Circle
} from 'lucide-react';

const SidebarItem = ({ icon: Icon, label, active = false, badge }) => (
  <div className={`flex items-center justify-between px-4 py-3 cursor-pointer transition-colors ${
    active ? 'bg-blue-600/20 text-blue-400 border-l-4 border-blue-500' : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200 border-l-4 border-transparent'
  }`}>
    <div className="flex items-center gap-3">
      <Icon size={20} className={active ? 'text-blue-500' : 'text-slate-400'} />
      <span className={`text-sm ${active ? 'font-medium text-white' : ''}`}>{label}</span>
    </div>
    {badge && (
      <span className="bg-blue-500 text-white text-[10px] px-2 py-0.5 rounded-full font-medium">
        {badge}
      </span>
    )}
  </div>
);

const SummaryCard = ({ title, status, time, icon: Icon, colorClass, type, value, subtitle }) => {
  const isProcess = status === 'Dalam Proses';
  const StatusIcon = isProcess ? Clock : CheckCircle2;
  
  return (
    <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-100 flex flex-col justify-between relative overflow-hidden group">
      <div className={`absolute top-0 left-0 w-full h-1 ${colorClass}`}></div>
      <div className="flex justify-between items-start mb-4">
        <div>
          <h3 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">{title}</h3>
          {type === 'count' ? (
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-bold text-slate-800">{value}</span>
              <span className="text-sm text-slate-500">{subtitle}</span>
            </div>
          ) : (
            <div className={`flex items-center gap-1.5 font-semibold ${isProcess ? 'text-amber-500' : 'text-emerald-500'}`}>
              <StatusIcon size={18} />
              <span>{status}</span>
            </div>
          )}
        </div>
        <div className={`p-2 rounded-lg ${type === 'count' ? 'bg-blue-50 text-blue-500' : 'bg-slate-50 text-slate-400'}`}>
          <Icon size={24} />
        </div>
      </div>
      {time && (
        <div className="text-xs text-slate-400 font-medium">{time}</div>
      )}
    </div>
  );
};

const StatusBadge = ({ status }) => {
  if (status === 'Published') {
    return <span className="bg-emerald-50 text-emerald-600 text-[11px] font-medium px-2.5 py-1 rounded-md border border-emerald-100">Published</span>;
  }
  return <span className="bg-slate-100 text-slate-600 text-[11px] font-medium px-2.5 py-1 rounded-md border border-slate-200">{status}</span>;
};

export default function App() {
  return (
    <div className="flex h-screen bg-[#F4F7FE] font-sans overflow-hidden">
      
      {/* Sidebar */}
      <aside className="w-[260px] bg-[#0A1931] flex flex-col h-full flex-shrink-0 z-20 shadow-xl">
        {/* Logo Area */}
        <div className="h-20 flex items-center px-6 gap-3">
          <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center overflow-hidden">
            {/* Custom BMKG Logo approximation */}
            <div className="relative w-full h-full flex items-center justify-center">
              <div className="absolute top-0 w-full h-1/2 bg-[#008C4A]"></div>
              <div className="absolute bottom-0 w-full h-1/2 bg-[#00529C]"></div>
              <div className="absolute w-4 h-4 bg-white rounded-full"></div>
            </div>
          </div>
          <span className="text-white text-xl font-bold tracking-wide">BMKG</span>
        </div>

        {/* Menu Items */}
        <div className="flex-1 overflow-y-auto py-4 custom-scrollbar">
          <div className="px-6 mb-2 text-[10px] font-bold text-slate-500 tracking-widest">MENU UTAMA</div>
          <SidebarItem icon={LayoutDashboard} label="Dashboard" active />
          <SidebarItem icon={CloudSun} label="Prospek Cuaca" />
          <SidebarItem icon={AlertTriangle} label="Peringatan Dini" />
          <SidebarItem icon={Radar} label="Nowcasting" />
          <SidebarItem icon={Plane} label="SIGMET" />
          <SidebarItem icon={Satellite} label="Satelit & Radar" />
          <SidebarItem icon={Microscope} label="Observasi" />
          <SidebarItem icon={Archive} label="Arsip" />
          <SidebarItem icon={Activity} label="Monitoring" />
          <SidebarItem icon={FileText} label="Laporan" />
          
          <div className="px-6 mt-6 mb-2 text-[10px] font-bold text-slate-500 tracking-widest">PENGATURAN</div>
          <SidebarItem icon={Settings} label="Pengaturan" />
        </div>

        {/* Bottom Local Weather Widget */}
        <div className="p-4 mx-4 mb-4 mt-auto rounded-xl border border-slate-700/50 bg-slate-800/30">
          <p className="text-[11px] text-slate-400 font-medium mb-2 leading-tight">Stasiun Meteorologi<br/>Kelas II El Tari Kupang</p>
          <div className="flex items-center gap-3">
            <CloudRain className="text-blue-400" size={24} />
            <div>
              <div className="text-white font-bold text-sm">28°C <span className="text-slate-400 font-normal text-xs">• Berawan</span></div>
              <div className="text-slate-400 text-[10px]">09:45 WITA</div>
            </div>
          </div>
        </div>

        {/* Help Button */}
        <div className="px-4 pb-6">
          <button className="w-full flex items-center gap-2 justify-center py-2.5 rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 transition-colors text-sm">
            <HelpCircle size={16} />
            <span>Bantuan</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col h-full overflow-hidden">
        
        {/* Header */}
        <header className="h-20 bg-white border-b border-slate-200 flex items-center justify-between px-6 flex-shrink-0 z-10 shadow-sm">
          <div>
            <h1 className="text-xl font-bold text-slate-800 leading-tight">Portal Forecaster</h1>
            <p className="text-xs text-slate-500 font-medium">Stasiun Meteorologi Kelas II El Tari Kupang</p>
          </div>

          <div className="flex-1 max-w-xl mx-8">
            <div className="relative flex items-center">
              <Search className="absolute left-3 text-slate-400" size={18} />
              <input 
                type="text" 
                placeholder="Cari produk, tanggal, forecaster..." 
                className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-10 pr-16 py-2.5 text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
              />
              <div className="absolute right-3 flex items-center gap-1 text-[10px] font-medium text-slate-400 bg-white px-2 py-1 rounded border border-slate-200">
                <span>Ctrl</span><span>+</span><span>K</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-6">
            <div className="text-sm font-medium text-slate-600 hidden lg:block">
              26 Juni 2026 • 09:45 WITA
            </div>
            
            <div className="relative cursor-pointer">
              <Bell className="text-slate-600 hover:text-blue-600 transition-colors" size={22} />
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 rounded-full border-2 border-white flex items-center justify-center text-[9px] text-white font-bold">3</span>
            </div>

            <div className="h-8 w-px bg-slate-200 hidden md:block"></div>

            <div className="flex flex-col items-end hidden md:flex">
               <div className="flex items-center gap-3">
                 <div className="text-right">
                   <div className="text-sm font-bold text-slate-800">Isro N. S.</div>
                   <div className="text-[11px] text-slate-500">Forecaster</div>
                 </div>
                 <div className="w-10 h-10 rounded-full bg-slate-200 border-2 border-white shadow-sm overflow-hidden flex items-center justify-center">
                   <img src="https://api.dicebear.com/7.x/avataaars/svg?seed=Felix&backgroundColor=e2e8f0" alt="Avatar" className="w-full h-full object-cover" />
                 </div>
               </div>
               <div className="mt-1 flex items-center gap-1.5 bg-emerald-50 border border-emerald-100 px-2 py-0.5 rounded-md">
                 <div className="w-1.5 h-1.5 rounded-full bg-emerald-500"></div>
                 <span className="text-[9px] font-bold text-emerald-600 uppercase tracking-wide">Status Operasional<br/><span className="text-[10px]">NORMAL</span></span>
               </div>
            </div>
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 scroll-smooth">
          <div className="max-w-[1400px] mx-auto space-y-6">
            
            {/* Top Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
              <SummaryCard 
                title="Prospek Cuaca" status="Selesai" time="07:30 WITA" icon={CloudSun} colorClass="bg-blue-500"
              />
              <SummaryCard 
                title="Peringatan Dini" status="Selesai" time="08:00 WITA" icon={AlertTriangle} colorClass="bg-amber-500"
              />
              <SummaryCard 
                title="Nowcasting" status="Dalam Proses" time="09:15 WITA" icon={Radar} colorClass="bg-emerald-500"
              />
              <SummaryCard 
                title="Arsip Hari Ini" type="count" value="18" subtitle="Dokumen" icon={FolderOpen} colorClass="bg-indigo-500"
              />
              <SummaryCard 
                title="Posting Sosmed" status="Selesai" time="09:20 WITA" icon={Share2} colorClass="bg-sky-500"
              />
            </div>

            {/* Main Grid Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              
              {/* Left Column (Timeline & Activity) */}
              <div className="lg:col-span-3 flex flex-col gap-6">
                
                {/* Timeline Card */}
                <div className="bg-white rounded-xl shadow-sm border border-slate-100 flex-1">
                  <div className="p-4 border-b border-slate-100">
                    <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wide">Timeline Produksi Hari Ini</h2>
                  </div>
                  <div className="p-5">
                    <div className="relative">
                      {/* Vertical Line */}
                      <div className="absolute left-[39px] top-2 bottom-2 w-px bg-slate-200"></div>
                      
                      <div className="space-y-5">
                        {[
                          { time: '06:00', title: 'Update Data Observasi', status: 'Selesai', user: 'Isro', role: 'Observer', icon: CheckCircle2, color: 'text-emerald-500' },
                          { time: '07:30', title: 'Prospek Cuaca', status: 'Selesai', user: 'Isro', role: 'Forecaster', icon: CheckCircle2, color: 'text-emerald-500' },
                          { time: '08:00', title: 'Peringatan Dini', status: 'Selesai', user: 'Dodi', role: 'Forecaster', icon: CheckCircle2, color: 'text-emerald-500' },
                          { time: '09:00', title: 'Posting Facebook', status: 'Selesai', user: 'Andi', role: 'Operator', icon: CheckCircle2, color: 'text-emerald-500' },
                          { time: '10:00', title: 'Posting Telegram', status: 'Menunggu', user: 'Andi', role: 'Operator', icon: Clock, color: 'text-amber-500' },
                          { time: '11:00', title: 'Update Website', status: 'Menunggu', user: 'Dodi', role: 'Operator', icon: Circle, color: 'text-blue-500' },
                          { time: '12:00', title: 'Laporan Harian', status: 'Menunggu', user: 'Isro', role: 'Forecaster', icon: Circle, color: 'text-slate-300' },
                        ].map((item, idx) => (
                          <div key={idx} className="flex items-start gap-4 relative z-10 group cursor-default">
                            <div className="w-10 text-right shrink-0 pt-0.5">
                              <span className="text-xs font-bold text-blue-600">{item.time}</span>
                            </div>
                            <div className={`bg-white rounded-full shrink-0 ${item.status === 'Menunggu' && idx === 4 ? 'bg-amber-50' : ''}`}>
                              {item.icon === Circle ? (
                                <div className={`w-[18px] h-[18px] rounded-full border-2 bg-white mt-0.5 ${idx === 5 ? 'border-blue-500' : 'border-slate-300'}`}></div>
                              ) : (
                                <item.icon size={18} className={`mt-0.5 bg-white ${item.color}`} />
                              )}
                            </div>
                            <div className="flex-1 pb-2">
                              <h4 className={`text-sm font-semibold ${item.status === 'Menunggu' ? 'text-slate-600' : 'text-slate-800'}`}>{item.title}</h4>
                              <p className="text-[11px] text-slate-500">{item.status}</p>
                            </div>
                            <div className="text-right pb-2 hidden xl:block">
                              <div className="text-xs font-medium text-slate-700">{item.user}</div>
                              <div className="text-[10px] text-slate-400">{item.role}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="p-4 border-t border-slate-50 bg-slate-50/50 rounded-b-xl text-center">
                    <button className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center justify-center gap-1 w-full">
                      Lihat Timeline Lengkap <ArrowRight size={14} />
                    </button>
                  </div>
                </div>

                {/* Aktivitas Terakhir Card */}
                <div className="bg-white rounded-xl shadow-sm border border-slate-100">
                  <div className="p-4 border-b border-slate-100 flex justify-between items-center">
                    <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wide">Aktivitas Terakhir</h2>
                    <button className="text-[10px] font-semibold text-slate-500 hover:text-blue-600 flex items-center gap-1">
                      Lihat Semua <ArrowRight size={12} />
                    </button>
                  </div>
                  <div className="p-2 space-y-1">
                    {[
                      { time: '09:41', icon: AlertTriangle, user: 'Dodi A.', action: 'mengunggah Peringatan Dini', color: 'text-amber-500', bg: 'bg-amber-50' },
                      { time: '09:35', icon: Facebook, user: 'Andi P.', action: 'mempublish ke Facebook', color: 'text-blue-600', bg: 'bg-blue-50' },
                      { time: '09:31', icon: FileText, user: 'Isro N. S.', action: 'mengunggah Prospek Cuaca', color: 'text-indigo-500', bg: 'bg-indigo-50' },
                      { time: '09:20', icon: Send, user: 'Sistem', action: 'mengirim ke Telegram', color: 'text-sky-500', bg: 'bg-sky-50' },
                      { time: '09:15', icon: Globe, user: 'Dodi A.', action: 'mempublish ke Website', color: 'text-slate-600', bg: 'bg-slate-100' },
                    ].map((item, idx) => (
                      <div key={idx} className="flex items-center gap-3 p-2 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer">
                        <span className="text-[11px] text-slate-400 font-medium shrink-0 w-8">{item.time}</span>
                        <div className={`p-1.5 rounded-md shrink-0 ${item.bg} ${item.color}`}>
                          <item.icon size={14} />
                        </div>
                        <p className="text-xs text-slate-600 line-clamp-1">
                          <span className="font-semibold text-slate-800">{item.user}</span> {item.action}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Middle Column (Produk Terbaru & Notifikasi) */}
              <div className="lg:col-span-5 flex flex-col gap-6">
                
                {/* Produk Terbaru Card */}
                <div className="bg-white rounded-xl shadow-sm border border-slate-100 flex-1 flex flex-col">
                  <div className="p-4 border-b border-slate-100 flex justify-between items-center">
                    <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wide">Produk Terbaru</h2>
                    <button className="text-xs font-semibold px-3 py-1.5 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 flex items-center gap-1 transition-colors">
                      Lihat Semua <ArrowRight size={14} />
                    </button>
                  </div>
                  <div className="flex-1 p-2">
                    {[
                      { icon: FileText, title: 'Prospek Cuaca NTT', date: '26 Juni 2026 07:30 WITA', author: 'Isro N. S.', status: 'Published', color: 'text-blue-500', bg: 'bg-blue-50' },
                      { icon: AlertTriangle, title: 'Peringatan Dini Cuaca NTT', date: '26 Juni 2026 08:00 WITA', author: 'Dodi A.', status: 'Published', color: 'text-amber-500', bg: 'bg-amber-50' },
                      { icon: Plane, title: 'SIGMET WIII', date: '26 Juni 2026 07:45 WITA', author: 'Isro N. S.', status: 'Published', color: 'text-indigo-500', bg: 'bg-indigo-50' },
                      { icon: Radar, title: 'Citra Radar Kupang', date: '26 Juni 2026 09:30 WITA', author: 'Sistem', status: 'Published', color: 'text-emerald-500', bg: 'bg-emerald-50' },
                      { icon: Satellite, title: 'Citra Satelit Himawari-9', date: '26 Juni 2026 09:30 WITA', author: 'Sistem', status: 'Published', color: 'text-sky-500', bg: 'bg-sky-50' },
                    ].map((item, idx) => (
                      <div key={idx} className="flex items-center gap-4 p-3 hover:bg-slate-50/80 rounded-xl transition-all group border border-transparent hover:border-slate-100">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${item.bg} ${item.color}`}>
                          <item.icon size={20} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h4 className="text-sm font-bold text-slate-800 truncate mb-0.5">{item.title}</h4>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                            <span>{item.date}</span>
                            <span className="w-1 h-1 rounded-full bg-slate-300"></span>
                            <span className="font-medium text-slate-600 truncate">{item.author}</span>
                          </div>
                        </div>
                        <div className="shrink-0 flex items-center gap-3">
                          <StatusBadge status={item.status} />
                          <button className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors border border-transparent hover:border-blue-100" title="Download">
                            <Download size={18} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Notifikasi Penting Card */}
                <div className="bg-white rounded-xl shadow-sm border border-slate-100">
                  <div className="p-4 border-b border-slate-100">
                    <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wide">Notifikasi Penting</h2>
                  </div>
                  <div className="p-4 space-y-3">
                    <div className="bg-amber-50/80 border border-amber-200/60 rounded-xl p-3 flex items-start gap-3 cursor-pointer hover:bg-amber-100/50 transition-colors">
                      <AlertTriangle className="text-amber-500 shrink-0 mt-0.5" size={18} />
                      <div className="flex-1">
                        <h4 className="text-xs font-bold text-amber-900 mb-0.5">Posting Telegram belum dilakukan</h4>
                        <p className="text-[11px] text-amber-700/80">Deadline 10:00 WITA • Sisa 15 menit</p>
                      </div>
                      <MoreHorizontal className="text-amber-400" size={16} />
                    </div>
                    
                    <div className="bg-red-50/80 border border-red-100 rounded-xl p-3 flex items-start gap-3 cursor-pointer hover:bg-red-100/50 transition-colors">
                      <XCircle className="text-red-500 shrink-0 mt-0.5" size={18} />
                      <div className="flex-1">
                        <h4 className="text-xs font-bold text-red-900 mb-0.5">Website gagal publish</h4>
                        <p className="text-[11px] text-red-700/80">Terakhir: 26 Juni 2026 09:15 WITA</p>
                      </div>
                      <MoreHorizontal className="text-red-400" size={16} />
                    </div>

                    <div className="bg-blue-50/80 border border-blue-100 rounded-xl p-3 flex items-start gap-3 cursor-pointer hover:bg-blue-100/50 transition-colors">
                      <Info className="text-blue-500 shrink-0 mt-0.5" size={18} />
                      <div className="flex-1">
                        <h4 className="text-xs font-bold text-blue-900 mb-0.5">Update aplikasi tersedia</h4>
                        <p className="text-[11px] text-blue-700/80">Versi 2.4.1 • Klik untuk update</p>
                      </div>
                      <MoreHorizontal className="text-blue-400" size={16} />
                    </div>
                  </div>
                </div>

              </div>

              {/* Right Column (Quick Actions, Checklist, Weather) */}
              <div className="lg:col-span-4 flex flex-col gap-6">
                
                {/* Quick Action Card */}
                <div className="bg-white rounded-xl shadow-sm border border-slate-100">
                  <div className="p-4 border-b border-slate-100">
                    <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wide">Quick Action</h2>
                  </div>
                  <div className="p-4 grid grid-cols-2 gap-3">
                    <button className="flex items-center gap-2 p-3 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold text-sm transition-colors border border-blue-100 group">
                      <Plus size={18} className="text-blue-500 group-hover:scale-110 transition-transform" />
                      <span>Buat Prospek</span>
                    </button>
                    <button className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 font-semibold text-sm transition-colors border border-amber-100 group">
                      <Plus size={18} className="text-amber-500 group-hover:scale-110 transition-transform" />
                      <span>Buat Peringatan Dini</span>
                    </button>
                    <button className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold text-sm transition-colors border border-emerald-100 group">
                      <Upload size={18} className="text-emerald-500 group-hover:-translate-y-0.5 transition-transform" />
                      <span>Upload Produk</span>
                    </button>
                    <button className="flex items-center gap-2 p-3 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 font-semibold text-sm transition-colors border border-purple-100 group">
                      <Eye size={18} className="text-purple-500 group-hover:scale-110 transition-transform" />
                      <span>View Arsip</span>
                    </button>
                    <button className="flex items-center gap-2 p-3 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 font-semibold text-sm transition-colors border border-sky-100 group">
                      <Monitor size={18} className="text-sky-500 group-hover:scale-110 transition-transform" />
                      <span>Monitoring</span>
                    </button>
                    <button className="flex items-center gap-2 p-3 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold text-sm transition-colors border border-slate-200 group">
                      <Settings size={18} className="text-slate-500 group-hover:rotate-45 transition-transform duration-300" />
                      <span>Pengaturan</span>
                    </button>
                  </div>
                </div>

                {/* Checklist Operasional Card */}
                <div className="bg-white rounded-xl shadow-sm border border-slate-100 relative overflow-hidden">
                  <div className="p-4 border-b border-slate-100 flex justify-between items-center">
                    <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wide">Checklist Operasional Hari Ini</h2>
                    <span className="text-sm font-bold text-emerald-500">60%</span>
                  </div>
                  <div className="p-5 flex">
                    <div className="space-y-3 flex-1 relative z-10">
                      {[
                        { label: 'Prospek Cuaca', done: true },
                        { label: 'Peringatan Dini', done: true },
                        { label: 'Posting Facebook', done: true },
                        { label: 'Posting Telegram', done: false },
                        { label: 'Update Website', done: false },
                        { label: 'Laporan Harian', done: false },
                      ].map((item, idx) => (
                        <div key={idx} className="flex items-center gap-2.5 group cursor-pointer">
                          <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                            item.done ? 'bg-emerald-500 border-emerald-500' : 'border-slate-300 group-hover:border-slate-400'
                          }`}>
                            {item.done && <CheckCircle2 size={12} className="text-white" />}
                          </div>
                          <span className={`text-sm ${item.done ? 'text-slate-800 font-medium' : 'text-slate-500'}`}>{item.label}</span>
                        </div>
                      ))}
                    </div>
                    
                    {/* Illustration Area */}
                    <div className="w-32 flex flex-col items-center justify-center pt-2 relative z-10">
                       <div className="relative mb-3">
                         <div className="w-16 h-20 bg-blue-50 rounded-xl border-2 border-blue-100 relative shadow-inner">
                           <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-8 h-4 bg-slate-200 rounded-full border-2 border-white shadow-sm"></div>
                           <div className="absolute top-4 left-3 right-3 h-1.5 bg-blue-200 rounded-full"></div>
                           <div className="absolute top-7 left-3 w-6 h-1.5 bg-blue-200 rounded-full"></div>
                           <div className="absolute top-10 left-3 flex items-center gap-1.5">
                             <CheckCircle2 size={10} className="text-emerald-500" />
                             <div className="w-6 h-1.5 bg-slate-200 rounded-full"></div>
                           </div>
                           <div className="absolute top-14 left-3 flex items-center gap-1.5">
                             <CheckCircle2 size={10} className="text-emerald-500" />
                             <div className="w-6 h-1.5 bg-slate-200 rounded-full"></div>
                           </div>
                         </div>
                       </div>
                       <p className="text-xs font-bold text-amber-500 text-center leading-tight">
                         3 kegiatan<br/>belum selesai
                       </p>
                    </div>
                  </div>
                  {/* Subtle Background decoration */}
                  <div className="absolute -bottom-10 -right-10 w-40 h-40 bg-blue-50/50 rounded-full blur-2xl pointer-events-none"></div>
                </div>

                {/* Kondisi Cuaca Saat Ini Card */}
                <div className="bg-white rounded-xl shadow-sm border border-slate-100">
                  <div className="p-4 border-b border-slate-100">
                    <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wide">Kondisi Cuaca Saat Ini - El Tari Kupang</h2>
                  </div>
                  <div className="p-5 flex items-center gap-6">
                    <div className="flex flex-col items-center justify-center shrink-0">
                      <CloudSun size={56} className="text-amber-500 mb-2 drop-shadow-sm" strokeWidth={1.5} />
                      <div className="flex items-start">
                        <span className="text-4xl font-bold text-slate-800 tracking-tighter">28</span>
                        <span className="text-xl font-semibold text-slate-600 mt-1">°C</span>
                      </div>
                      <span className="text-sm font-medium text-slate-500 mt-1">Berawan</span>
                    </div>
                    
                    <div className="flex-1 grid grid-cols-3 gap-y-4 gap-x-2">
                      <div>
                        <div className="text-[10px] text-slate-500 font-medium mb-0.5">RH</div>
                        <div className="text-sm font-bold text-slate-800">82%</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500 font-medium mb-0.5">Wind</div>
                        <div className="text-sm font-bold text-slate-800">120° / 8 kt</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500 font-medium mb-0.5">Visibility</div>
                        <div className="text-sm font-bold text-slate-800">8 km</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500 font-medium mb-0.5">Pressure</div>
                        <div className="text-sm font-bold text-slate-800">1012 hPa</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500 font-medium mb-0.5">Rain</div>
                        <div className="text-sm font-bold text-slate-800">0 mm</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500 font-medium mb-0.5">Update</div>
                        <div className="text-sm font-bold text-slate-800">09:40 WITA</div>
                      </div>
                    </div>
                  </div>
                  <div className="p-3 border-t border-slate-50 bg-slate-50/50 rounded-b-xl text-center">
                    <button className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center justify-center gap-1 w-full">
                      Lihat Detail Observasi <ArrowRight size={14} />
                    </button>
                  </div>
                </div>

              </div>
            </div>
            
            {/* Footer */}
            <footer className="pt-6 pb-2 flex flex-col md:flex-row justify-between items-center text-xs font-medium text-slate-400 gap-4">
              <p>© 2026 BMKG - Stasiun Meteorologi Kelas II El Tari Kupang</p>
              <div className="flex items-center gap-4">
                <a href="#" className="hover:text-slate-600 transition-colors">Dokumentasi</a>
                <span className="w-px h-3 bg-slate-300"></span>
                <a href="#" className="hover:text-slate-600 transition-colors">Kebijakan Privasi</a>
                <span className="w-px h-3 bg-slate-300"></span>
                <a href="#" className="hover:text-slate-600 transition-colors">Kontak</a>
                <span className="w-px h-3 bg-slate-300"></span>
                <span>Version 2.4.1</span>
              </div>
            </footer>

          </div>
        </div>
      </main>
    </div>
  );
}