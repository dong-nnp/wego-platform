import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AiConversationService } from './ai-conversation.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('AiConversationService - deleteConversation', () => {
  let service: AiConversationService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      conversation: {
        findUnique: jest.fn(),
        delete: jest.fn(),
      },
      message: {
        deleteMany: jest.fn(),
      },
      $transaction: jest.fn((callback) => callback(prisma)),
    };

    service = new AiConversationService(
      prisma as unknown as PrismaService,
      {} as any,
      {} as any,
    );
  });

  it('throws NotFoundException when conversation does not exist', async () => {
    prisma.conversation.findUnique.mockResolvedValue(null);

    await expect(service.deleteConversation(999, 1)).rejects.toThrow(NotFoundException);
  });

  it('throws ForbiddenException when user is not conversation owner', async () => {
    prisma.conversation.findUnique.mockResolvedValue({
      id: 10,
      userId: 2,
      tripId: null,
    });

    await expect(service.deleteConversation(10, 1)).rejects.toThrow(ForbiddenException);
  });

  it('throws BadRequestException when conversation is tied to a trip', async () => {
    prisma.conversation.findUnique.mockResolvedValue({
      id: 10,
      userId: 1,
      tripId: 100, // Linked to trip
    });

    await expect(service.deleteConversation(10, 1)).rejects.toThrow(BadRequestException);
    expect(prisma.conversation.delete).not.toHaveBeenCalled();
  });

  it('successfully deletes free-chat conversation and cleans up messages', async () => {
    prisma.conversation.findUnique.mockResolvedValue({
      id: 10,
      userId: 1,
      tripId: null, // Free chat
    });
    prisma.message.deleteMany.mockResolvedValue({ count: 5 });
    prisma.conversation.delete.mockResolvedValue({ id: 10 });

    const result = await service.deleteConversation(10, 1);

    expect(result).toEqual({
      success: true,
      message: 'Đã xóa cuộc trò chuyện thành công',
    });
    expect(prisma.message.deleteMany).toHaveBeenCalledWith({
      where: { conversationId: 10 },
    });
    expect(prisma.conversation.delete).toHaveBeenCalledWith({
      where: { id: 10 },
    });
  });
});
