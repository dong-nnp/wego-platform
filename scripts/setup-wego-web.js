const fs = require('fs');
const path = require('path');

const targetDir = 'D:\\wego\\wego-web';

const files = {
  'src/components/BottomNav.tsx': `import React from 'react';
import { Compass, Search, Map, Users, User } from 'lucide-react';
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
}`,

  'src/pages/TripDetailsPage.tsx': `import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, MoreVertical, Edit2, Share2, FileText, ChevronDown, MessageSquare, Sparkles, Navigation } from 'lucide-react';
import BottomNav from '../components/BottomNav';

export default function TripDetailsPage() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('timeline');

  return (
    <div className="flex flex-col min-h-screen bg-[#f8f9fa] pb-24 font-sans relative">
      {/* Header Image & Info */}
      <div className="relative h-64 bg-slate-800 rounded-b-[2.5rem] overflow-hidden">
        <img 
          src="https://images.unsplash.com/photo-1544148103-0773bf10d330?w=800&q=80" 
          alt="Đà Lạt" 
          className="absolute inset-0 w-full h-full object-cover opacity-60"
        />
        
        {/* Top Navbar */}
        <div className="absolute top-0 left-0 w-full flex items-center justify-between px-4 py-4 z-10 text-white">
          <button onClick={() => navigate(-1)} className="p-2 bg-black/20 rounded-full backdrop-blur-sm">
            <ArrowLeft size={20} />
          </button>
          <h1 className="text-[17px] font-semibold">Chi tiết kế hoạch</h1>
          <button className="p-2 bg-black/20 rounded-full backdrop-blur-sm">
            <MoreVertical size={20} />
          </button>
        </div>

        {/* Trip Info overlay */}
        <div className="absolute bottom-6 left-6 right-6 text-white">
          <p className="text-sm font-medium text-white/90 flex items-center gap-1.5 mb-1">
             <CalendarIcon /> 15/05 - 20/05/2027
          </p>
          <div className="flex items-end justify-between">
            <h2 className="text-3xl font-bold">Đà Lạt Tour</h2>
            <div className="bg-white/20 backdrop-blur-md px-3 py-1 rounded-full text-[11px] font-medium border border-white/30">
              Đã hoàn thành 45%
            </div>
          </div>
        </div>
      </div>

      <div className="px-5 -mt-6 relative z-10">
        {/* Quick Actions */}
        <div className="bg-white rounded-2xl shadow-sm p-3 flex justify-around mb-5 border border-gray-50">
          <button className="flex flex-col items-center gap-2">
            <div className="w-12 h-12 rounded-full bg-blue-50 text-[#005bb5] flex items-center justify-center">
              <Edit2 size={20} />
            </div>
            <span className="text-[12px] font-medium text-gray-700">Chỉnh sửa</span>
          </button>
          <button className="flex flex-col items-center gap-2">
            <div className="w-12 h-12 rounded-full bg-blue-50 text-[#005bb5] flex items-center justify-center">
              <Share2 size={20} />
            </div>
            <span className="text-[12px] font-medium text-gray-700">Chia sẻ</span>
          </button>
          <button className="flex flex-col items-center gap-2">
            <div className="w-12 h-12 rounded-full bg-blue-50 text-[#005bb5] flex items-center justify-center">
              <FileText size={20} />
            </div>
            <span className="text-[12px] font-medium text-gray-700">Xuất PDF</span>
          </button>
        </div>

        {/* Tabs */}
        <div className="flex justify-between border-b border-gray-200 mb-6 px-1">
          {['Timeline', 'Thành viên', 'Chi phí', 'Ghi chú'].map(tab => (
             <button 
                key={tab}
                onClick={() => setActiveTab(tab.toLowerCase())}
                className={\`pb-3 text-[14px] font-medium transition-colors relative \${activeTab === tab.toLowerCase() ? 'text-[#005bb5]' : 'text-gray-500'}\`}
             >
                {tab}
                {activeTab === tab.toLowerCase() && (
                   <div className="absolute bottom-0 left-0 w-full h-0.5 bg-[#005bb5] rounded-t-full"></div>
                )}
             </button>
          ))}
        </div>

        {/* Timeline Content */}
        {activeTab === 'timeline' && (
          <div className="space-y-6">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-[16px] font-bold text-gray-900">Ngày 1: Thung Lũng Tình Yêu</h3>
              <button className="text-[13px] text-[#005bb5] font-medium flex items-center gap-1">Thay đổi <ChevronDown size={14}/></button>
            </div>

            {/* Timeline Item 1 */}
            <div className="relative pl-6 border-l-2 border-gray-200 ml-3 pb-8">
              <div className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-[#005bb5] border-4 border-white"></div>
              <p className="text-[12px] font-bold text-[#005bb5] mb-2 -mt-1">08:00 AM</p>
              
              <div className="bg-white rounded-2xl p-3 shadow-sm border border-gray-100 flex gap-3">
                <img src="https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=200&q=80" className="w-16 h-16 rounded-xl object-cover" alt="Breakfast" />
                <div className="flex-1">
                  <div className="flex justify-between items-start">
                    <h4 className="font-semibold text-gray-900 text-[14px] leading-tight mb-1">Ăn sáng tại Tiệm nướng trong rừng</h4>
                    <MoreVertical size={16} className="text-gray-400" />
                  </div>
                  <p className="text-[11px] text-gray-500 flex items-center gap-1"><Navigation size={10} /> Đường 1, phường 2</p>
                </div>
              </div>
            </div>

            {/* Timeline Item 2 */}
            <div className="relative pl-6 border-l-2 border-gray-200 ml-3 pb-8">
              <div className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-gray-300 border-4 border-white"></div>
              <p className="text-[12px] font-semibold text-gray-400 mb-2 -mt-1">10:30 AM</p>
              
              <div className="bg-white rounded-2xl p-3 shadow-sm border border-gray-100 flex gap-3">
                <img src="https://images.unsplash.com/photo-1544148103-0773bf10d330?w=200&q=80" className="w-16 h-16 rounded-xl object-cover" alt="Valley" />
                <div className="flex-1">
                  <div className="flex justify-between items-start">
                    <h4 className="font-semibold text-gray-900 text-[14px] leading-tight mb-1">Check-In Thung Lũng Tình yêu</h4>
                    <MoreVertical size={16} className="text-gray-400" />
                  </div>
                  <p className="text-[11px] text-gray-500 flex items-center gap-1"><Navigation size={10} /> Đường 5, phường 11</p>
                </div>
              </div>
            </div>

            {/* AI Suggestion Block */}
            <div className="relative pl-6 ml-3">
              <div className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-emerald-600 border-4 border-[#e6f4ea]"></div>
              
              <div className="bg-[#f0f4f8] rounded-2xl p-4 shadow-sm border border-blue-100 relative overflow-hidden -mt-2">
                <div className="flex items-center gap-1.5 text-emerald-600 font-bold text-[11px] uppercase tracking-wider mb-2">
                  <Sparkles size={14} /> Gợi ý từ AI
                </div>
                <p className="text-[13px] text-slate-700 leading-relaxed mb-4">
                  "Dựa vào vị trí hiện tại, bạn có thể ghé qua Chùa Linh Phước chỉ mất 5 phút đi bộ. Đây là địa điểm được đánh giá 4.8 sao bởi cộng đồng WEGO."
                </p>
                <button className="w-full bg-[#2979b9] hover:bg-blue-700 text-white font-medium py-2.5 rounded-xl text-[13px] transition-colors">
                  Thêm vào lịch trình
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <BottomNav />
    </div>
  );
}

const CalendarIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
);`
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
console.log('Pages 3-4 setup completed.');
