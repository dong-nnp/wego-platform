import { StreamTextFilter } from './stream-filter.util';

describe('StreamTextFilter - Bộ lọc Stream Buffer', () => {
  it('stream toàn bộ văn bản khi câu trả lời hoàn toàn là text đàm thoại bình thường', () => {
    const filter = new StreamTextFilter();
    const chunks = ['Chào ', 'bạn, ', 'mình ', 'là ', 'trợ lý ', 'WeGo AI!'];
    let streamedDeltas = '';

    for (const chunk of chunks) {
      streamedDeltas += filter.feed(chunk);
    }
    streamedDeltas += filter.flush();

    expect(streamedDeltas).toBe('Chào bạn, mình là trợ lý WeGo AI!');
    expect(filter.getConversationalText()).toBe('Chào bạn, mình là trợ lý WeGo AI!');
    expect(filter.getFullText()).toBe('Chào bạn, mình là trợ lý WeGo AI!');
    expect(filter.getIsCapturingJson()).toBe(false);
  });

  it('chỉ stream văn bản mở đầu và TUYỆT ĐỐI CHẶN khối mã ```json không để lọt ra text_delta', () => {
    const filter = new StreamTextFilter();
    const chunks = [
      'Dưới đây là ',
      'lịch trình gợi ý ',
      'cho chuyến đi:\n\n',
      '```json\n',
      '{\n  "days": [\n    { "dayNumber": 1, "places": [] }\n  ]\n}',
      '\n```',
    ];

    let streamedDeltas = '';
    for (const chunk of chunks) {
      streamedDeltas += filter.feed(chunk);
    }
    streamedDeltas += filter.flush();

    // text_delta chỉ nhận được phần lời dẫn đàm thoại
    expect(streamedDeltas.trim()).toBe('Dưới đây là lịch trình gợi ý cho chuyến đi:');
    // Tuyệt đối không chứa dấu ``` hoặc json hoặc "days"
    expect(streamedDeltas).not.toContain('```');
    expect(streamedDeltas).not.toContain('json');
    expect(streamedDeltas).not.toContain('days');

    // Nhưng fullText vẫn giữ nguyên vẹn 100% để backend parse JSON
    expect(filter.getFullText()).toContain('```json');
    expect(filter.getFullText()).toContain('"days"');
    expect(filter.getIsCapturingJson()).toBe(true);
  });

  it('xử lý an toàn khi ký tự phân cách ``` bị tách đôi qua 2 chunk liên tiếp', () => {
    const filter = new StreamTextFilter();
    const chunks = [
      'Lịch trình như sau:\n',
      '``', // Ký tự ` bị chia cắt
      '`json\n{"days":[]}\n```',
    ];

    let streamedDeltas = '';
    for (const chunk of chunks) {
      streamedDeltas += filter.feed(chunk);
    }
    streamedDeltas += filter.flush();

    expect(streamedDeltas.trim()).toBe('Lịch trình như sau:');
    expect(streamedDeltas).not.toContain('`');
    expect(filter.getFullText()).toContain('```json');
  });

  it('chặn thẻ đặc biệt :::place-card không để lọt ra ngoài chat thường', () => {
    const filter = new StreamTextFilter();
    const chunks = [
      'Gợi ý quán cafe đẹp:\n',
      ':::place-card\nname: Túi Mơ To\n:::',
    ];

    let streamedDeltas = '';
    for (const chunk of chunks) {
      streamedDeltas += filter.feed(chunk);
    }
    streamedDeltas += filter.flush();

    expect(streamedDeltas.trim()).toBe('Gợi ý quán cafe đẹp:');
    expect(streamedDeltas).not.toContain('place-card');
  });
});
