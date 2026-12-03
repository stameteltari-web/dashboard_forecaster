import React, { useState, useEffect } from 'react';
import { Zap, Quote } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function Ticker() {
  const [messages, setMessages] = useState([]);
  const [personalMotto, setPersonalMotto] = useState(null);
  const [loading, setLoading] = useState(true);
  const { isAuthenticated, user } = useAuth();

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

  // Fetch personal motto for logged-in users
  useEffect(() => {
    if (!isAuthenticated) {
      setPersonalMotto(null);
      return;
    }
    const fetchPersonalMotto = async () => {
      try {
        const res = await fetch('/api/ticker/personal', { credentials: 'same-origin' });
        if (res.ok) {
          const data = await res.json();
          setPersonalMotto(data.motto);
        }
      } catch (err) {
        // Silently fail - personal motto is optional
      }
    };
    fetchPersonalMotto();
  }, [isAuthenticated, user?.id]);

  const allEmpty = messages.length === 0 && !personalMotto;
  if (loading || allEmpty) return null;

  return (
    <div className="bg-[#1A499A] text-white py-1.5 overflow-hidden whitespace-nowrap relative z-40 border-b border-[#4D99D3]/30 shrink-0">
      <div className="flex animate-marquee items-center gap-20">
        {/* Personal motto (only visible to the logged-in user) */}
        {personalMotto && (
          <span className="flex items-center gap-2 font-bold text-[10px] uppercase tracking-wider text-[#8DC341]">
            <Quote size={13} className="fill-[#8DC341] text-[#8DC341]" /> {personalMotto}
          </span>
        )}
        {messages.map((msg, index) => (
          <span key={msg.id} className={`flex items-center gap-2 font-bold text-[10px] uppercase tracking-wider ${index % 2 === 1 ? 'opacity-85' : ''}`}>
            <Zap size={13} className="fill-[#FAC016] text-[#FAC016]" /> {msg.content}
          </span>
        ))}
        {/* Duplicate for seamless loop if content is short */}
        {personalMotto && (
          <span className="flex items-center gap-2 font-bold text-[10px] uppercase tracking-wider text-[#8DC341]">
            <Quote size={13} className="fill-[#8DC341] text-[#8DC341]" /> {personalMotto}
          </span>
        )}
        {messages.map((msg, index) => (
          <span key={`dup-${msg.id}`} className={`flex items-center gap-2 font-bold text-[10px] uppercase tracking-wider ${index % 2 === 1 ? 'opacity-85' : ''}`}>
             <Zap size={13} className="fill-[#FAC016] text-[#FAC016]" /> {msg.content}
          </span>
        ))}
        {/* Second Duplicate just in case */}
        {messages.length < 3 && messages.map((msg, index) => (
          <span key={`dup2-${msg.id}`} className={`flex items-center gap-2 font-bold text-[10px] uppercase tracking-wider ${index % 2 === 1 ? 'opacity-85' : ''}`}>
             <Zap size={13} className="fill-[#FAC016] text-[#FAC016]" /> {msg.content}
          </span>
        ))}
      </div>
    </div>
  );
}
