export interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  time: string;
}

export const INITIAL_MESSAGES: Message[] = [
  {
    id: '1',
    role: 'assistant',
    text: 'Xin chào! Tôi là trợ lý AI của WeGo 🌟\n\nTôi có thể giúp bạn:\n• Gợi ý địa điểm du lịch\n• Lên kế hoạch hành trình\n• Ước tính chi phí chuyến đi\n\nBạn muốn đến đâu?',
    time: 'Vừa xong',
  },
];

export const SUGGESTIONS = ['Gợi ý 3 ngày ở Đà Nẵng', 'Địa điểm check-in Hà Nội', 'Chi phí đi Phú Quốc'];

export default function RouteIgnore() { return null; }
