const fs = require('fs');
const path = require('path');

const targetDir = 'D:\\wego\\wego-web';

const files = {

// ═══════════════════════════════════════════════════════════════
// API CLIENT
// ═══════════════════════════════════════════════════════════════
'src/lib/api-client.ts': `import axios from 'axios';

const API_BASE = 'https://wego-platform-deploy.onrender.com/api/v1';

export const apiClient = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
  timeout: 60000, // 60s — AI responses can be slow
});

// ─── Conversation APIs ──────────────────────────────────────────
export async function createConversation(title?: string) {
  const res = await apiClient.post('/ai/conversations', { title });
  return res.data;
}

export async function sendMessage(conversationId: number, content: string) {
  const res = await apiClient.post(\`/ai/conversations/\${conversationId}/messages\`, { content });
  return res.data;
}

export async function getConversation(conversationId: number) {
  const res = await apiClient.get(\`/ai/conversations/\${conversationId}\`);
  return res.data;
}

export async function listConversations() {
  const res = await apiClient.get('/ai/conversations');
  return res.data;
}

// ─── Trip APIs ──────────────────────────────────────────────────
export async function generateTrip(data: {
  destination: string;
  numberOfDays?: number;
  numberOfPeople?: number;
  budget?: number;
  interests?: string[];
}) {
  const res = await apiClient.post('/ai/trips/generate-trip', data);
  return res.data; // { tripId, status }
}

export async function pollTripStatus(tripId: number) {
  const res = await apiClient.get(\`/ai/trips/generate-trip/\${tripId}/status\`);
  return res.data; // { id, status, title, updatedAt }
}
`,

// ═══════════════════════════════════════════════════════════════
// APP — Routes (Chat và CreateTrip tách biệt)
// ═══════════════════════════════════════════════════════════════
'src/App.tsx': `import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import ChatPage from './pages/ChatPage';
import CreateTripPage from './pages/CreateTripPage';
import TripDetailsPage from './pages/TripDetailsPage';

function App() {
  return (
    <div className="min-h-screen bg-gray-100 flex justify-center">
      <div className="w-full max-w-md bg-white min-h-screen shadow-2xl relative overflow-x-hidden">
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Navigate to="/ai-chat" replace />} />
            <Route path="/ai-chat" element={<ChatPage />} />
            <Route path="/create-trip" element={<CreateTripPage />} />
            <Route path="/trip/:id" element={<TripDetailsPage />} />
          </Routes>
        </BrowserRouter>
      </div>
    </div>
  );
}

export default App;
`,

// ═══════════════════════════════════════════════════════════════
// CHAT PAGE — Gọi API thật, tự tạo conversation
// ═══════════════════════════════════════════════════════════════
'src/pages/ChatPage.tsx': `import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, MoreVertical, Send, Sparkles, Loader2, MapPin, Star } from 'lucide-react';
import { createConversation, sendMessage } from '../lib/api-client';

interface SuggestedPlace {
  placeCacheId: number;
  googlePlaceId: string;
  name: string;
}

interface ChatMessage {
  id: string;
  sender: 'USER' | 'AI';
  content: string;
  timestamp: string;
  suggestedPlaces?: SuggestedPlace[];
}

export default function ChatPage() {
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const ensureConversation = async (): Promise<number> => {
    if (conversationId) return conversationId;
    const conv = await createConversation();
    setConversationId(conv.id);
    return conv.id;
  };

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;
    const text = input.trim();

    const userMsg: ChatMessage = {
      id: 'u-' + Date.now(),
      sender: 'USER',
      content: text,
      timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
    };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);
    setError(null);

    try {
      const convId = await ensureConversation();
      const data = await sendMessage(convId, text);

      const aiMsg: ChatMessage = {
        id: 'a-' + Date.now(),
        sender: 'AI',
        content: data.content,
        timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        suggestedPlaces: data.suggestedPlaces || undefined,
      };
      setMessages(prev => [...prev, aiMsg]);
    } catch (err: any) {
      const errText = err.response?.data?.message || err.message || 'Lỗi không xác định';
      setError(errText);
      const errMsg: ChatMessage = {
        id: 'e-' + Date.now(),
        sender: 'AI',
        content: '⚠️ Lỗi: ' + (Array.isArray(errText) ? errText.join(', ') : errText),
        timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages(prev => [...prev, errMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-screen bg-[#f8f9fa] font-sans">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-white shadow-sm z-10 shrink-0">
        <button onClick={() => navigate('/')} className="p-2 text-blue-600">
          <ArrowLeft size={24} />
        </button>
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 bg-blue-600 rounded-full flex items-center justify-center text-white">
            <Sparkles size={18} />
          </div>
          <div>
            <h1 className="text-[17px] font-bold text-slate-900 leading-tight">WEGO AI</h1>
            <div className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              <span className="text-[11px] text-slate-500">Trực tuyến</span>
            </div>
          </div>
        </div>
        <button onClick={() => navigate('/create-trip')} className="px-3 py-1.5 bg-blue-50 text-blue-600 rounded-lg text-[12px] font-medium hover:bg-blue-100 transition-colors">
          Tạo trip
        </button>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 pb-24">
        {messages.length === 0 && (
          <div className="text-center mt-16 space-y-3">
            <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto">
              <Sparkles size={28} className="text-blue-600" />
            </div>
            <h2 className="text-lg font-semibold text-slate-800">Xin chào! 👋</h2>
            <p className="text-sm text-slate-500 max-w-[260px] mx-auto">Hãy hỏi mình về các địa điểm du lịch, quán ăn, cafe... ở bất kỳ đâu!</p>
            <div className="flex flex-wrap gap-2 justify-center mt-4">
              {['Cafe view đẹp Đà Lạt ☕', 'Phở ngon Hà Nội 🍜', 'Biển đẹp Phú Quốc 🏖️'].map(q => (
                <button key={q} onClick={() => { setInput(q); }} className="px-3 py-2 bg-white border border-blue-200 text-blue-700 rounded-full text-[13px] hover:bg-blue-50 transition-colors shadow-sm">
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map(msg => (
          msg.sender === 'USER' ? (
            <div key={msg.id} className="flex justify-end">
              <div className="bg-[#0b5c9c] text-white px-4 py-3 rounded-2xl rounded-tr-sm max-w-[85%] shadow-sm">
                <p className="text-[15px] leading-relaxed">{msg.content}</p>
                <p className="text-right text-[11px] text-blue-200 mt-1">{msg.timestamp}</p>
              </div>
            </div>
          ) : (
            <div key={msg.id} className="flex flex-col items-start max-w-[95%] space-y-3">
              <div className="bg-white text-slate-800 px-4 py-3 rounded-2xl rounded-tl-sm shadow-sm border border-gray-100">
                <p className="text-[15px] leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                <p className="text-[11px] text-slate-400 mt-1">{msg.timestamp}</p>
              </div>

              {msg.suggestedPlaces && msg.suggestedPlaces.length > 0 && (
                <>
                  <div className="flex overflow-x-auto gap-3 pb-2 w-full snap-x -mx-1 px-1">
                    {msg.suggestedPlaces.map((place, i) => (
                      <div key={i} className="snap-center shrink-0 w-[220px] bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                        <div className="h-28 bg-gradient-to-br from-blue-100 to-blue-50 flex items-center justify-center relative">
                          <MapPin size={32} className="text-blue-400" />
                          <div className="absolute top-2 right-2 bg-white/90 backdrop-blur-sm px-2 py-0.5 rounded-full flex items-center gap-1 text-[11px] font-medium shadow-sm">
                            <Star size={11} className="text-yellow-500 fill-yellow-500" />
                            GỢI Ý
                          </div>
                        </div>
                        <div className="p-3">
                          <h3 className="font-semibold text-blue-700 text-[14px] line-clamp-2 mb-1">{place.name}</h3>
                          <p className="text-[11px] text-gray-500 line-clamp-1">{place.googlePlaceId ? '📍 Google Maps' : ''}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                  <button
                    onClick={() => navigate('/create-trip')}
                    className="w-full bg-[#2979b9] hover:bg-blue-700 text-white font-medium py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-sm transition-colors text-[14px]"
                  >
                    <Sparkles size={16} /> Tạo kế hoạch từ gợi ý này
                  </button>
                </>
              )}
            </div>
          )
        ))}

        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-white text-slate-500 px-4 py-3 rounded-2xl rounded-tl-sm shadow-sm border border-gray-100 flex items-center gap-2">
              <Loader2 size={16} className="animate-spin text-blue-500" />
              <span className="text-[14px]">AI đang suy nghĩ...</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="fixed bottom-0 w-full max-w-md bg-white border-t border-gray-100 p-3 z-10">
        <form onSubmit={e => { e.preventDefault(); handleSend(); }} className="flex items-center gap-2">
          <input
            type="text"
            placeholder="Hỏi AI về chuyến đi..."
            className="flex-1 bg-gray-50 border border-gray-200 rounded-full px-4 py-2.5 outline-none text-[15px] focus:border-blue-400 focus:bg-white transition-colors"
            value={input}
            onChange={e => setInput(e.target.value)}
            disabled={isLoading}
          />
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            className="bg-[#005bb5] disabled:bg-blue-300 text-white p-3 rounded-full hover:bg-blue-800 transition-colors shrink-0 shadow-sm"
          >
            <Send size={20} />
          </button>
        </form>
      </div>
    </div>
  );
}
`,

// ═══════════════════════════════════════════════════════════════
// CREATE TRIP PAGE — Form độc lập, gọi generate-trip API
// ═══════════════════════════════════════════════════════════════
'src/pages/CreateTripPage.tsx': `import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Calendar, Users, Plane, Car, Train, ArrowRight, Loader2, MapPin, CheckCircle2, XCircle } from 'lucide-react';
import { generateTrip, pollTripStatus } from '../lib/api-client';

type TripState = 'form' | 'generating' | 'success' | 'failed';

export default function CreateTripPage() {
  const navigate = useNavigate();
  const [destination, setDestination] = useState('');
  const [numberOfDays, setNumberOfDays] = useState(3);
  const [numberOfPeople, setNumberOfPeople] = useState(2);
  const [budget, setBudget] = useState(5000000);
  const [interests, setInterests] = useState<string[]>([]);
  const [transport, setTransport] = useState('plane');

  const [tripState, setTripState] = useState<TripState>('form');
  const [statusText, setStatusText] = useState('');
  const [tripId, setTripId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const interestOptions = ['Ẩm thực', 'Thiên nhiên', 'Cafe', 'Lịch sử', 'Biển', 'Núi', 'Mua sắm', 'Nightlife'];

  const toggleInterest = (item: string) => {
    setInterests(prev => prev.includes(item) ? prev.filter(i => i !== item) : [...prev, item]);
  };

  const formatBudget = (v: number) => {
    if (v >= 1000000) return (v / 1000000).toFixed(v % 1000000 === 0 ? 0 : 1) + 'tr VNĐ';
    return (v / 1000).toFixed(0) + 'K VNĐ';
  };

  useEffect(() => {
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, []);

  const handleGenerate = async () => {
    if (!destination.trim()) {
      alert('Vui lòng nhập điểm đến!');
      return;
    }

    setTripState('generating');
    setStatusText('Đang gửi yêu cầu...');

    try {
      const result = await generateTrip({
        destination: destination.trim(),
        numberOfDays,
        numberOfPeople,
        budget,
        interests: interests.length > 0 ? interests : undefined,
      });

      setTripId(result.tripId);
      setStatusText('AI đang lên lịch trình cho bạn...');

      // Polling
      let pollCount = 0;
      pollRef.current = setInterval(async () => {
        pollCount++;
        try {
          const status = await pollTripStatus(result.tripId);
          if (status.status === 'DRAFT' || status.status === 'PLANNING' || status.status === 'COMPLETED') {
            if (pollRef.current) clearInterval(pollRef.current);
            setTripState('success');
            setStatusText('Lịch trình đã sẵn sàng!');
          } else if (status.status === 'GENERATION_FAILED') {
            if (pollRef.current) clearInterval(pollRef.current);
            setTripState('failed');
            setErrorMsg('AI không thể tạo lịch trình. Vui lòng thử lại.');
          } else {
            // Still GENERATING
            const dots = '.'.repeat((pollCount % 3) + 1);
            setStatusText('AI đang lên lịch trình' + dots + ' (' + (pollCount * 3) + 's)');
          }
        } catch {
          // Polling error — keep trying
        }
      }, 3000);
    } catch (err: any) {
      setTripState('failed');
      setErrorMsg(err.response?.data?.message || err.message || 'Có lỗi xảy ra');
    }
  };

  // ─── Generating / Success / Failed states ───────────────────────────────────
  if (tripState === 'generating') {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-[#f8f9fa] p-6 text-center">
        <div className="w-20 h-20 bg-blue-100 rounded-full flex items-center justify-center mb-6">
          <Loader2 size={36} className="animate-spin text-blue-600" />
        </div>
        <h2 className="text-xl font-bold text-slate-800 mb-2">Đang tạo chuyến đi</h2>
        <p className="text-slate-500 text-sm mb-1">{statusText}</p>
        <p className="text-[12px] text-slate-400">Điểm đến: {destination}</p>
      </div>
    );
  }

  if (tripState === 'success') {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-[#f8f9fa] p-6 text-center">
        <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center mb-6">
          <CheckCircle2 size={40} className="text-emerald-600" />
        </div>
        <h2 className="text-xl font-bold text-slate-800 mb-2">Tạo thành công! 🎉</h2>
        <p className="text-slate-500 text-sm mb-6">Lịch trình {destination} {numberOfDays} ngày đã sẵn sàng.</p>
        <button onClick={() => navigate('/trip/' + tripId)} className="bg-[#005bb5] text-white font-medium px-8 py-3 rounded-xl hover:bg-blue-700 transition-colors shadow-sm">
          Xem lịch trình →
        </button>
      </div>
    );
  }

  if (tripState === 'failed') {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-[#f8f9fa] p-6 text-center">
        <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mb-6">
          <XCircle size={40} className="text-red-500" />
        </div>
        <h2 className="text-xl font-bold text-slate-800 mb-2">Tạo thất bại</h2>
        <p className="text-red-500 text-sm mb-6">{errorMsg}</p>
        <button onClick={() => setTripState('form')} className="bg-[#005bb5] text-white font-medium px-8 py-3 rounded-xl hover:bg-blue-700 transition-colors shadow-sm">
          ← Thử lại
        </button>
      </div>
    );
  }

  // ─── Form ──────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col min-h-screen bg-[#f8f9fa] pb-24 font-sans">
      {/* Header */}
      <div className="flex items-center px-4 py-3 bg-white shadow-sm">
        <button onClick={() => navigate('/ai-chat')} className="p-2 text-blue-600">
          <ArrowLeft size={24} />
        </button>
        <h1 className="flex-1 text-center text-xl font-bold text-[#005bb5] pr-10">Tạo kế hoạch</h1>
      </div>

      <div className="p-5 space-y-5">
        {/* Destination */}
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1.5">Điểm đến *</label>
          <div className="relative">
            <MapPin size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-blue-500" />
            <input
              type="text"
              placeholder="Ví dụ: Đà Lạt, Phú Quốc, Hà Nội..."
              value={destination}
              onChange={e => setDestination(e.target.value)}
              className="w-full pl-10 pr-4 py-3.5 bg-white border border-gray-200 rounded-xl outline-none text-[15px] focus:border-blue-500 shadow-sm"
            />
          </div>
        </div>

        {/* Days & People */}
        <div className="flex gap-3">
          <div className="flex-1">
            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Số ngày</label>
            <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-3 flex items-center justify-between">
              <Calendar size={18} className="text-blue-500" />
              <div className="flex items-center gap-3">
                <button onClick={() => setNumberOfDays(Math.max(1, numberOfDays - 1))} className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-lg font-medium hover:bg-gray-200">−</button>
                <span className="text-[16px] font-semibold w-5 text-center">{numberOfDays}</span>
                <button onClick={() => setNumberOfDays(Math.min(14, numberOfDays + 1))} className="w-8 h-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center text-lg font-medium hover:bg-blue-200">+</button>
              </div>
            </div>
          </div>
          <div className="flex-1">
            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Số người</label>
            <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-3 flex items-center justify-between">
              <Users size={18} className="text-blue-500" />
              <div className="flex items-center gap-3">
                <button onClick={() => setNumberOfPeople(Math.max(1, numberOfPeople - 1))} className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-lg font-medium hover:bg-gray-200">−</button>
                <span className="text-[16px] font-semibold w-5 text-center">{numberOfPeople}</span>
                <button onClick={() => setNumberOfPeople(numberOfPeople + 1)} className="w-8 h-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center text-lg font-medium hover:bg-blue-200">+</button>
              </div>
            </div>
          </div>
        </div>

        {/* Budget */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
          <div className="flex justify-between items-center mb-3">
            <span className="text-sm font-semibold text-gray-700">Ngân sách dự kiến</span>
            <span className="text-[16px] font-bold text-[#005bb5]">{formatBudget(budget)}</span>
          </div>
          <input
            type="range" min="500000" max="50000000" step="500000"
            value={budget}
            onChange={e => setBudget(Number(e.target.value))}
            className="w-full h-1.5 bg-blue-100 rounded-lg appearance-none cursor-pointer accent-blue-600"
          />
          <div className="flex justify-between text-[11px] font-medium text-gray-400 mt-2 uppercase">
            <span>Tiết kiệm</span><span>Sang chảnh</span>
          </div>
        </div>

        {/* Interests */}
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-2">Sở thích</label>
          <div className="flex flex-wrap gap-2">
            {interestOptions.map(item => (
              <button
                key={item}
                onClick={() => toggleInterest(item)}
                className={\`px-3.5 py-2 rounded-full text-[13px] font-medium transition-colors border \${
                  interests.includes(item)
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-gray-600 border-gray-200 hover:border-blue-300'
                }\`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        {/* Transport */}
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-2">Phương tiện</label>
          <div className="flex gap-2">
            {[
              { id: 'plane', label: 'Máy bay', Icon: Plane },
              { id: 'car', label: 'Ô tô', Icon: Car },
              { id: 'train', label: 'Tàu hỏa', Icon: Train },
            ].map(({ id, label, Icon }) => (
              <button
                key={id}
                onClick={() => setTransport(id)}
                className={\`flex-1 py-3 rounded-xl flex flex-col items-center gap-1.5 transition-colors border \${
                  transport === id
                    ? 'bg-[#005bb5] text-white border-blue-600'
                    : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                }\`}
              >
                <Icon size={22} />
                <span className="text-[12px] font-medium">{label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Submit */}
      <div className="fixed bottom-0 w-full max-w-md bg-white border-t border-gray-100 p-4 z-10">
        <button
          onClick={handleGenerate}
          disabled={!destination.trim()}
          className="w-full bg-[#005bb5] disabled:bg-blue-300 hover:bg-blue-700 text-white font-semibold py-3.5 rounded-xl text-[16px] flex items-center justify-center gap-2 transition-colors shadow-sm"
        >
          Bắt đầu tạo kế hoạch <ArrowRight size={18} />
        </button>
      </div>
    </div>
  );
}
`,

};

// ─── Write files ─────────────────────────────────────────────────────────────
function ensureDirSync(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

for (const [rel, content] of Object.entries(files)) {
  const full = path.join(targetDir, rel);
  ensureDirSync(path.dirname(full));
  fs.writeFileSync(full, content, 'utf8');
  console.log('✅', rel);
}
console.log('\\n🎉 All files written to wego-web!');
