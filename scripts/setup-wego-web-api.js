const fs = require('fs');
const path = require('path');

const targetDir = 'D:\\wego\\wego-web';

const files = {
  'src/lib/api-client.ts': `import axios from 'axios';

// Cấu hình Axios gọi xuống API thật
export const apiClient = axios.create({
  baseURL: 'https://wego-platform-deploy.onrender.com/api/v1',
  headers: {
    'Content-Type': 'application/json',
    // 'Authorization': 'Bearer YOUR_TOKEN_HERE' // Nếu backend yêu cầu
  }
});
`,

  'src/pages/ChatPage.tsx': `import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, MoreVertical, Send, Image as ImageIcon, Share2, Map, Sparkles, Loader2 } from 'lucide-react';
import PlaceCard from '../components/PlaceCard';
import { apiClient } from '../lib/api-client';

interface Message {
  id: string;
  sender: 'USER' | 'AI';
  content: string;
  timestamp: string;
  suggestedPlaces?: Array<any>;
}

export default function ChatPage() {
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  const handleSendMessage = async () => {
    if (!input.trim() || isLoading) return;

    const userMsg: Message = {
      id: Date.now().toString(),
      sender: 'USER',
      content: input,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    try {
      // Gọi API gửi tin nhắn (Tạm dùng conversationId = 1)
      const response = await apiClient.post('/ai/conversations/1/messages', {
        content: userMsg.content
      });

      const data = response.data;
      const aiMsg: Message = {
        id: (Date.now() + 1).toString(),
        sender: 'AI',
        content: data.content,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        suggestedPlaces: data.suggestedPlaces
      };

      setMessages(prev => [...prev, aiMsg]);
    } catch (error) {
      console.error('Lỗi khi gọi API:', error);
      const errorMsg: Message = {
        id: (Date.now() + 1).toString(),
        sender: 'AI',
        content: 'Xin lỗi, có lỗi xảy ra khi kết nối tới máy chủ AI. Vui lòng thử lại sau.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-screen bg-[#f8f9fa] font-sans">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-white shadow-sm z-10 shrink-0">
        <button onClick={() => navigate(-1)} className="p-2 text-blue-600">
          <ArrowLeft size={24} />
        </button>
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center text-white">
            <Sparkles size={16} />
          </div>
          <div>
            <h1 className="text-[17px] font-semibold text-slate-900 leading-tight">WEGO AI</h1>
            <div className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              <span className="text-xs text-slate-500">Trực tuyến</span>
            </div>
          </div>
        </div>
        <button className="p-2 text-blue-600">
          <MoreVertical size={24} />
        </button>
      </div>

      {/* Chat Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6 pb-24">
        {messages.length === 0 && (
          <div className="text-center text-gray-500 mt-10 text-sm">
            Hãy bắt đầu trò chuyện để AI tư vấn chuyến đi cho bạn!
          </div>
        )}

        {messages.map(msg => (
          msg.sender === 'USER' ? (
            <div key={msg.id} className="flex justify-end">
              <div className="bg-[#0b5c9c] text-white px-4 py-3 rounded-2xl rounded-tr-sm max-w-[85%] shadow-sm">
                <p className="text-[15px]">{msg.content}</p>
                <p className="text-right text-[11px] text-blue-200 mt-1">{msg.timestamp}</p>
              </div>
            </div>
          ) : (
            <div key={msg.id} className="flex flex-col items-start max-w-[95%] space-y-3">
              <div className="bg-[#f0f4f8] text-slate-800 px-4 py-3 rounded-2xl rounded-tl-sm shadow-sm">
                <p className="text-[15px] leading-relaxed whitespace-pre-wrap">{msg.content}</p>
              </div>

              {msg.suggestedPlaces && msg.suggestedPlaces.length > 0 && (
                <div className="flex overflow-x-auto gap-3 pb-2 w-[100vw] max-w-md -ml-4 px-4 snap-x">
                  {msg.suggestedPlaces.map((place: any, index: number) => (
                    <div key={index} className="snap-center shrink-0 w-[240px]">
                      <PlaceCard place={{
                        id: place.placeCacheId,
                        name: place.name,
                        rating: 4.8, // Mock default since API might not return it directly in suggest message
                        description: place.formattedAddress || 'Địa điểm hấp dẫn tại khu vực',
                        price: 'Đang cập nhật',
                        image: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=500&q=80', // Fallback image
                        badge: 'GỢI Ý'
                      }} />
                    </div>
                  ))}
                </div>
              )}

              {/* Action Buttons (Show only on latest AI message with places) */}
              {msg.suggestedPlaces && msg.suggestedPlaces.length > 0 && (
                <div className="w-full space-y-2 mt-2">
                  <button 
                    onClick={() => navigate('/create-trip')}
                    className="w-full bg-[#2979b9] hover:bg-blue-700 text-white font-medium py-3 rounded-xl flex items-center justify-center gap-2 shadow-sm transition-colors"
                  >
                    <Sparkles size={18} />
                    Tạo kế hoạch từ lựa chọn này
                  </button>
                </div>
              )}
            </div>
          )
        ))}

        {isLoading && (
          <div className="flex justify-start">
             <div className="bg-[#f0f4f8] text-slate-500 px-4 py-3 rounded-2xl rounded-tl-sm shadow-sm flex items-center gap-2">
                <Loader2 size={16} className="animate-spin" />
                <span className="text-[14px]">AI đang suy nghĩ...</span>
             </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Bottom Input */}
      <div className="fixed bottom-0 w-full max-w-md bg-white border-t border-gray-100 p-3 z-10">
        <form onSubmit={(e) => { e.preventDefault(); handleSendMessage(); }} className="flex items-center gap-2">
          <div className="flex-1 flex items-center bg-white border border-gray-300 rounded-full px-4 py-2">
            <input 
              type="text" 
              placeholder="Hỏi AI thêm về chuyến..." 
              className="flex-1 outline-none text-[15px] bg-transparent"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={isLoading}
            />
            <button type="button" className="text-blue-600 p-1"><ImageIcon size={20} /></button>
          </div>
          <button 
            type="submit" 
            disabled={isLoading || !input.trim()}
            className="bg-[#005bb5] disabled:bg-blue-300 text-white p-3 rounded-full hover:bg-blue-800 transition-colors shrink-0"
          >
            <Send size={20} />
          </button>
        </form>
      </div>
    </div>
  );
}`,

  'src/pages/CreateTripPage.tsx': `import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, Users, Plane, Car, Train, ArrowRight, Loader2 } from 'lucide-react';
import { apiClient } from '../lib/api-client';

export default function CreateTripPage() {
  const navigate = useNavigate();
  const [budget, setBudget] = useState(50);
  const [destination, setDestination] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [status, setStatus] = useState('');
  
  const handleGenerate = async () => {
    if (!destination) {
      alert("Vui lòng nhập điểm đến!");
      return;
    }
    
    setIsGenerating(true);
    setStatus('Đang gửi yêu cầu tạo lịch trình...');
    
    try {
      // 1. Gọi API sinh lịch trình
      const res = await apiClient.post('/ai/generate-trip', {
        destination: destination,
        numberOfDays: 3,
        interests: ['Ẩm thực', 'Khám phá'], // Hardcode tạm, có thể làm UI chọn sau
      });
      
      const tripId = res.data.tripId;
      setStatus('AI đang lên kế hoạch (khoảng 15-30s)...');
      
      // 2. Polling chờ trạng thái
      const pollInterval = setInterval(async () => {
        try {
          const statusRes = await apiClient.get(\`/ai/generate-trip/\${tripId}/status\`);
          if (statusRes.data.status === 'DRAFT' || statusRes.data.status === 'PLANNING') {
             clearInterval(pollInterval);
             navigate(\`/trip/\${tripId}\`);
          } else if (statusRes.data.status === 'GENERATION_FAILED') {
             clearInterval(pollInterval);
             setStatus('Tạo lịch trình thất bại. Vui lòng thử lại.');
             setIsGenerating(false);
          }
        } catch (pollErr) {
          console.error("Polling error", pollErr);
        }
      }, 3000);
      
    } catch (error) {
      console.error('Generate error', error);
      setStatus('Có lỗi xảy ra khi kết nối máy chủ.');
      setIsGenerating(false);
    }
  };

  if (isGenerating) {
     return (
        <div className="flex flex-col items-center justify-center min-h-screen bg-[#f8f9fa] p-5 text-center">
           <Loader2 size={48} className="animate-spin text-[#005bb5] mb-4" />
           <h2 className="text-xl font-bold text-slate-800 mb-2">Đang tạo chuyến đi</h2>
           <p className="text-slate-500 text-sm">{status}</p>
        </div>
     );
  }

  return (
    <div className="flex flex-col min-h-screen bg-[#f8f9fa] pb-24">
      <div className="p-5">
        <h1 className="text-2xl font-bold text-[#005bb5] text-center mb-6">Tạo kế hoạch</h1>
        
        {/* Form Fields */}
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Điểm đến</label>
            <input 
              type="text" 
              placeholder="Ví dụ: Đà Lạt, Vũng Tàu..." 
              value={destination}
              onChange={e => setDestination(e.target.value)}
              className="w-full p-3.5 bg-white border border-gray-200 rounded-xl shadow-sm outline-none text-[15px] focus:border-blue-500" 
            />
          </div>
          
          <div className="flex gap-3">
            <div className="flex-1">
              <label className="block text-sm font-medium text-gray-700 mb-1">Thời gian</label>
              <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-3.5 flex items-center gap-2">
                <Calendar size={18} className="text-[#005bb5]" />
                <span className="text-[15px] text-gray-800">3 Ngày</span>
              </div>
            </div>
            <div className="flex-1">
              <label className="block text-sm font-medium text-gray-700 mb-1">Giới hạn người</label>
              <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-3.5 flex items-center gap-2">
                <Users size={18} className="text-[#005bb5]" />
                <span className="text-[15px] text-gray-800">4</span>
              </div>
            </div>
          </div>
        </div>

        {/* Preferences */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mt-6">
          <h2 className="text-lg font-semibold text-[#005bb5] mb-4">Tùy chọn sở thích</h2>
          
          <div className="mb-6">
            <div className="flex justify-between items-center mb-2">
              <span className="text-[14px] text-gray-700">Ngân sách dự kiến</span>
              <span className="text-[15px] font-semibold text-[#005bb5]">{budget}tr VNĐ</span>
            </div>
            <input type="range" min="1" max="100" value={budget} onChange={(e) => setBudget(Number(e.target.value))} className="w-full h-1.5 bg-blue-100 rounded-lg appearance-none cursor-pointer" />
            <div className="flex justify-between text-[11px] font-medium text-gray-400 mt-2 uppercase">
              <span>Tiết kiệm</span>
              <span>Sang chảnh</span>
            </div>
          </div>

          <div className="mb-6">
            <span className="block text-[14px] text-gray-700 mb-2">Phương tiện di chuyển</span>
            <div className="flex gap-2">
              <button className="flex-1 py-3 bg-[#005bb5] text-white rounded-xl flex flex-col items-center justify-center gap-1 transition-colors">
                <Plane size={20} />
                <span className="text-[12px] font-medium">Máy bay</span>
              </button>
              <button className="flex-1 py-3 bg-white border border-gray-200 text-gray-600 rounded-xl flex flex-col items-center justify-center gap-1 hover:bg-gray-50 transition-colors">
                <Car size={20} />
                <span className="text-[12px] font-medium">Ô tô</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Fixed Area */}
      <div className="fixed bottom-0 w-full max-w-md bg-white border-t border-gray-100 p-4 z-10 flex gap-4 items-center">
         <button onClick={handleGenerate} className="w-full bg-[#1871ba] hover:bg-blue-700 text-white font-medium py-3.5 rounded-xl text-[16px] flex items-center justify-center gap-2 transition-colors shadow-sm">
            Bắt đầu tạo kế hoạch <ArrowRight size={18} />
         </button>
      </div>
    </div>
  );
}`
};

function ensureDirSync(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

for (const [relativePath, content] of Object.entries(files)) {
  const fullPath = path.join(targetDir, relativePath);
  ensureDirSync(path.dirname(fullPath));
  fs.writeFileSync(fullPath, content, 'utf8');
  console.log('Created:', fullPath);
}
console.log('API integration completed.');
