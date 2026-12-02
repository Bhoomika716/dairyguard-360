import React, { useState, useEffect } from 'react';
import { IconClose, IconSend, IconCheck } from '../ui/Icons';
import { askAIAdvisor } from '../../services/api';

interface AIAssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  source?: string;
  factors?: string[];
  timestamp: string;
}

const SUGGESTED_PROMPTS = [
  'Why did energy consumption increase today?',
  'Which area has the highest hygiene risk?',
  'Which collection center is underperforming?',
  'What should the plant manager investigate first?',
];

let messageSequence = 1;
function createMessageId(suffix: string): string {
  messageSequence += 1;
  return `msg-${messageSequence}-${suffix}`;
}

export const AIAssistantDrawer: React.FC<AIAssistantDrawerProps> = ({ isOpen, onClose }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'ai',
      text: 'DairyGuard AI Advisor is ready. Responses are synthesized from current database telemetry across Energy, Hygiene, and Packaging Recovery.',
      source: 'DETERMINISTIC_DB_RULES',
      timestamp: 'Session start',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const handleSend = async (questionText?: string) => {
    const q = (questionText ?? input).trim();
    if (!q || loading) return;

    const userMsg: ChatMessage = {
      id: createMessageId('u'),
      sender: 'user',
      text: q,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!questionText) setInput('');
    setLoading(true);

    try {
      const res = await askAIAdvisor(q);
      const aiMsg: ChatMessage = {
        id: createMessageId('a'),
        sender: 'ai',
        text: res.answer,
        source: res.reasoning_source || 'DETERMINISTIC_DB_RULES',
        factors: res.key_factors,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: createMessageId('e'),
          sender: 'ai',
          text: err?.message || 'Unable to query plant telemetry from the local backend.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#17231F]/35 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-drawer-title"
    >
      <div className="w-full max-w-lg bg-[#FAFAF7] border-l border-[#DCE1DA] h-full flex flex-col shadow-xl">
        <div className="p-4 border-b border-[#DCE1DA] flex items-center justify-between bg-[#ECEEE9]">
          <div>
            <h2 id="ai-drawer-title" className="font-bold text-sm text-[#17231F]">
              DairyGuard AI Plant Advisor
            </h2>
            <p className="text-xs text-[#626C65]">
              Database-grounded operational decision support (simulated telemetry)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Advisor"
            className="p-1.5 rounded-lg text-[#626C65] hover:text-[#17231F] hover:bg-[#FAFAF7] transition"
          >
            <IconClose className="h-4 w-4" />
          </button>
        </div>

        <div className="p-3 border-b border-[#DCE1DA] bg-[#F5F5F0] flex flex-wrap gap-1.5">
          {SUGGESTED_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => handleSend(prompt)}
              className="text-xs bg-[#FAFAF7] hover:bg-[#ECEEE9] text-[#17231F] border border-[#DCE1DA] px-2.5 py-1 rounded-md transition text-left"
            >
              {prompt}
            </button>
          ))}
        </div>

        <div className="flex-1 p-4 overflow-y-auto space-y-4">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-xl p-3.5 text-sm leading-relaxed border ${
                  m.sender === 'user'
                    ? 'bg-[#176B50] text-white border-[#176B50]'
                    : 'bg-white text-[#17231F] border-[#DCE1DA]'
                }`}
              >
                <p className="whitespace-pre-line">{m.text}</p>

                {m.factors && m.factors.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-[#DCE1DA] space-y-1">
                    <p className="text-[11px] font-mono uppercase tracking-wider text-[#626C65]">
                      Telemetry Factors
                    </p>
                    <ul className="text-xs text-[#17231F] space-y-1">
                      {m.factors.map((f, i) => (
                        <li key={i} className="flex items-center gap-1.5">
                          <IconCheck className="h-3.5 w-3.5 text-[#176B50] shrink-0" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div
                  className={`mt-2 flex items-center justify-between gap-4 text-[11px] font-mono ${
                    m.sender === 'user' ? 'text-white/80' : 'text-[#626C65]'
                  }`}
                >
                  <span>{m.timestamp}</span>
                  {m.source && <span>{m.source}</span>}
                </div>
              </div>
            </div>
          ))}

          {loading && (
            <div className="text-xs font-mono text-[#626C65]">
              Evaluating database telemetry...
            </div>
          )}
        </div>

        <div className="p-3 border-t border-[#DCE1DA] bg-[#ECEEE9]">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2"
          >
            <label htmlFor="ai-advisor-input" className="sr-only">
              Ask a question about plant telemetry
            </label>
            <input
              id="ai-advisor-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about energy spikes, hygiene zones, or recovery..."
              className="dg-input flex-1 px-3 py-2"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send question"
              className="p-2.5 rounded-lg bg-[#176B50] hover:bg-[#11543E] disabled:opacity-50 text-white transition"
            >
              <IconSend className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
