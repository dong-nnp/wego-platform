import { useAppStyles } from '@/lib/theme-provider';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

interface ChatBubbleContentProps {
  content: string;
  isUser?: boolean;
}

/**
 * Component render nội dung Markdown cho bong bóng chat:
 * - Hỗ trợ **chữ đậm**, *chữ nghiêng*, `inline code`
 * - Hỗ trợ Tiêu đề (#, ##, ###)
 * - Hỗ trợ danh sách có thứ tự (1. 2.) và gạch đầu dòng (- / * / •)
 * - Hỗ trợ trích dẫn / mẹo (> Tip)
 */
function sanitizeAiMessageContent(rawContent: string): string {
  if (!rawContent) return '';
  let text = rawContent;

  // 1. Loại bỏ các khối code block ```json ... ``` hoặc ``` ... ```
  text = text.replace(/```(?:json)?\s*[\s\S]*?```/gi, '');

  // 2. Loại bỏ các khối thẻ :::place-card ... ::: hoặc :::...:::
  text = text.replace(/:::[a-zA-Z0-9_-]+\s*[\s\S]*?:::/gi, '');

  // 3. Loại bỏ bất kỳ khối JSON thô { ... }
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const candidateJson = text.substring(firstBrace, lastBrace + 1);
    if (
      candidateJson.includes('":') ||
      candidateJson.includes('dayPlanOptions') ||
      candidateJson.includes('days') ||
      candidateJson.includes('places') ||
      candidateJson.includes('isOffTopic') ||
      candidateJson.includes('queries') ||
      candidateJson.includes('destination') ||
      candidateJson.includes('directAnswer') ||
      candidateJson.includes('activities') ||
      candidateJson.includes('items') ||
      candidateJson.includes('optionNumber') ||
      candidateJson.includes('paceBadge')
    ) {
      text = text.substring(0, firstBrace) + text.substring(lastBrace + 1);
    }
  }

  // 4. Dọn dẹp dòng trống thừa
  text = text.replace(/\n{3,}/g, '\n\n').trim();
  return text;
}

export const ChatBubbleContent: React.FC<ChatBubbleContentProps> = ({
  content,
  isUser = false,
}) => {
  const styles = useAppStyles(baseStyles);

  if (!content) return null;

  // Nếu là tin nhắn của AI: Lọc sạch 100% JSON thô và code block rò rỉ cho TẤT CẢ các cuộc trò chuyện
  const safeContent = isUser ? content : sanitizeAiMessageContent(content);
  if (!safeContent) return null;

  // Tách nội dung thành các dòng để xử lý block-level elements
  const lines = safeContent.split('\n');

  const renderInlineFormattedText = (rawText: string, baseStyle: any, keyPrefix: string) => {
    // Regex khớp: **bold**, *italic*, `code`
    const regex = /(\*\*.*?\*\*|\*.*?\*|`.*?`)/g;
    const parts = rawText.split(regex);

    return parts.map((part, index) => {
      const partKey = `${keyPrefix}-${index}`;

      if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
        const textInside = part.slice(2, -2);
        return (
          <Text key={partKey} style={[baseStyle, isUser ? styles.userBoldText : styles.boldText]}>
            {textInside}
          </Text>
        );
      }

      if (part.startsWith('*') && part.endsWith('*') && part.length >= 2) {
        const textInside = part.slice(1, -1);
        return (
          <Text
            key={partKey}
            style={[baseStyle, isUser ? styles.userItalicText : styles.italicText]}
          >
            {textInside}
          </Text>
        );
      }

      if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
        const textInside = part.slice(1, -1);
        return (
          <Text key={partKey} style={[baseStyle, isUser ? styles.userCodeText : styles.codeText]}>
            {textInside}
          </Text>
        );
      }

      return (
        <Text key={partKey} style={baseStyle}>
          {part}
        </Text>
      );
    });
  };

  const renderedBlocks: React.ReactNode[] = [];
  let currentParagraphLines: string[] = [];

  const flushParagraph = (blockIdx: number) => {
    if (currentParagraphLines.length === 0) return;
    const paraText = currentParagraphLines.join('\n');
    currentParagraphLines = [];

    renderedBlocks.push(
      <Text
        key={`para-${blockIdx}`}
        style={[
          styles.paragraph,
          isUser ? styles.userBubbleText : styles.aiBubbleText,
          isUser && { marginBottom: 2 },
        ]}
      >
        {renderInlineFormattedText(
          paraText,
          isUser ? styles.userBubbleText : styles.aiBubbleText,
          `para-${blockIdx}`,
        )}
      </Text>,
    );
  };

  lines.forEach((line, idx) => {
    const trimmed = line.trim();

    // 1. Dòng trống -> flush đoạn văn trước đó
    if (!trimmed) {
      flushParagraph(idx);
      return;
    }

    // 2. Tiêu đề: ### hoặc ## hoặc #
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.*)$/);
    if (headingMatch) {
      flushParagraph(idx);
      const level = headingMatch[1].length;
      const headingText = headingMatch[2];
      renderedBlocks.push(
        <Text
          key={`heading-${idx}`}
          style={[
            level === 1 ? styles.h1 : level === 2 ? styles.h2 : styles.h3,
            isUser && styles.userBubbleText,
          ]}
        >
          {renderInlineFormattedText(
            headingText,
            level === 1 ? styles.h1 : level === 2 ? styles.h2 : styles.h3,
            `h-${idx}`,
          )}
        </Text>,
      );
      return;
    }

    // 3. Trích dẫn / Mẹo: > Mẹo...
    if (trimmed.startsWith('>')) {
      flushParagraph(idx);
      const quoteText = trimmed.replace(/^>\s*/, '');
      renderedBlocks.push(
        <View key={`quote-${idx}`} style={styles.quoteBox}>
          <Text style={styles.quoteText}>
            {renderInlineFormattedText(quoteText, styles.quoteText, `q-${idx}`)}
          </Text>
        </View>,
      );
      return;
    }

    // 4. Danh sách gạch đầu dòng: - item hoặc * item hoặc • item
    const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      flushParagraph(idx);
      const itemText = bulletMatch[1];
      renderedBlocks.push(
        <View key={`bullet-${idx}`} style={styles.listItemRow}>
          <Text style={[styles.bulletDot, isUser && styles.userBulletDot]}>•</Text>
          <Text style={[styles.listItemText, isUser ? styles.userBubbleText : styles.aiBubbleText]}>
            {renderInlineFormattedText(
              itemText,
              isUser ? styles.userBubbleText : styles.aiBubbleText,
              `b-${idx}`,
            )}
          </Text>
        </View>,
      );
      return;
    }

    // 5. Danh sách số: 1. item, 2. item
    const numberedMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
    if (numberedMatch) {
      flushParagraph(idx);
      const num = numberedMatch[1];
      const itemText = numberedMatch[2];
      renderedBlocks.push(
        <View key={`num-${idx}`} style={styles.listItemRow}>
          <Text style={[styles.numPrefix, isUser && styles.userNumPrefix]}>{num}.</Text>
          <Text style={[styles.listItemText, isUser ? styles.userBubbleText : styles.aiBubbleText]}>
            {renderInlineFormattedText(
              itemText,
              isUser ? styles.userBubbleText : styles.aiBubbleText,
              `n-${idx}`,
            )}
          </Text>
        </View>,
      );
      return;
    }

    // 6. Dòng văn bản thông thường
    currentParagraphLines.push(line);
  });

  // Flush đoạn văn còn sót lại
  flushParagraph(lines.length);

  return <View style={styles.container}>{renderedBlocks}</View>;
};

