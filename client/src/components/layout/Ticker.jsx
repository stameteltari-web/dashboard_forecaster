import React, { useState, useEffect } from 'react';
import { Zap } from 'lucide-react';

export default function Ticker() {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchTicker = async () => {
      try {
        const res = await fetch('/api/ticker');
        if (res.ok) {
          const data = await res.json();
          setMessages(data);
        }
      } catch (err) {
        console.error('Ticker fetch error:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchTicker();
    
    // Poll every 5 minutes for updates
    const interval = setInterval(fetchTicker, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  if (loading || messages.length === 0) return null;

  return (
    <div className="bg-blue-600 text-white py-1.5 overflow-hidden whitespace-nowrap relative z-[110] shadow-sm">
      <div className="flex animate-marquee items-center gap-20">
        {messages.map((msg, index) => (
          <span key={msg.id} className={`flex items-center gap-2 font-bold text-[10px] uppercase tracking-wider ${index % 2 === 1 ? 'opacity-80' : ''}`}>
            <Zap size={14} className="fill-amber-300 text-amber-300" /> {msg.content}
          </span>
        ))}
        {/* Duplicate for seamless loop if content is short */}
        {messages.map((msg, index) => (
          <span key={`dup-${msg.id}`} className={`flex items-center gap-2 font-bold text-[10px] uppercase tracking-wider ${index % 2 === 1 ? 'opacity-80' : ''}`}>
             <Zap size={14} className="fill-amber-300 text-amber-300" /> {msg.content}
          </span>
        ))}
        {/* Second Duplicate just in case */}
        {messages.length < 3 && messages.map((msg, index) => (
          <span key={`dup2-${msg.id}`} className={`flex items-center gap-2 font-bold text-[10px] uppercase tracking-wider ${index % 2 === 1 ? 'opacity-80' : ''}`}>
             <Zap size={14} className="fill-amber-300 text-amber-300" /> {msg.content}
          </span>
        ))}
      </div>
    </div>
  );
}
