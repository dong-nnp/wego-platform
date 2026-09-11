const fs = require('fs');
const path = require('path');

const targetDir = 'D:\\wego\\wego-web';

const files = {

'src/lib/api-client.ts': `import axios from 'axios';

const API_BASE = 'https://wego-platform-deploy.onrender.com/api/v1';

export const apiClient = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
  timeout: 60000,
});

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

export async function generateTrip(data: {
  destination: string;
  numberOfDays?: number;
  numberOfPeople?: number;
  budget?: number;
  interests?: string[];
  travelCompanion?: string;
  startDate?: string;
  transportations?: string[];
}) {
  const res = await apiClient.post('/ai/trips/generate-trip', data);
  return res.data;
}

export async function pollTripStatus(tripId: number) {
  const res = await apiClient.get(\`/ai/trips/generate-trip/\${tripId}/status\`);
  return res.data;
}
`,

'src/pages/CreateTripPage.tsx': `import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Calendar, Users, Plane, Car, Train, Bike, Bus, Footprints, ArrowRight, Loader2, MapPin, CheckCircle2, XCircle, User, Heart, UsersRound, Baby, PersonStanding } from 'lucide-react';
import { generateTrip, pollTripStatus } from '../lib/api-client';

type TripState = 'form' | 'generating' | 'success' | 'failed';

const COMPANION_OPTIONS = [
  { id: 'SOLO', label: 'Một mình', emoji: '🧑' },
  { id: 'COUPLE', label: 'Cặp đôi', emoji: '💑' },
  { id: 'FRIENDS', label: 'Nhóm bạn', emoji: '👫' },
  { id: 'FAMILY_WITH_KIDS', label: 'Có trẻ nhỏ', emoji: '👨‍👩‍👧' },
  { id: 'FAMILY_WITH_ELDERLY', label: 'Người lớn tuổi', emoji: '👴' },
];

const TRANSPORT_OPTIONS = [
  { id: 'PLANE', label: 'Máy bay', Icon: Plane },
  { id: 'CAR', label: 'Ô tô', Icon: Car },
  { id: 'TRAIN', label: 'Tàu hỏa', Icon: Train },
  { id: 'MOTORBIKE', label: 'Xe máy', Icon: Bike },
  { id: 'BUS', label: 'Xe buýt', Icon: Bus },
  { id: 'WALK', label: 'Đi bộ', Icon: Footprints },
];

const INTEREST_OPTIONS = ['Ẩm thực', 'Thiên nhiên', 'Cafe', 'Lịch sử', 'Biển', 'Núi', 'Mua sắm', 'Nightlife', 'Check-in', 'Văn hóa'];

export default function CreateTripPage() {
  const navigate = useNavigate();
  const [destination, setDestination] = useState('');
  const [numberOfDays, setNumberOfDays] = useState(3);
  const [numberOfPeople, setNumberOfPeople] = useState(2);
  const [budget, setBudget] = useState(5000000);
  const [interests, setInterests] = useState<string[]>([]);
  const [travelCompanion, setTravelCompanion] = useState('');
  const [startDate, setStartDate] = useState('');
  const [transportations, setTransportations] = useState<string[]>([]);

  const [tripState, setTripState] = useState<TripState>('form');
  const [statusText, setStatusText] = useState('');
  const [tripId, setTripId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const toggleInterest = (item: string) => {
    setInterests(prev => prev.includes(item) ? prev.filter(i => i !== item) : [...prev, item]);
  };

  const toggleTransport = (item: string) => {
    setTransportations(prev => prev.includes(item) ? prev.filter(i => i !== item) : [...prev, item]);
  };

  const formatBudget = (v: number) => {
    if (v >= 1000000) return (v / 1000000).toFixed(v % 1000000 === 0 ? 0 : 1) + 'tr VNĐ';
    return (v / 1000).toFixed(0) + 'K VNĐ';
  };

  useEffect(() => {
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, []);

  const handleGenerate = async () => {
    if (!destination.trim()) { alert('Vui lòng nhập điểm đến!'); return; }

    setTripState('generating');
    setStatusText('Đang gửi yêu cầu...');

    try {
      const result = await generateTrip({
        destination: destination.trim(),
        numberOfDays,
        numberOfPeople,
        budget,
        interests: interests.length > 0 ? interests : undefined,
        travelCompanion: travelCompanion || undefined,
        startDate: startDate || undefined,
        transportations: transportations.length > 0 ? transportations : undefined,
      });

      setTripId(result.tripId);
      setStatusText('AI đang lên lịch trình cho bạn...');

      let pollCount = 0;
      pollRef.current = setInterval(async () => {
        pollCount++;
        try {
          const status = await pollTripStatus(result.tripId);
          if (status.status === 'DRAFT' || status.status === 'PLANNING' || status.status === 'COMPLETED') {
            if (pollRef.current) clearInterval(pollRef.current);
            setTripState('success');
          } else if (status.status === 'GENERATION_FAILED') {
            if (pollRef.current) clearInterval(pollRef.current);
            setTripState('failed');
            setErrorMsg('AI không thể tạo lịch trình. Vui lòng thử lại.');
          } else {
            const dots = '.'.repeat((pollCount % 3) + 1);
            setStatusText('AI đang lên lịch trình' + dots + ' (~' + (pollCount * 3) + 's)');
          }
        } catch { /* polling error, keep trying */ }
      }, 3000);
    } catch (err: any) {
      setTripState('failed');
      setErrorMsg(err.response?.data?.message || err.message || 'Có lỗi xảy ra');
    }
  };

  // ─── Status screens ────────────────────────────────────────────────────────
  if (tripState === 'generating') {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-[#f8f9fa] p-6 text-center">
        <div className="w-20 h-20 bg-blue-100 rounded-full flex items-center justify-center mb-6">
          <Loader2 size={36} className="animate-spin text-blue-600" />
        </div>
        <h2 className="text-xl font-bold text-slate-800 mb-2">Đang tạo chuyến đi</h2>
        <p className="text-slate-500 text-sm mb-1">{statusText}</p>
        <p className="text-[12px] text-slate-400">Điểm đến: {destination} · {numberOfDays} ngày</p>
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
      <div className="flex items-center px-4 py-3 bg-white shadow-sm">
        <button onClick={() => navigate('/ai-chat')} className="p-2 text-blue-600"><ArrowLeft size={24} /></button>
        <h1 className="flex-1 text-center text-xl font-bold text-[#005bb5] pr-10">Tạo kế hoạch</h1>
      </div>

      <div className="p-5 space-y-5">
        {/* Destination */}
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1.5">Điểm đến *</label>
          <div className="relative">
            <MapPin size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-blue-500" />
            <input type="text" placeholder="Ví dụ: Đà Lạt, Phú Quốc..." value={destination} onChange={e => setDestination(e.target.value)}
              className="w-full pl-10 pr-4 py-3.5 bg-white border border-gray-200 rounded-xl outline-none text-[15px] focus:border-blue-500 shadow-sm" />
          </div>
        </div>

        {/* Start Date */}
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1.5">Ngày đi</label>
          <div className="relative">
            <Calendar size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-blue-500" />
            <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)}
              className="w-full pl-10 pr-4 py-3.5 bg-white border border-gray-200 rounded-xl outline-none text-[15px] focus:border-blue-500 shadow-sm" />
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

        {/* Travel Companion */}
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-2">Đi cùng ai?</label>
          <div className="flex flex-wrap gap-2">
            {COMPANION_OPTIONS.map(opt => (
              <button key={opt.id} onClick={() => setTravelCompanion(travelCompanion === opt.id ? '' : opt.id)}
                className={\`px-3.5 py-2.5 rounded-xl text-[13px] font-medium transition-all border flex items-center gap-1.5 \${
                  travelCompanion === opt.id
                    ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                    : 'bg-white text-gray-600 border-gray-200 hover:border-blue-300'
                }\`}>
                <span className="text-[16px]">{opt.emoji}</span> {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Budget */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
          <div className="flex justify-between items-center mb-3">
            <span className="text-sm font-semibold text-gray-700">Ngân sách dự kiến</span>
            <span className="text-[16px] font-bold text-[#005bb5]">{formatBudget(budget)}</span>
          </div>
          <input type="range" min="500000" max="50000000" step="500000" value={budget} onChange={e => setBudget(Number(e.target.value))}
            className="w-full h-1.5 bg-blue-100 rounded-lg appearance-none cursor-pointer accent-blue-600" />
          <div className="flex justify-between text-[11px] font-medium text-gray-400 mt-2 uppercase">
            <span>Tiết kiệm</span><span>Sang chảnh</span>
          </div>
        </div>

        {/* Interests */}
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-2">Sở thích</label>
          <div className="flex flex-wrap gap-2">
            {INTEREST_OPTIONS.map(item => (
              <button key={item} onClick={() => toggleInterest(item)}
                className={\`px-3.5 py-2 rounded-full text-[13px] font-medium transition-colors border \${
                  interests.includes(item) ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-200 hover:border-blue-300'
                }\`}>
                {item}
              </button>
            ))}
          </div>
        </div>

        {/* Transportations (Multi-select) */}
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-2">Phương tiện di chuyển <span className="text-[11px] text-gray-400 font-normal">(chọn nhiều)</span></label>
          <div className="grid grid-cols-3 gap-2">
            {TRANSPORT_OPTIONS.map(({ id, label, Icon }) => (
              <button key={id} onClick={() => toggleTransport(id)}
                className={\`py-3 rounded-xl flex flex-col items-center gap-1.5 transition-all border \${
                  transportations.includes(id)
                    ? 'bg-[#005bb5] text-white border-blue-600 shadow-sm'
                    : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                }\`}>
                <Icon size={22} />
                <span className="text-[12px] font-medium">{label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Submit */}
      <div className="fixed bottom-0 w-full max-w-md bg-white border-t border-gray-100 p-4 z-10">
        <button onClick={handleGenerate} disabled={!destination.trim()}
          className="w-full bg-[#005bb5] disabled:bg-blue-300 hover:bg-blue-700 text-white font-semibold py-3.5 rounded-xl text-[16px] flex items-center justify-center gap-2 transition-colors shadow-sm">
          Bắt đầu tạo kế hoạch <ArrowRight size={18} />
        </button>
      </div>
    </div>
  );
}
`,

};

function ensureDirSync(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

for (const [rel, content] of Object.entries(files)) {
  const full = path.join(targetDir, rel);
  ensureDirSync(path.dirname(full));
  fs.writeFileSync(full, content, 'utf8');
  console.log('✅', rel);
}
console.log('\\n🎉 Frontend updated!');