export default ChatBubbleContent;

const baseStyles = StyleSheet.create({
  container: {
    width: '100%',
  },
  paragraph: {
    marginBottom: 6,
  },
  aiBubbleText: {
    fontSize: 15,
    color: '#1E293B',
    lineHeight: 22,
  },
  userBubbleText: {
    fontSize: 15,
    color: '#FFFFFF',
    lineHeight: 22,
  },
  boldText: {
    fontWeight: '700',
    color: '#0F172A',
  },
  userBoldText: {
    fontWeight: '700',
    color: '#FFFFFF',
  },
  italicText: {
    fontStyle: 'italic',
    color: '#334155',
  },
  userItalicText: {
    fontStyle: 'italic',
    color: '#E2E8F0',
  },
  codeText: {
    fontFamily: 'monospace',
    backgroundColor: '#F1F5F9',
    color: '#0F172A',
    paddingHorizontal: 4,
    borderRadius: 4,
    fontSize: 13,
  },
  userCodeText: {
    fontFamily: 'monospace',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    color: '#FFFFFF',
    paddingHorizontal: 4,
    borderRadius: 4,
    fontSize: 13,
  },
  h1: {
    fontSize: 18,
    fontWeight: '700',
    color: '#004B87',
    marginTop: 8,
    marginBottom: 4,
  },
  h2: {
    fontSize: 16,
    fontWeight: '700',
    color: '#004B87',
    marginTop: 6,
    marginBottom: 4,
  },
  h3: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0060A9',
    marginTop: 4,
    marginBottom: 2,
  },
  listItemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 4,
    paddingLeft: 4,
  },
  bulletDot: {
    fontSize: 16,
    lineHeight: 22,
    color: '#0060A9',
    marginRight: 6,
    fontWeight: '700',
  },
  userBulletDot: {
    color: '#FFFFFF',
  },
  numPrefix: {
    fontSize: 14,
    lineHeight: 22,
    color: '#0060A9',
    marginRight: 6,
    fontWeight: '600',
    minWidth: 18,
  },
  userNumPrefix: {
    color: '#FFFFFF',
  },
  listItemText: {
    flex: 1,
  },
  quoteBox: {
    backgroundColor: '#F0F9FF',
    borderLeftWidth: 3,
    borderLeftColor: '#0284C7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    marginVertical: 4,
  },
  quoteText: {
    fontSize: 13.5,
    color: '#0369A1',
    fontStyle: 'italic',
    lineHeight: 20,
  },
});
