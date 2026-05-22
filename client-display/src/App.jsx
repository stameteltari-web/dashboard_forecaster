import { useState, useEffect } from 'react'

function App() {
  const [currentTime, setCurrentTime] = useState(new Date())
  const [config, setConfig] = useState(null)
  const [error, setError] = useState(null)

  // Clock Ticker
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  // Config Polling (10s)
  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const res = await fetch('http://localhost:8000/api/display/settings')
        if (res.ok) {
          const json = await res.json()
          if (json.status === 'success') {
            setConfig(json.data)
            setError(null)
          }
        }
      } catch (err) {
        console.error("Gagal terhubung ke server:", err)
        setError("Network Error: Backend unreachable")
      }
    }

    fetchConfig()
    const interval = setInterval(fetchConfig, 10000) // Poll every 10s
    return () => clearInterval(interval)
  }, [])

  // Loading State
  if (!config) {
    return (
      <div className="w-full h-screen bg-slate-900 text-slate-100 flex items-center justify-center">
        <div className="text-center animate-pulse">
          <div className="w-16 h-16 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-xl tracking-widest text-slate-400">CONNECTING TO CMS...</p>
          {error && <p className="text-red-400 mt-2 text-sm">{error}</p>}
        </div>
      </div>
    )
  }

  // Derived styling from theme
  const isDark = config.theme.includes('dark');
  const bgMain = config.theme === 'solid-blue' ? 'bg-[#002d5e]' : isDark ? 'bg-slate-900' : 'bg-slate-50';
  const textMain = isDark || config.theme === 'solid-blue' ? 'text-slate-100' : 'text-slate-800';
  const headerBg = isDark ? 'bg-slate-900/50 border-slate-800' : config.theme === 'solid-blue' ? 'bg-[#002147]/80 border-blue-900' : 'bg-white/50 border-slate-200';

  // Helper check
  const isWidgetActive = (type) => config.widgets.some(w => w.type === type && w.active);

  return (
    <div className={`w-full h-screen ${bgMain} ${textMain} flex flex-col font-sans overflow-hidden relative transition-colors duration-1000`}>
      
      {/* Dynamic Background Image/Video */}
      {config.background_url && (
        <div className="absolute inset-0 z-0 overflow-hidden">
          {config.background_url.endsWith('.mp4') ? (
            <video autoPlay loop muted playsInline className="w-full h-full object-cover opacity-60">
              <source src={config.background_url} type="video/mp4" />
            </video>
          ) : (
            <img src={config.background_url} className="w-full h-full object-cover opacity-60" alt="background" />
          )}
          {/* Dark Overlay for readability */}
          <div className="absolute inset-0 bg-slate-900/40"></div>
        </div>
      )}

      {/* Header (10% height) - Always on top */}
      <header className={`h-[10%] min-h-[80px] px-8 flex items-center justify-between border-b backdrop-blur-md z-10 shadow-lg ${headerBg} transition-all`}>
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-blue-600 rounded-full flex justify-center items-center font-bold text-white shadow-[0_0_15px_rgba(37,99,235,0.5)]">
            BMKG
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-wider">STASIUN METEOROLOGI KELAS II EL TARI KUPANG</h1>
            <p className={`text-sm tracking-widest uppercase ${isDark || config.theme === 'solid-blue' ? 'text-blue-300' : 'text-blue-600 font-semibold'}`}>Portal Layanan Cuaca Digital</p>
          </div>
        </div>
        
        {isWidgetActive('clock') && (
          <div className="text-right">
            <div className={`text-4xl font-light tracking-widest drop-shadow-[0_0_10px_rgba(52,211,153,0.3)] ${isDark || config.theme === 'solid-blue' ? 'text-emerald-400' : 'text-emerald-600 font-medium'}`}>
              {currentTime.toLocaleTimeString('id-ID', { hour12: false })}
            </div>
            <div className={`text-sm uppercase tracking-widest mt-1 ${isDark || config.theme === 'solid-blue' ? 'text-slate-400' : 'text-slate-500 font-bold'}`}>
              {currentTime.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </div>
          </div>
        )}
      </header>

      {/* Main Content Area (85% height) */}
      <main className="flex-1 relative w-full p-8 z-10 flex gap-6 overflow-hidden">
        
        {/* If Split Screen */}
        {config.layout_mode === 'split-screen' && isWidgetActive('carousel_harian') ? (
          <>
            <div className="flex-none w-[65%] h-full flex flex-col">
              {/* Carousel Panel (Simulated) */}
              <div className={`flex-1 rounded-3xl overflow-hidden shadow-2xl backdrop-blur-xl border flex flex-col ${isDark ? 'bg-slate-800/60 border-slate-700' : 'bg-white/80 border-slate-200'}`}>
                <div className={`p-4 border-b ${isDark ? 'border-slate-700 bg-slate-800/80' : 'border-slate-200 bg-white/90'}`}>
                   <h2 className="text-xl font-bold tracking-widest flex items-center gap-3">
                     <span className="w-3 h-3 rounded-full bg-red-500 animate-pulse"></span>
                     PRAKIRAAN CUACA HARIAN - NUSA TENGGARA TIMUR
                   </h2>
                </div>
                <div className="flex-1 p-8 flex items-center justify-center">
                   <div className="text-center p-12 border-2 border-dashed border-slate-500/30 rounded-2xl">
                     <i className="text-6xl text-slate-400 mb-4 block">🌦️</i>
                     <h3 className="text-2xl font-light mb-2">Peta Cuaca 3 Hari Kedepan (Slide 1/3)</h3>
                     <p className={`text-sm ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Modul integrasi grafis real-time akan dipasang di sini.</p>
                   </div>
                </div>
              </div>
            </div>
            
            <div className="flex-1 h-full flex flex-col gap-6">
               <div className={`h-[40%] rounded-2xl shadow-xl backdrop-blur border overflow-hidden p-6 ${isDark ? 'bg-blue-900/20 border-blue-800/50' : 'bg-blue-50 border-blue-200'}`}>
                  <h3 className="font-bold text-lg mb-4 text-blue-500">Kondisi Bandara El Tari (WATT)</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div className={`p-4 rounded-xl ${isDark ? 'bg-slate-800/50' : 'bg-white shadow'}`}>
                      <p className="text-xs uppercase tracking-widest opacity-70">Arah Angin</p>
                      <p className="text-3xl font-light mt-1">120°</p>
                    </div>
                    <div className={`p-4 rounded-xl ${isDark ? 'bg-slate-800/50' : 'bg-white shadow'}`}>
                      <p className="text-xs uppercase tracking-widest opacity-70">Kecepatan</p>
                      <p className="text-3xl font-light mt-1">15 KT</p>
                    </div>
                  </div>
               </div>

               <div className={`flex-1 rounded-2xl shadow-xl backdrop-blur border overflow-hidden p-6 flex flex-col items-center justify-center ${isDark ? 'bg-red-900/10 border-red-900/30' : 'bg-red-50 border-red-100'}`}>
                  <div className="w-20 h-20 bg-red-500 rounded-full flex items-center justify-center text-white mb-4 animate-[pulse_2s_infinite]">
                    <span className="text-3xl">!</span>
                  </div>
                  <h3 className="font-bold text-xl text-red-500 mb-2">PERINGATAN DINI AKTIF</h3>
                  <p className="text-center text-sm opacity-80 max-w-[200px]">Hujan Lebat disertai Kilat/Petir di wilayah Kota Kupang.</p>
               </div>
            </div>
          </>
        ) : config.layout_mode === 'full-carousel' ? (
          <div className={`w-full h-full rounded-3xl shadow-2xl backdrop-blur-xl border flex items-center justify-center ${isDark ? 'bg-slate-800/60 border-slate-700' : 'bg-white/80 border-slate-200'}`}>
             <h2 className="text-5xl font-light">Fullscreen Graphic Mode</h2>
          </div>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-center opacity-50">
             <h2 className="text-3xl mb-4">Dashboard Grid View</h2>
             <p>Select Carousel Mode for the TV Layout.</p>
          </div>
        )}

      </main>

      {/* Footer / Ticker (5% height) */}
      {isWidgetActive('ticker_dinamika') && (
        <footer className={`h-12 border-t flex items-center overflow-hidden whitespace-nowrap px-4 z-20 relative transition-colors ${
          config.theme === 'solid-blue' ? 'bg-[#001733] border-blue-900 text-emerald-400' :
          isDark ? 'bg-emerald-950/80 border-emerald-900/30 text-emerald-400' : 
          'bg-emerald-600 border-emerald-700 text-white shadow-inner'
        }`}>
          <div className="animate-[marquee_20s_linear_infinite] font-medium tracking-wide text-lg flex gap-12">
            <span><strong className={isDark || config.theme === 'solid-blue' ? 'text-emerald-300' : 'text-emerald-100'}>HIMBAUAN PUSMET:</strong> Waspada potensi hujan ringan - sedang pada periode siang dan sore di sebagian pulau semau dan kota kupang.</span>
            <span><strong className={isDark || config.theme === 'solid-blue' ? 'text-emerald-300' : 'text-emerald-100'}>INFO GEMPA:</strong> Tidak ada kejadian gempa signifikan dalam 24 jam terakhir.</span>
            <span><strong className={isDark || config.theme === 'solid-blue' ? 'text-emerald-300' : 'text-emerald-100'}>DINAMIKA ATMOSFER:</strong> Suhu muka laut di perairan NTT umumnya hangat memicu penguapan.</span>
          </div>
        </footer>
      )}

      {/* Custom Keyframes */}
      <style dangerouslySetInnerHTML={{__html: `
        @keyframes marquee {
          0% { transform: translateX(100vw); }
          100% { transform: translateX(-200%); }
        }
      `}} />
    </div>
  )
}

export default App
