/**
 * Bộ lọc Stream Buffer ngăn rò rỉ mã JSON thô hoặc các thẻ markdown khối đề xuất ra client.
 *
 * Nhiệm vụ:
 * 1. Cho phép stream các token đàm thoại tự nhiên ở đầu câu trả lời ngay lập tức qua `text_delta`.
 * 2. Ngay khi phát hiện dấu hiệu bắt đầu khối JSON / thẻ đề xuất (```json, :::place-card, v.v.),
 *    lập tức ngắt stream ra `text_delta` và chuyển sang buffer ngầm toàn bộ dữ liệu còn lại trong RAM.
 * 3. Đảm bảo UI người dùng không bao giờ thấy mã code JSON nhấp nháy hoặc hiển thị dở dang.
 */
export class StreamTextFilter {
  private buffer = '';
  private isCapturingJson = false;
  private conversationalText = '';
  private fullText = '';

  private static readonly DELIMITERS = [
    '```',
    ':::place-card',
    ':::',
    '{"days"',
    '{"dayPlanOptions"',
    '{"places"',
    '{"',
  ];

  /**
   * Đẩy một token/chunk mới nhận được từ AI vào bộ lọc.
   * @returns Đoạn văn bản đàm thoại an toàn để phát `text_delta` cho client.
   */
  feed(chunk: string): string {
    this.fullText += chunk;
    if (this.isCapturingJson) {
      return '';
    }

    this.buffer += chunk;

    // 1. Kiểm tra xem có delimiter nào xuất hiện trọn vẹn trong buffer không
    const delimiterIndex = this.findDelimiterIndex(this.buffer);
    if (delimiterIndex !== -1) {
      const safeDelta = this.buffer.substring(0, delimiterIndex);
      this.conversationalText += safeDelta;
      this.isCapturingJson = true;
      this.buffer = ''; // Khóa vĩnh viễn, không emit thêm delta nào nữa
      return safeDelta;
    }

    // 2. Kiểm tra xem cuối buffer có tiền tố dở dang của delimiter nào không (ví dụ "::", ":::p", "``", "{"...)
    const partialMatchLen = this.findTrailingPartialDelimiterLength(this.buffer);

    // 3. Độ dài an toàn để emit: buffer trừ đi phần có thể là tiền tố dở dang và tối thiểu 16 ký tự lookahead
    const safeBufferLen = Math.max(0, this.buffer.length - Math.max(partialMatchLen, 16));
    if (safeBufferLen > 0) {
      const safeDelta = this.buffer.substring(0, safeBufferLen);
      this.conversationalText += safeDelta;
      this.buffer = this.buffer.substring(safeBufferLen);
      return safeDelta;
    }

    return '';
  }

  /**
   * Gọi khi stream từ AI kết thúc.
   * Nếu không có delimiter / JSON nào, xả nốt phần buffer còn lại.
   */
  flush(): string {
    if (!this.isCapturingJson && this.buffer.length > 0) {
      // Trước khi flush, kiểm tra lần cuối xem buffer có chứa delimiter hoặc json không
      const delimIdx = this.findDelimiterIndex(this.buffer);
      if (delimIdx !== -1) {
        const safe = this.buffer.substring(0, delimIdx);
        this.conversationalText += safe;
        this.buffer = '';
        this.isCapturingJson = true;
        return safe;
      }
      const remaining = this.buffer;
      this.conversationalText += remaining;
      this.buffer = '';
      return remaining;
    }
    return '';
  }

  private findDelimiterIndex(str: string): number {
    let minIdx = -1;
    for (const d of StreamTextFilter.DELIMITERS) {
      const idx = str.indexOf(d);
      if (idx !== -1 && (minIdx === -1 || idx < minIdx)) {
        minIdx = idx;
      }
    }
    const jsonMatch = str.match(/\{\s*"(?:days|dayPlanOptions|places|title|option|item)/);
    if (jsonMatch && jsonMatch.index !== undefined) {
      if (minIdx === -1 || jsonMatch.index < minIdx) {
        minIdx = jsonMatch.index;
      }
    }
    return minIdx;
  }

  /**
   * Tìm độ dài tiền tố của bất kỳ delimiter nào khớp ở cuối chuỗi str.
   * Ví dụ: str kết thúc bằng ":::" -> trả về 3 (khớp đầu của ":::place-card")
   *        str kết thúc bằng "``" -> trả về 2 (khớp đầu của "```")
   */
  private findTrailingPartialDelimiterLength(str: string): number {
    let maxMatch = 0;
    for (const d of StreamTextFilter.DELIMITERS) {
      for (let len = Math.min(d.length - 1, str.length); len >= 1; len--) {
        const prefix = d.substring(0, len);
        if (str.endsWith(prefix)) {
          if (len > maxMatch) {
            maxMatch = len;
          }
          break;
        }
      }
    }
    return maxMatch;
  }

  getFullText(): string {
    return this.fullText;
  }

  getConversationalText(): string {
    return this.conversationalText.trim();
  }

  getIsCapturingJson(): boolean {
    return this.isCapturingJson;
  }
}
