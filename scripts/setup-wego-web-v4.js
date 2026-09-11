const fs = require('fs');
const path = require('path');

const targetDir = 'D:\\wego\\wego-web';

const files = {

// ============================================================
// 1. api-client.ts
// ============================================================
'src/lib/api-client.ts': `import axios from 'axios';

const API_BASE = 'https://wego-platform-deploy.onrender.com/api/v1';

export const apiClient = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
  timeout: 60000,
});

export async function createConversation(title?: string, tripId?: number) {
  const res = await apiClient.post('/ai/conversations', { title, tripId });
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

export async function getTrip(tripId: number) {
  const res = await apiClient.get(\`/ai/trips/\${tripId}\`);
  return res.data;
}

export async function confirmPlan(tripId: number) {
  const res = await apiClient.patch(\`/ai/trips/\${tripId}/confirm-plan\`);
  return res.data;
}
`,

// ============================================================
// 2. CreateTripPage.tsx (Navigate directly on DRAFT)
// ============================================================
'src/pages/CreateTripPage.tsx': `import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  ArrowLeft, Calendar, Users, Plane, Car, Train, Bike, Bus, Footprints, 
  ArrowRight, Loader2, MapPin, CheckCircle2, XCircle 
} from 'lucide-react';
import { generateTrip, pollTripStatus } from '../lib/api-client';

type TripState = 'form' | 'generating' | 'success' | 'failed';

const COMPANION_OPTIONS = [
  { id: 'SOLO', label: 'Một mình', emoji: '🧑' },
  { id: 'COUPLE', label: 'Cặp đôi', emoji: '💑' },
  { id: 'FRIENDS', label: 'Nhóm bạn', emoji: '👭' },
  { id: 'FAMILY_WITH_KIDS', label: 'Có trẻ nhỏ', emoji: '👨‍👩‍👧' },
  { id: 'FAMILY_WITH_ELDERLY', label: 'Người lớn tuổi', emoji: '🧓' },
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
            // Tự động chuyển thẳng sang trang chi tiết lịch trình sau 1s
            setTimeout(() => {
              navigate('/trip/' + result.tripId);
            }, 800);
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

  // ─── Status screens ──────────────────────────────────────────────────────────
  if (tripState === 'generating') {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-[#f8f9fa] p-6 text-center font-sans">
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
      <div className="flex flex-col items-center justify-center min-h-screen bg-[#f8f9fa] p-6 text-center font-sans">
        <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center mb-6">
          <CheckCircle2 size={40} className="text-emerald-600" />
        </div>
        <h2 className="text-xl font-bold text-slate-800 mb-2">Tạo thành công! 🎉</h2>
        <p className="text-slate-500 text-sm mb-6">Đang chuyển đến lịch trình {destination}...</p>
        <button onClick={() => navigate('/trip/' + tripId)} className="bg-[#005bb5] text-white font-medium px-8 py-3 rounded-xl hover:bg-blue-700 transition-colors shadow-sm">
          Xem lịch trình ngay →
        </button>
      </div>
    );
  }

  if (tripState === 'failed') {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-[#f8f9fa] p-6 text-center font-sans">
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

  // ─── Form ───────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col min-h-screen bg-[#f8f9fa] pb-24 font-sans">
      <div className="flex items-center px-4 py-3 bg-white shadow-sm sticky top-0 z-20">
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
          className="w-full bg-[#005bb5] disabled:bg-blue-300 hover:bg-blue-700 text-white font-semibold py-3.5 rounded-xl text-[16px] flex items-center justify-center gap-2 transition-colors shadow-sm active:scale-[0.99]">
          Bắt đầu tạo kế hoạch <ArrowRight size={18} />
        </button>
      </div>
    </div>
  );
}
`,

// ============================================================
// 3. TripDetailsPage.tsx (Draft, Planning & AI Edit Drawer)
// ============================================================
'src/pages/TripDetailsPage.tsx': `import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { 
  ArrowLeft, MoreVertical, Sparkles, Send, Calendar, Users, 
  MapPin, Edit2, Share2, FileText, ChevronDown, 
  Navigation, Loader2, Wallet, MessageSquare, Check
} from 'lucide-react';
import BottomNav from '../components/BottomNav';
import { getTrip, confirmPlan, createConversation, sendMessage, getConversation } from '../lib/api-client';

interface Place {
  id: number;
  orderIndex: number;
  aiPlaceName?: string;
  aiDescription?: string;
  arrivalTime?: string;
  duration?: number;
  estimatedCost?: number;
  transportation?: string;
  placeCache?: {
    name: string;
    formattedAddress?: string;
    googleRating?: number;
    photos?: Array<{ url: string }>;
  };
}

interface Day {
  id: number;
  dayNumber: number;
  title: string;
  places: Place[];
}

interface TripDetail {
  id: number;
  title: string;
  status: 'DRAFT' | 'PLANNING' | 'COMPLETED' | 'CANCELLED';
  startDate?: string;
  endDate?: string;
  numberOfPeople?: number;
  estimatedBudget?: number;
  description?: string;
  days: Day[];
  members?: Array<{ id: number; user: { fullName: string; avatarUrl?: string } }>;
  user?: { fullName: string };
}

interface ChatMsg {
  id: number;
  sender: 'USER' | 'AI';
  content: string;
  createdAt: string;
}

export default function TripDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const tripId = Number(id);

  const [trip, setTrip] = useState<TripDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('timeline');
  const [confirming, setConfirming] = useState(false);

  // AI Drawer state (Mockup 2)
  const [isAiDrawerOpen, setIsAiDrawerOpen] = useState(false);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [inputContent, setInputContent] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const fetchTripData = async () => {
    try {
      const data = await getTrip(tripId);
      setTrip(data);
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Không thể tải chuyến đi');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (tripId) fetchTripData();
  }, [tripId]);

  // Open AI Chat Drawer
  const handleOpenAiDrawer = async () => {
    setIsAiDrawerOpen(true);
    if (!conversationId) {
      try {
        const conv = await createConversation(\`Chỉnh sửa chuyến đi #\${tripId}\`, tripId);
        setConversationId(conv.id);
        const full = await getConversation(conv.id);
        setMessages(full.messages || []);
      } catch (e) {
        console.error('Lỗi khởi tạo hội thoại', e);
      }
    }
  };

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, sendingMsg]);

  // Send message to AI for editing trip
  const handleSendMessage = async () => {
    if (!inputContent.trim() || !conversationId || sendingMsg) return;
    const userText = inputContent.trim();
    setInputContent('');
    
    // Add user message to UI immediately
    const tempUserMsg: ChatMsg = {
      id: Date.now(),
      sender: 'USER',
      content: userText,
      createdAt: new Date().toISOString(),
    };
    setMessages(prev => [...prev, tempUserMsg]);
    setSendingMsg(true);

    try {
      await sendMessage(conversationId, userText);
      // Refetch conversation messages
      const updatedConv = await getConversation(conversationId);
      setMessages(updatedConv.messages || []);
      // Auto refresh trip so timeline updates
      await fetchTripData();
    } catch (err: any) {
      alert('Không thể gửi tin nhắn: ' + (err.response?.data?.message || err.message));
    } finally {
      setSendingMsg(false);
    }
  };

  // Confirm plan: DRAFT -> PLANNING
  const handleConfirmPlan = async () => {
    if (!trip) return;
    setConfirming(true);
    try {
      await confirmPlan(trip.id);
      await fetchTripData();
    } catch (err: any) {
      alert('Không thể xác nhận kế hoạch: ' + (err.response?.data?.message || err.message));
    } finally {
      setConfirming(false);
    }
  };

  const formatPrice = (val?: number | null) => {
    if (!val) return '0đ';
    return new Intl.NumberFormat('vi-VN').format(val) + 'đ';
  };

  const formatTime = (dateStr?: string) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      return isNaN(d.getTime()) ? dateStr : d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false });
    } catch {
      return dateStr;
    }
  };

  const calculateTotalCost = () => {
    if (!trip) return 0;
    let sum = 0;
    trip.days.forEach(d => {
      d.places.forEach(p => {
        if (p.estimatedCost) sum += Number(p.estimatedCost);
      });
    });
    return sum > 0 ? sum : (trip.estimatedBudget ? Number(trip.estimatedBudget) : 1200000);
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-[#f8f9fa] p-6 text-center font-sans">
        <Loader2 size={36} className="animate-spin text-blue-600 mb-3" />
        <p className="text-slate-600 text-sm font-medium">Đang tải lịch trình...</p>
      </div>
    );
  }

  if (error || !trip) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-[#f8f9fa] p-6 text-center font-sans">
        <p className="text-red-500 mb-4">{error || 'Không tìm thấy chuyến đi'}</p>
        <button onClick={() => navigate('/create-trip')} className="bg-[#005bb5] text-white px-5 py-2.5 rounded-xl font-medium text-sm">
          ← Quay lại tạo chuyến
        </button>
      </div>
    );
  }

  const destinationName = trip.title.replace('Chuyến đi', '').trim() || 'Chuyến đi';
  const isDraft = trip.status === 'DRAFT';

  // ════════════════════════════════════════════════════════════
  // RENDER MOCKUP 1 / 3: DRAFT VIEW
  // ════════════════════════════════════════════════════════════
  return (
    <div className="flex flex-col min-h-screen bg-[#f8f9fa] pb-32 font-sans relative">
      
      {/* ─── DRAFT MODE (HÌNH 1 & 3) ────────────────────────── */}
      {isDraft ? (
        <>
          {/* Top Bar */}
          <div className="flex items-center justify-between px-4 py-3 bg-white sticky top-0 z-20 shadow-sm">
            <button onClick={() => navigate('/create-trip')} className="p-1.5 text-gray-700 hover:text-blue-600 rounded-full">
              <ArrowLeft size={22} />
            </button>
            <h1 className="text-[17px] font-bold text-gray-900">{destinationName}</h1>
            <button className="p-1.5 text-gray-500 rounded-full hover:bg-gray-100">
              <MoreVertical size={20} />
            </button>
          </div>

          <div className="p-4 space-y-4">
            {/* Route Map Card (Hình 1) */}
            <div className="relative h-44 rounded-3xl overflow-hidden bg-gradient-to-br from-[#d4e4f7] via-[#c6dcfa] to-[#b7d2f8] p-4 flex flex-col justify-between shadow-sm border border-blue-100">
              {/* Curved dotted line illustration */}
              <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 350 180" fill="none">
                <path d="M 60 140 Q 175 40 290 120" stroke="#005bb5" strokeWidth="2.5" strokeDasharray="6 6" strokeLinecap="round" opacity="0.65" />
                <circle cx="60" cy="140" r="5.5" fill="#005bb5" />
                <circle cx="175" cy="85" r="5.5" fill="#005bb5" />
                <circle cx="290" cy="120" r="5.5" fill="#005bb5" />
              </svg>

              <div className="flex justify-between items-start z-10">
                <span className="bg-white/80 backdrop-blur-md px-3 py-1 rounded-full text-[11px] font-semibold text-blue-900 flex items-center gap-1.5 shadow-sm">
                  <MapPin size={12} className="text-blue-600" /> Lộ trình: Trung tâm {destinationName}
                </span>
              </div>

              <div className="flex justify-end z-10">
                <div className="w-9 h-9 rounded-full bg-white/90 backdrop-blur-sm flex items-center justify-center text-blue-700 shadow-sm cursor-pointer">
                  <Navigation size={18} />
                </div>
              </div>
            </div>

            {/* Title & Edit AI button */}
            <div className="flex items-center justify-between pt-1">
              <div>
                <h2 className="text-2xl font-black text-gray-900 tracking-tight">Khám phá {destinationName}</h2>
                <p className="text-[13px] text-gray-500 mt-0.5">
                  {trip.days.length} ngày • {trip.numberOfPeople ?? 2} người
                </p>
              </div>

              {/* Nút Chỉnh sửa bằng AI (Hình 1) */}
              <button 
                onClick={handleOpenAiDrawer}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-blue-500 bg-white text-blue-600 font-semibold text-[13px] shadow-sm hover:bg-blue-50 active:scale-95 transition-all"
              >
                <Sparkles size={15} className="text-blue-500" />
                Chỉnh sửa bằng AI
              </button>
            </div>

            {/* Timeline Per Day (Hình 1) */}
            <div className="space-y-6 pt-2">
              {trip.days.map((day, dIdx) => (
                <div key={day.id} className="relative">
                  {/* Day Header */}
                  <div className="flex items-center gap-3 mb-4">
                    <div className={\`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm shadow-sm \${
                      dIdx === 0 ? 'bg-[#005bb5] text-white' : 'bg-blue-100 text-[#005bb5]'
                    }\`}>
                      {day.dayNumber}
                    </div>
                    <h3 className="text-[16px] font-bold text-gray-900">
                      Ngày {day.dayNumber}: {day.title || 'Khám phá'}
                    </h3>
                  </div>

                  {/* Day Places List */}
                  <div className="relative pl-7 ml-4 border-l-2 border-dashed border-blue-200 space-y-4 pb-2">
                    {day.places.map((place, pIdx) => {
                      const placeName = place.placeCache?.name || place.aiPlaceName || \`Điểm \${pIdx + 1}\`;
                      const desc = place.aiDescription || 'Tham quan và trải nghiệm không gian độc đáo tại điểm đến.';
                      const timeStr = place.arrivalTime ? formatTime(place.arrivalTime) : (pIdx === 0 ? '08:00' : pIdx === 1 ? '11:30' : '15:00');

                      return (
                        <div key={place.id} className="relative">
                          {/* Dot on line */}
                          <div className="absolute -left-[35px] top-4 w-3.5 h-3.5 rounded-full bg-white border-[3px] border-[#005bb5]"></div>

                          {/* Place Card */}
                          <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 space-y-2.5 hover:border-blue-200 transition-colors">
                            <div className="flex items-center justify-between">
                              <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[11px] font-bold">
                                {timeStr}
                              </span>
                              {pIdx === 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
                                  ⚡ AI INSIGHT
                                </span>
                              )}
                              {pIdx === 1 && (
                                <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 text-[10px] font-bold uppercase tracking-wider">
                                  TIẾT KIỆM
                                </span>
                              )}
                            </div>

                            <h4 className="font-bold text-gray-900 text-[15px] leading-tight">
                              {placeName}
                            </h4>

                            <p className="text-[13px] text-gray-600 leading-relaxed">
                              {desc}
                            </p>

                            {place.estimatedCost && Number(place.estimatedCost) > 0 && (
                              <div className="text-[12px] font-semibold text-[#005bb5] pt-1">
                                Chi phí dự kiến: {formatPrice(place.estimatedCost)}
                              </div>
                            )}

                            {/* Note / Tip */}
                            {pIdx === 0 && (
                              <div className="bg-gray-50 rounded-xl p-2.5 text-[11px] text-gray-600 flex items-start gap-1.5">
                                <span className="text-blue-500 font-bold">ⓘ</span>
                                <span>Gợi ý: Hãy đến sớm để tận hưởng trọn vẹn không gian và chọn vị trí đẹp nhất.</span>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Floating Action Box (Hình 1 & 3 bottom) */}
          <div className="fixed bottom-0 w-full max-w-md bg-white/95 backdrop-blur-md border-t border-gray-100 p-4 z-20 space-y-2.5">
            {/* Total Estimated Cost Card */}
            <div className="bg-[#005bb5] text-white rounded-2xl p-4 shadow-md flex items-center justify-between">
              <div>
                <div className="flex items-center gap-1.5 text-blue-100 text-[12px] font-medium mb-0.5">
                  <Wallet size={14} /> Tổng chi phí dự kiến
                </div>
                <div className="text-2xl font-black tracking-tight">
                  ~{formatPrice(calculateTotalCost())}
                </div>
                <div className="text-[11px] text-blue-200 mt-0.5">
                  Chi phí cho {trip.days.length} ngày tại {destinationName}
                </div>
              </div>
              <button className="bg-white text-[#005bb5] font-bold text-xs px-3.5 py-2 rounded-full shadow-sm hover:bg-blue-50 transition-colors">
                Chi tiết
              </button>
            </div>

            {/* Nút Đồng ý với kế hoạch */}
            <button 
              onClick={handleConfirmPlan} 
              disabled={confirming}
              className="w-full bg-[#1a73e8] hover:bg-blue-700 active:scale-[0.99] disabled:bg-blue-300 text-white font-bold py-3.5 rounded-2xl text-[16px] shadow-md transition-all flex items-center justify-center gap-2"
            >
              {confirming ? (
                <>
                  <Loader2 size={18} className="animate-spin" /> Đang chốt kế hoạch...
                </>
              ) : (
                'Đồng ý với kế hoạch'
              )}
            </button>
          </div>
        </>
      ) : (
        // ─── PLANNING MODE (HÌNH 4: KẾ HOẠCH CHÍNH THỨC) ─────────────────────
        <>
          {/* Header Image & Info (Hình 4) */}
          <div className="relative h-64 bg-slate-800 rounded-b-[2.5rem] overflow-hidden shadow-sm">
            <img 
              src="https://images.unsplash.com/photo-1544148103-0773bf10d330?w=800&q=80" 
              alt={destinationName} 
              className="absolute inset-0 w-full h-full object-cover opacity-70"
            />
            
            {/* Top Navbar */}
            <div className="absolute top-0 left-0 w-full flex items-center justify-between px-4 py-4 z-10 text-white">
              <button onClick={() => navigate('/create-trip')} className="p-2 bg-black/20 rounded-full backdrop-blur-sm">
                <ArrowLeft size={20} />
              </button>
              <h1 className="text-[17px] font-semibold">Chi tiết kế hoạch</h1>
              <button className="p-2 bg-black/20 rounded-full backdrop-blur-sm">
                <MoreVertical size={20} />
              </button>
            </div>

            {/* Trip Info Overlay */}
            <div className="absolute bottom-6 left-6 right-6 text-white">
              <p className="text-xs font-medium text-white/90 flex items-center gap-1.5 mb-1.5">
                <Calendar size={13} /> {trip.startDate ? new Date(trip.startDate).toLocaleDateString('vi-VN') : '15/05'} - {trip.endDate ? new Date(trip.endDate).toLocaleDateString('vi-VN') : '20/05/2027'}
              </p>
              <div className="flex items-end justify-between">
                <h2 className="text-2xl font-bold tracking-tight">{destinationName} Tour</h2>
                <div className="bg-white/20 backdrop-blur-md px-3 py-1 rounded-full text-[11px] font-semibold border border-white/30">
                  Đã chốt kế hoạch ✓
                </div>
              </div>
            </div>
          </div>

          <div className="px-5 -mt-6 relative z-10">
            {/* Quick Actions (Hình 4) */}
            <div className="bg-white rounded-2xl shadow-sm p-3 flex justify-around mb-5 border border-gray-100">
              <button onClick={handleOpenAiDrawer} className="flex flex-col items-center gap-1.5 group">
                <div className="w-12 h-12 rounded-full bg-blue-50 text-[#005bb5] flex items-center justify-center group-hover:bg-blue-100 transition-colors">
                  <Edit2 size={19} />
                </div>
                <span className="text-[12px] font-semibold text-gray-700">Chỉnh sửa</span>
              </button>
              <button onClick={() => alert('Đã sao chép link chia sẻ!')} className="flex flex-col items-center gap-1.5 group">
                <div className="w-12 h-12 rounded-full bg-blue-50 text-[#005bb5] flex items-center justify-center group-hover:bg-blue-100 transition-colors">
                  <Share2 size={19} />
                </div>
                <span className="text-[12px] font-semibold text-gray-700">Chia sẻ</span>
              </button>
              <button onClick={() => alert('Tính năng xuất PDF đang được chuẩn bị!')} className="flex flex-col items-center gap-1.5 group">
                <div className="w-12 h-12 rounded-full bg-blue-50 text-[#005bb5] flex items-center justify-center group-hover:bg-blue-100 transition-colors">
                  <FileText size={19} />
                </div>
                <span className="text-[12px] font-semibold text-gray-700">Xuất PDF</span>
              </button>
            </div>

            {/* Tabs (Hình 4) */}
            <div className="flex justify-between border-b border-gray-200 mb-5 px-1">
              {[
                { id: 'timeline', label: 'Timeline' },
                { id: 'members', label: 'Thành viên' },
                { id: 'costs', label: 'Chi phí' },
                { id: 'notes', label: 'Ghi chú' },
              ].map(tab => (
                <button 
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={\`pb-3 text-[14px] font-medium transition-colors relative \${
                    activeTab === tab.id ? 'text-[#005bb5] font-bold' : 'text-gray-500'
                  }\`}
                >
                  {tab.label}
                  {activeTab === tab.label.toLowerCase() && (
                    <div className="absolute bottom-0 left-0 w-full h-0.5 bg-[#005bb5] rounded-t-full"></div>
                  )}
                </button>
              ))}
            </div>

            {/* Tab: Timeline (Hình 4) */}
            {activeTab === 'timeline' && (
              <div className="space-y-6">
                {trip.days.map((day) => (
                  <div key={day.id} className="space-y-4">
                    <div className="flex justify-between items-center">
                      <h3 className="text-[16px] font-bold text-gray-900">
                        Ngày {day.dayNumber}: {day.title || 'Khám phá'}
                      </h3>
                      <button className="text-[13px] text-[#005bb5] font-medium flex items-center gap-1">
                        Thay đổi <ChevronDown size={14}/>
                      </button>
                    </div>

                    <div className="space-y-3">
                      {day.places.map((place, idx) => {
                        const name = place.placeCache?.name || place.aiPlaceName || \`Địa điểm \${idx + 1}\`;
                        const addr = place.placeCache?.formattedAddress || 'Khu vực trung tâm';
                        const time = place.arrivalTime ? formatTime(place.arrivalTime) : (idx === 0 ? '08:00 AM' : '10:30 AM');
                        const photoUrl = place.placeCache?.photos?.[0]?.url || 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=200&q=80';

                        return (
                          <div key={place.id} className="relative pl-6 border-l-2 border-gray-200 ml-2 pb-2">
                            <div className="absolute -left-[7px] top-1.5 w-3 h-3 rounded-full bg-[#005bb5] ring-4 ring-blue-50"></div>
                            <span className="text-[12px] font-bold text-[#005bb5] mb-2 block">{time}</span>

                            <div className="bg-white rounded-2xl p-3 shadow-sm border border-gray-100 flex gap-3">
                              <img src={photoUrl} className="w-16 h-16 rounded-xl object-cover flex-shrink-0" alt={name} />
                              <div className="flex-1 min-w-0">
                                <div className="flex justify-between items-start">
                                  <h4 className="font-semibold text-gray-900 text-[14px] leading-tight truncate">{name}</h4>
                                  <MoreVertical size={16} className="text-gray-400 flex-shrink-0" />
                                </div>
                                <p className="text-[11px] text-gray-500 flex items-center gap-1 mt-1 truncate">
                                  <Navigation size={10} /> {addr}
                                </p>
                              </div>
                            </div>
                          </div>
                        );
                      })}

                      {/* AI Suggestion Block (Hình 4) */}
                      <div className="relative pl-6 ml-2">
                        <div className="absolute -left-[7px] top-1.5 w-3 h-3 rounded-full bg-emerald-600 ring-4 ring-emerald-50"></div>
                        <div className="bg-[#f0f4f8] rounded-2xl p-4 shadow-sm border border-blue-100">
                          <div className="flex items-center gap-1.5 text-emerald-600 font-bold text-[11px] uppercase tracking-wider mb-2">
                            <Sparkles size={14} /> GỢI Ý TỪ AI
                          </div>
                          <p className="text-[13px] text-slate-700 leading-relaxed mb-4">
                            "Dựa vào vị trí hiện tại, bạn có thể ghé thêm điểm lân cận chỉ mất 5 phút di chuyển. Đây là địa điểm được đánh giá 4.8 sao bởi cộng đồng WEGO."
                          </p>
                          <button onClick={handleOpenAiDrawer} className="w-full bg-[#2979b9] hover:bg-blue-700 text-white font-medium py-2.5 rounded-xl text-[13px] transition-colors">
                            Thêm vào lịch trình
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}

                {/* Section: Thành viên (4) (Hình 4) */}
                <div className="pt-2">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-bold text-gray-900 text-[15px]">Thành viên ({trip.members?.length || 4})</h3>
                    <button className="text-[#005bb5] p-1"><Users size={18} /></button>
                  </div>

                  <div className="bg-white rounded-2xl p-3.5 shadow-sm border border-gray-100 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center font-bold text-amber-700">
                          TA
                        </div>
                        <div>
                          <div className="font-bold text-gray-900 text-[14px]">Tú Anh</div>
                          <div className="text-[11px] text-[#005bb5] font-medium">Trưởng nhóm</div>
                        </div>
                      </div>
                      <button className="p-2 text-gray-400 hover:text-blue-600">
                        <MessageSquare size={18} />
                      </button>
                    </div>

                    <div className="flex items-center gap-2 pt-1 border-t border-gray-50 text-[12px] text-gray-500">
                      <div className="flex -space-x-2">
                        <div className="w-7 h-7 rounded-full bg-blue-100 border-2 border-white flex items-center justify-center text-[10px] font-bold">L</div>
                        <div className="w-7 h-7 rounded-full bg-emerald-100 border-2 border-white flex items-center justify-center text-[10px] font-bold">Đ</div>
                        <div className="w-7 h-7 rounded-full bg-purple-100 border-2 border-white flex items-center justify-center text-[10px] font-bold">O</div>
                      </div>
                      <span>Linh, Đức, Oanh và 1 người khác</span>
                    </div>
                  </div>
                </div>

                {/* Section: Chi phí chung (Hình 4) */}
                <div className="pt-2 pb-6">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-bold text-gray-900 text-[15px]">Chi phí chung</h3>
                    <span className="text-[12px] font-semibold text-blue-600 bg-blue-50 px-2.5 py-0.5 rounded-full">
                      Tổng: {formatPrice(calculateTotalCost())}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-white rounded-2xl p-3.5 shadow-sm border border-gray-100">
                      <div className="text-[11px] text-gray-500 font-medium mb-1">Cần thanh toán</div>
                      <div className="text-[15px] font-bold text-red-500">{formatPrice(calculateTotalCost())}</div>
                    </div>
                    <div className="bg-white rounded-2xl p-3.5 shadow-sm border border-gray-100">
                      <div className="text-[11px] text-gray-500 font-medium mb-1">Bạn đã đóng</div>
                      <div className="text-[15px] font-bold text-emerald-600">800.000đ</div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Other tabs */}
            {activeTab !== 'timeline' && (
              <div className="bg-white rounded-2xl p-6 text-center shadow-sm border border-gray-100">
                <p className="text-gray-500 text-sm">Nội dung tab {activeTab} đang được cập nhật.</p>
              </div>
            )}
          </div>
          <BottomNav />
        </>
      )}

      {/* ════════════════════════════════════════════════════════════ */}
      {/* ─── AI CHAT DRAWER / SLIDE-UP (HÌNH 2: CHỈNH SỬA CÙNG AI) ── */}
      {/* ════════════════════════════════════════════════════════════ */}
      {isAiDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex justify-center backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-md bg-white h-full flex flex-col justify-between shadow-2xl relative">
            
            {/* Drawer Header (Hình 2) */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 bg-white sticky top-0 z-10">
              <button 
                onClick={() => { setIsAiDrawerOpen(false); fetchTripData(); }}
                className="p-1.5 text-gray-700 hover:text-blue-600 rounded-full"
              >
                <ArrowLeft size={22} />
              </button>
              <h2 className="text-[17px] font-bold text-[#005bb5]">Chỉnh sửa cùng AI</h2>
              <button className="p-1.5 text-gray-500 rounded-full hover:bg-gray-100">
                <MoreVertical size={20} />
              </button>
            </div>

            {/* Chat Message List (Hình 2) */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#f8f9fa]">
              {/* Initial Bot Welcome message */}
              <div className="flex gap-2.5 items-start">
                <div className="w-8 h-8 rounded-full bg-[#005bb5] text-white flex items-center justify-center flex-shrink-0 shadow-sm">
                  <Sparkles size={15} />
                </div>
                <div className="bg-[#e6f0fa] text-gray-800 rounded-2xl rounded-tl-none p-3.5 text-[14px] leading-relaxed max-w-[82%] shadow-sm">
                  Từ kế hoạch trên bạn cần sửa gì không? Tôi có thể giúp bạn thêm quán cafe, đổi điểm đến, hoặc dồn lịch trình lại.
                </div>
              </div>

              {/* Chat History */}
              {messages.map((msg) => {
                const isUser = msg.sender === 'USER';
                // Remove raw JSON fence from text display for clean UX
                const cleanContent = msg.content.replace(new RegExp('\\x60\\x60\\x60(?:json)?[\\\\s\\\\S]*?\\x60\\x60\\x60', 'g'), '').trim();

                return (
                  <div key={msg.id} className={\`flex gap-2.5 items-start \${isUser ? 'justify-end' : 'justify-start'}\`}>
                    {!isUser && (
                      <div className="w-8 h-8 rounded-full bg-[#005bb5] text-white flex items-center justify-center flex-shrink-0 shadow-sm">
                        <Sparkles size={15} />
                      </div>
                    )}

                    <div className={\`p-3.5 rounded-2xl text-[14px] leading-relaxed max-w-[82%] shadow-sm \${
                      isUser 
                        ? 'bg-[#005bb5] text-white rounded-tr-none' 
                        : 'bg-[#e6f0fa] text-gray-800 rounded-tl-none'
                    }\`}>
                      <div className="whitespace-pre-wrap">{cleanContent || msg.content}</div>

                      {/* If AI provided JSON with updated itinerary */}
                      {!isUser && msg.content.includes('"days"') && (
                        <div className="mt-3 pt-2.5 border-t border-blue-200/60 flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                            <Check size={13} /> Đã cập nhật vào lịch trình
                          </span>
                        </div>
                      )}
                    </div>

                    {isUser && (
                      <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center flex-shrink-0 font-bold text-xs">
                        Tôi
                      </div>
                    )}
                  </div>
                );
              })}

              {sendingMsg && (
                <div className="flex gap-2.5 items-start">
                  <div className="w-8 h-8 rounded-full bg-[#005bb5] text-white flex items-center justify-center flex-shrink-0">
                    <Sparkles size={15} />
                  </div>
                  <div className="bg-[#e6f0fa] text-gray-800 rounded-2xl rounded-tl-none p-3.5 text-[14px] flex items-center gap-2 shadow-sm">
                    <Loader2 size={16} className="animate-spin text-blue-600" />
                    <span>AI đang phân tích và cập nhật...</span>
                  </div>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            {/* Floating button: Tự động lưu vào kế hoạch (Hình 2) */}
            <div className="px-4 py-2 bg-transparent flex justify-center">
              <button 
                onClick={() => {
                  setIsAiDrawerOpen(false);
                  fetchTripData();
                }}
                className="bg-[#1a73e8] hover:bg-blue-700 text-white font-bold text-[13px] px-5 py-2.5 rounded-full shadow-lg flex items-center gap-1.5 active:scale-95 transition-all"
              >
                <Sparkles size={15} /> Tự động lưu vào kế hoạch
              </button>
            </div>

            {/* Input Bar (Hình 2) */}
            <div className="p-3 bg-white border-t border-gray-100 flex items-center gap-2">
              <input 
                type="text" 
                placeholder="Hỏi AI thêm về chuyến..."
                value={inputContent}
                onChange={e => setInputContent(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') handleSendMessage(); }}
                disabled={sendingMsg}
                className="flex-1 bg-gray-100 px-4 py-3 rounded-full text-[14px] outline-none focus:bg-white focus:ring-1 focus:ring-blue-500 transition-all placeholder:text-gray-400"
              />
              <button 
                onClick={handleSendMessage}
                disabled={!inputContent.trim() || sendingMsg}
                className="w-11 h-11 rounded-full bg-[#005bb5] hover:bg-blue-700 disabled:bg-blue-300 text-white flex items-center justify-center flex-shrink-0 transition-colors shadow-sm active:scale-95"
              >
                <Send size={18} />
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
`
,

// ============================================================
// 4. BottomNav.tsx (Fix unused React)
// ============================================================
'src/components/BottomNav.tsx': `import { Compass, Search, Map, Users, User } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';

export default function BottomNav() {
  const location = useLocation();
  const navigate = useNavigate();

  const navItems = [
    { id: 'explore', label: 'Khám phá', icon: Compass, path: '/' },
    { id: 'search', label: 'Tìm kiếm', icon: Search, path: '/search' },
    { id: 'trip', label: 'Chuyến đi', icon: Map, path: '/ai-chat' },
    { id: 'community', label: 'Cộng đồng', icon: Users, path: '/community' },
    { id: 'profile', label: 'Cá nhân', icon: User, path: '/profile' },
  ];

  return (
    <div className="fixed bottom-0 w-full max-w-md bg-white border-t border-gray-100 flex justify-around items-center pt-2 pb-5 z-20 shadow-[0_-2px_10px_rgba(0,0,0,0.05)]">
      {navItems.map((item) => {
        const Icon = item.icon;
        const isActive = location.pathname.includes(item.path) || (item.id === 'trip' && (location.pathname.includes('/ai-chat') || location.pathname.includes('/trip')));
        
        return (
          <button 
            key={item.id} 
            onClick={() => navigate(item.path)}
            className={\`flex flex-col items-center gap-1 w-16 \${isActive ? 'text-[#005bb5]' : 'text-gray-500'}\`}
          >
            <div className={\`p-1.5 rounded-xl \${isActive ? 'bg-blue-50' : 'bg-transparent'}\`}>
               <Icon size={22} strokeWidth={isActive ? 2.5 : 2} />
            </div>
            <span className="text-[10px] font-medium">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
`,

// ============================================================
// 5. PlaceCard.tsx (Fix unused React)
// ============================================================
'src/components/PlaceCard.tsx': `import { Star, Banknote } from 'lucide-react';

interface PlaceProps {
  place: {
    id: number;
    name: string;
    badge?: string;
    rating: number;
    description: string;
    price: string;
    image: string;
  };
}

export default function PlaceCard({ place }: PlaceProps) {
  return (
    <div className="bg-white rounded-2xl overflow-hidden shadow-sm border border-gray-100 h-full flex flex-col">
      <div className="relative h-32">
        <img src={place.image} alt={place.name} className="w-full h-full object-cover" />
        <div className="absolute top-2 right-2 bg-white/90 backdrop-blur-sm px-2 py-1 rounded-full flex items-center gap-1 text-[11px] font-medium">
          <Star size={12} className="text-yellow-500 fill-yellow-500" />
          {place.rating}
        </div>
      </div>
      <div className="p-3 flex flex-col flex-1">
        <div className="flex items-center gap-2 mb-1">
          <h3 className="font-semibold text-blue-700 text-[15px] line-clamp-1">{place.name}</h3>
          {place.badge && (
            <span className="bg-[#e6f0fa] text-[#0066cc] text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap">
              {place.badge}
            </span>
          )}
        </div>
        <p className="text-[12px] text-gray-500 line-clamp-2 mb-2 flex-1">{place.description}</p>
        <div className="flex items-center gap-1.5 text-[#0066cc] text-[12px] font-medium mb-3">
          <Banknote size={14} />
          {place.price}
        </div>
        <button className="w-full py-2 bg-[#e6f0fa] text-[#0066cc] font-medium rounded-xl text-[13px] hover:bg-blue-100 transition-colors">
          Xem chi tiết
        </button>
      </div>
    </div>
  );
}
`,

// ============================================================
// 6. ChatPage.tsx (Fix unused vars)
// ============================================================
'src/pages/ChatPage.tsx': `import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Send, Sparkles, Loader2, MapPin, Star } from 'lucide-react';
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
`
};

for (const [relPath, content] of Object.entries(files)) {
  const fullPath = path.join(targetDir, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, 'utf8');
  console.log('Successfully wrote: ' + fullPath);
}

console.log('Setup v4 completed successfully!');
