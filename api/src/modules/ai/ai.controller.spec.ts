import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AiTripsController } from './ai.controller';
import { PrismaService } from '../../prisma/prisma.service';
import { AiTripPlannerService } from './ai-trip-planner.service';
import { AiConversationService } from './ai-conversation.service';

describe('AiTripsController - Credit & Ownership Guard', () => {
  let controller: AiTripsController;
  let prisma: any;

  const mockUser = {
    id: 1,
    email: 'test@example.com',
    fullName: 'Test User',
    role: 'USER',
  } as any;

  beforeEach(async () => {
    prisma = {
      trip: {
        findUnique: jest.fn(),
        findUniqueOrThrow: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      user: {
        findUnique: jest.fn(),
        updateMany: jest.fn(),
      },
      tripDay: {
        findUnique: jest.fn(),
        deleteMany: jest.fn(),
        create: jest.fn(),
      },
      tripPlace: {
        findUnique: jest.fn(),
        delete: jest.fn(),
        create: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
      },
      $transaction: jest.fn((callback) => callback(prisma)),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AiTripsController],
      providers: [
        { provide: PrismaService, useValue: prisma },
        { provide: AiTripPlannerService, useValue: {} },
        { provide: AiConversationService, useValue: { undoLatestTripEditMessage: jest.fn() } },
      ],
    }).compile();

    controller = module.get<AiTripsController>(AiTripsController);
  });

  describe('convertCreditToEdits', () => {
    it('should throw ForbiddenException if user is not the trip owner', async () => {
      prisma.trip.findUnique.mockResolvedValue({
        id: 10,
        userId: 999, // other user
        status: 'DRAFT',
        freeAIEditLimit: 3,
        usedAIEditCount: 3,
      });

      await expect(controller.convertCreditToEdits(mockUser, 10)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should throw BadRequestException if trip status is COMPLETED', async () => {
      prisma.trip.findUnique.mockResolvedValue({
        id: 10,
        userId: 1,
        status: 'COMPLETED',
        freeAIEditLimit: 3,
        usedAIEditCount: 3,
      });

      await expect(controller.convertCreditToEdits(mockUser, 10)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw BadRequestException with INSUFFICIENT_TRIP_CREDIT if user has 0 remainingTrips', async () => {
      prisma.trip.findUnique.mockResolvedValue({
        id: 10,
        userId: 1,
        status: 'PLANNING',
        freeAIEditLimit: 3,
        usedAIEditCount: 3,
      });
      // updateMany returns count: 0 (insufficient credit)
      prisma.user.updateMany.mockResolvedValue({ count: 0 });

      await expect(controller.convertCreditToEdits(mockUser, 10)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should successfully convert 1 trip credit to +5 AI edits', async () => {
      prisma.trip.findUnique.mockResolvedValue({
        id: 10,
        userId: 1,
        status: 'DRAFT',
        freeAIEditLimit: 3,
        usedAIEditCount: 3,
      });
      prisma.user.updateMany.mockResolvedValue({ count: 1 });
      prisma.trip.update.mockResolvedValue({
        id: 10,
        freeAIEditLimit: 8,
        usedAIEditCount: 3,
      });
      prisma.user.findUnique.mockResolvedValue({ remainingTrips: 2 });

      const result = await controller.convertCreditToEdits(mockUser, 10);

      expect(result.success).toBe(true);
      expect(result.freeAIEditLimit).toBe(8);
      expect(result.usedAIEditCount).toBe(3);
      expect(result.remainingTrips).toBe(2);
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: 1, remainingTrips: { gte: 1 } },
        data: { remainingTrips: { decrement: 1 } },
      });
      expect(prisma.trip.update).toHaveBeenCalledWith({
        where: { id: 10 },
        data: { freeAIEditLimit: { increment: 5 } },
        select: { id: true, freeAIEditLimit: true, usedAIEditCount: true },
      });
    });
  });

  describe('verifyTripOwnership on manual place edits', () => {
    it('should reject addPlace if caller is not trip owner', async () => {
      prisma.trip.findUnique.mockResolvedValue({
        id: 10,
        userId: 999, // not owner
        status: 'DRAFT',
      });

      await expect(
        controller.addPlace(mockUser, 10, 1, {
          aiPlaceName: 'Test Coffee',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should reject deletePlace if caller is not trip owner', async () => {
      prisma.trip.findUnique.mockResolvedValue({
        id: 10,
        userId: 999, // not owner
        status: 'DRAFT',
      });

      await expect(controller.deletePlace(mockUser, 10, 5)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should reject reorderPlace if caller is not trip owner', async () => {
      prisma.trip.findUnique.mockResolvedValue({
        id: 10,
        userId: 999,
        status: 'DRAFT',
      });

      await expect(
        controller.reorderPlace(mockUser, 10, {
          placeId: 1,
          targetDayId: 1,
          targetOrderIndex: 2,
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
