import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { TripsService } from './trips.service';
import { InviteStatus, TripMemberStatus, TripStatus } from '@prisma/client';

import { TripRoleFilter } from './dto/trip-crud.dto';

describe('TripsService', () => {
  let service: TripsService;
  let prisma: any;
  let configService: {
    get: jest.Mock;
  };

  beforeEach(() => {
    prisma = {
      trip: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      tripInvite: {
        create: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        deleteMany: jest.fn(),
      },
      tripMember: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        deleteMany: jest.fn(),
      },
      tripPlace: {
        deleteMany: jest.fn(),
      },
      tripDay: {
        create: jest.fn(),
        delete: jest.fn(),
        update: jest.fn(),
        deleteMany: jest.fn(),
      },
      tripSuggestion: {
        deleteMany: jest.fn(),
      },
      message: {
        deleteMany: jest.fn(),
      },
      conversation: {
        deleteMany: jest.fn(),
      },
      $transaction: jest.fn(async (cb) => cb(prisma)),
    };

    configService = {
      get: jest.fn().mockReturnValue('http://localhost:5173'),
    };

    service = new TripsService(
      prisma as unknown as PrismaService,
      configService as unknown as ConfigService,
    );
  });

  describe('createInvite', () => {
    it('throws NotFoundException when trip does not exist', async () => {
      prisma.trip.findUnique.mockResolvedValue(null);

      await expect(service.createInvite(999, 1)).rejects.toThrow(NotFoundException);
    });

    it('throws ForbiddenException when user is not the trip owner', async () => {
      prisma.trip.findUnique.mockResolvedValue({ id: 10, userId: 1, status: TripStatus.PLANNING });

      await expect(service.createInvite(10, 2)).rejects.toThrow(ForbiddenException);
    });

    it('throws BadRequestException when trip is cancelled', async () => {
      prisma.trip.findUnique.mockResolvedValue({ id: 10, userId: 1, status: TripStatus.CANCELLED });

      await expect(service.createInvite(10, 1)).rejects.toThrow(BadRequestException);
    });

    it('creates invite and generates inviteUrl and qrCodeDataUrl', async () => {
      prisma.trip.findUnique.mockResolvedValue({ id: 10, userId: 1, status: TripStatus.PLANNING });
      const mockExpiredAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      prisma.tripInvite.create.mockImplementation(({ data }: any) =>
        Promise.resolve({
          id: 1,
          tripId: data.tripId,
          inviterId: data.inviterId,
          token: data.token,
          status: data.status,
          expiredAt: data.expiredAt,
          createdAt: new Date(),
        }),
      );

      const result = await service.createInvite(10, 1, { expiresInDays: 7 });

      expect(result.id).toBe(1);
      expect(result.tripId).toBe(10);
      expect(result.inviteUrl).toContain('http://localhost:5173/join/');
      expect(result.qrCodeDataUrl).toMatch(/^data:image\/png;base64,/);
      expect(result.status).toBe(InviteStatus.PENDING);
    }, 15000);
  });

  describe('getActiveInvites', () => {
    it('throws ForbiddenException if user is not the trip owner', async () => {
      prisma.trip.findUnique.mockResolvedValue({ id: 10, userId: 1 });

      await expect(service.getActiveInvites(10, 2)).rejects.toThrow(ForbiddenException);
    });

    it('returns active invites with qr codes', async () => {
      prisma.trip.findUnique.mockResolvedValue({ id: 10, userId: 1 });
      prisma.tripInvite.findMany.mockResolvedValue([
        {
          id: 1,
          tripId: 10,
          token: 'token-uuid-1',
          status: InviteStatus.PENDING,
          expiredAt: new Date(Date.now() + 100000),
          createdAt: new Date(),
        },
      ]);

      const result = await service.getActiveInvites(10, 1);
      expect(result).toHaveLength(1);
      expect(result[0].inviteUrl).toBe('http://localhost:5173/join/token-uuid-1');
      expect(result[0].qrCodeDataUrl).toMatch(/^data:image\/png;base64,/);
    }, 15000);
  });

  describe('revokeInvite', () => {
    it('revokes invite by marking status EXPIRED', async () => {
      prisma.trip.findUnique.mockResolvedValue({ id: 10, userId: 1 });
      prisma.tripInvite.findFirst.mockResolvedValue({ id: 5, tripId: 10 });
      prisma.tripInvite.update.mockResolvedValue({ id: 5, status: InviteStatus.EXPIRED });

      const res = await service.revokeInvite(10, 5, 1);
      expect(res.message).toContain('thành công');
      expect(prisma.tripInvite.update).toHaveBeenCalledWith({
        where: { id: 5 },
        data: { status: InviteStatus.EXPIRED },
      });
    });
  });

  describe('previewInvite', () => {
    it('throws NotFoundException when token not found', async () => {
      prisma.tripInvite.findUnique.mockResolvedValue(null);

      await expect(service.previewInvite('invalid-token')).rejects.toThrow(NotFoundException);
    });

    it('throws BadRequestException when invite is expired', async () => {
      prisma.tripInvite.findUnique.mockResolvedValue({
        id: 1,
        token: 'exp-token',
        status: InviteStatus.EXPIRED,
        expiredAt: new Date(Date.now() - 1000),
        trip: { status: TripStatus.PLANNING, days: [], members: [] },
      });
      prisma.tripInvite.update.mockResolvedValue({});

      await expect(service.previewInvite('exp-token')).rejects.toThrow(BadRequestException);
    });

    it('returns preview summary without exposing itinerary details', async () => {
      prisma.tripInvite.findUnique.mockResolvedValue({
        id: 1,
        token: 'valid-token',
        status: InviteStatus.PENDING,
        expiredAt: new Date(Date.now() + 100000),
        trip: {
          id: 10,
          title: 'Chuyến đi Phú Quốc',
          description: 'Nghỉ dưỡng 3N2D',
          startDate: new Date('2026-10-01'),
          endDate: new Date('2026-10-03'),
          numberOfPeople: 4,
          status: TripStatus.PLANNING,
          user: { id: 1, fullName: 'Chủ Trip', avatarUrl: null },
          members: [{ id: 101 }],
          days: [{ id: 1 }, { id: 2 }, { id: 3 }],
        },
      });

      const res = await service.previewInvite('valid-token');
      expect(res.tripId).toBe(10);
      expect(res.title).toBe('Chuyến đi Phú Quốc');
      expect(res.memberCount).toBe(2); // 1 active member + 1 owner
      expect(res.owner.fullName).toBe('Chủ Trip');
      expect(res.numberOfDays).toBe(3);
    });
  });

  describe('acceptInvite', () => {
    it('throws BadRequestException if user is the trip owner', async () => {
      prisma.tripInvite.findUnique.mockResolvedValue({
        id: 1,
        tripId: 10,
        status: InviteStatus.PENDING,
        expiredAt: new Date(Date.now() + 100000),
        trip: { id: 10, userId: 1, status: TripStatus.PLANNING },
      });

      await expect(service.acceptInvite('valid-token', 1)).rejects.toThrow(BadRequestException);
    });

    it('creates active TripMember when joining trip for the first time', async () => {
      prisma.tripInvite.findUnique.mockResolvedValue({
        id: 1,
        tripId: 10,
        status: InviteStatus.PENDING,
        expiredAt: new Date(Date.now() + 100000),
        invitedUserId: null,
        trip: { id: 10, userId: 1, status: TripStatus.PLANNING },
      });
      prisma.tripMember.findUnique.mockResolvedValue(null);
      prisma.tripMember.create.mockResolvedValue({
        id: 20,
        tripId: 10,
        userId: 2,
        status: TripMemberStatus.ACTIVE,
      });
      prisma.tripInvite.update.mockResolvedValue({});

      const res = await service.acceptInvite('valid-token', 2);
      expect(res.tripId).toBe(10);
      expect(prisma.tripMember.create).toHaveBeenCalledWith({
        data: {
          tripId: 10,
          userId: 2,
          status: TripMemberStatus.ACTIVE,
        },
      });
    });

    it('reactivates member if they had LEFT previously', async () => {
      prisma.tripInvite.findUnique.mockResolvedValue({
        id: 1,
        tripId: 10,
        status: InviteStatus.PENDING,
        expiredAt: new Date(Date.now() + 100000),
        trip: { id: 10, userId: 1, status: TripStatus.PLANNING },
      });
      prisma.tripMember.findUnique.mockResolvedValue({
        id: 20,
        tripId: 10,
        userId: 2,
        status: TripMemberStatus.LEFT,
      });
      prisma.tripMember.update.mockResolvedValue({});

      const res = await service.acceptInvite('valid-token', 2);
      expect(res.tripId).toBe(10);
      expect(prisma.tripMember.update).toHaveBeenCalledWith({
        where: { id: 20 },
        data: expect.objectContaining({ status: TripMemberStatus.ACTIVE }),
      });
    });

    it('returns message if user is already an ACTIVE member', async () => {
      prisma.tripInvite.findUnique.mockResolvedValue({
        id: 1,
        tripId: 10,
        status: InviteStatus.PENDING,
        expiredAt: new Date(Date.now() + 100000),
        trip: { id: 10, userId: 1, status: TripStatus.PLANNING },
      });
      prisma.tripMember.findUnique.mockResolvedValue({
        id: 20,
        tripId: 10,
        userId: 2,
        status: TripMemberStatus.ACTIVE,
      });

      const res = await service.acceptInvite('valid-token', 2);
      expect(res.message).toContain('đã là thành viên');
    });

    it('enqueues transactional outbox notification when new member joins', async () => {
      const mockOutbox = { enqueueOutbox: jest.fn().mockResolvedValue({}) };
      const serviceWithNoti = new TripsService(
        prisma as unknown as PrismaService,
        configService as unknown as ConfigService,
        mockOutbox as any,
      );

      prisma.tripInvite.findUnique.mockResolvedValue({
        id: 1,
        tripId: 10,
        status: InviteStatus.PENDING,
        expiredAt: new Date(Date.now() + 100000),
        invitedUserId: null,
        trip: { id: 10, userId: 1, title: 'Đà Nẵng Trip', status: TripStatus.PLANNING },
      });
      prisma.tripMember.findUnique.mockResolvedValue(null);
      prisma.tripMember.create.mockResolvedValue({ id: 20 });
      prisma.tripInvite.update.mockResolvedValue({});
      prisma.user = {
        findUnique: jest.fn().mockResolvedValue({ fullName: 'Nguyễn Văn B' }),
      };

      await serviceWithNoti.acceptInvite('valid-token', 2);

      expect(mockOutbox.enqueueOutbox).toHaveBeenCalledWith(
        expect.objectContaining({
          eventKey: 'TRIP_JOIN:10:2',
          eventType: 'TRIP_INVITE_ACCEPTED',
          payload: expect.objectContaining({
            userId: 1,
            senderId: 2,
            eventKey: 'TRIP_JOIN:10:2',
          }),
        }),
        expect.anything(),
      );
    });
  });

  describe('getMembers', () => {
    it('throws ForbiddenException if requester is neither owner nor active member', async () => {
      prisma.trip.findUnique.mockResolvedValue({
        id: 10,
        userId: 1,
        members: [{ userId: 2, status: TripMemberStatus.ACTIVE }],
      });

      await expect(service.getMembers(10, 99)).rejects.toThrow(ForbiddenException);
    });

    it('returns owner and members with roles', async () => {
      prisma.trip.findUnique.mockResolvedValue({
        id: 10,
        userId: 1,
        createdAt: new Date(),
        user: { id: 1, fullName: 'Owner User', email: 'owner@wego.vn', avatarUrl: null },
        members: [
          {
            id: 11,
            tripId: 10,
            userId: 2,
            status: TripMemberStatus.ACTIVE,
            joinedAt: new Date(),
            user: { id: 2, fullName: 'Member User', email: 'member@wego.vn', avatarUrl: null },
          },
        ],
      });

      const res = await service.getMembers(10, 2);
      expect(res).toHaveLength(2);
      expect(res[0].role).toBe('OWNER');
      expect(res[0].userId).toBe(1);
      expect(res[1].role).toBe('MEMBER');
      expect(res[1].userId).toBe(2);
    });
  });

  describe('leaveTrip', () => {
    it('throws ForbiddenException if owner attempts to leave trip', async () => {
      prisma.trip.findUnique.mockResolvedValue({ id: 10, userId: 1 });

      await expect(service.leaveTrip(10, 1)).rejects.toThrow(ForbiddenException);
    });

    it('sets member status to LEFT for active member', async () => {
      prisma.trip.findUnique.mockResolvedValue({ id: 10, userId: 1 });
      prisma.tripMember.findUnique.mockResolvedValue({
        id: 55,
        tripId: 10,
        userId: 2,
        status: TripMemberStatus.ACTIVE,
      });
      prisma.tripMember.update.mockResolvedValue({});

      const res = await service.leaveTrip(10, 2);
      expect(res.message).toContain('rời khỏi chuyến đi thành công');
      expect(prisma.tripMember.update).toHaveBeenCalledWith({
        where: { id: 55 },
        data: { status: TripMemberStatus.LEFT },
      });
    });
  });

  describe('removeMember', () => {
    it('throws ForbiddenException if non-owner tries to remove member', async () => {
      prisma.trip.findUnique.mockResolvedValue({ id: 10, userId: 1 });

      await expect(service.removeMember(10, 2, 2)).rejects.toThrow(ForbiddenException);
    });

    it('throws BadRequestException if owner tries to remove self', async () => {
      prisma.trip.findUnique.mockResolvedValue({ id: 10, userId: 1 });
      prisma.tripMember.findFirst.mockResolvedValue({
        id: 1,
        tripId: 10,
        userId: 1,
        status: TripMemberStatus.ACTIVE,
      });

      await expect(service.removeMember(10, 1, 1)).rejects.toThrow(BadRequestException);
    });

    it('updates member status to LEFT when owner removes member', async () => {
      prisma.trip.findUnique.mockResolvedValue({ id: 10, userId: 1 });
      prisma.tripMember.findFirst.mockResolvedValue({
        id: 25,
        tripId: 10,
        userId: 2,
        status: TripMemberStatus.ACTIVE,
      });
      prisma.tripMember.update.mockResolvedValue({});

      const res = await service.removeMember(10, 25, 1);
      expect(res.message).toContain('thành công');
      expect(prisma.tripMember.update).toHaveBeenCalledWith({
        where: { id: 25 },
        data: { status: TripMemberStatus.LEFT },
      });
    });
  });

  describe('getMyTrips', () => {
    const mockTripsFromDb = [
      {
        id: 10,
        userId: 1,
        title: 'Chuyến đi Đà Nẵng',
        description: 'Du lịch 3 ngày 2 đêm',
        startDate: new Date('2026-10-01'),
        endDate: new Date('2026-10-03'),
        status: TripStatus.PLANNING,
        visibility: 'PUBLIC',
        estimatedBudget: '5000000',
        numberOfPeople: 4,
        freeAIEditLimit: 15,
        usedAIEditCount: 2,
        createdAt: new Date('2026-09-01'),
        updatedAt: new Date('2026-09-02'),
        user: { id: 1, fullName: 'Nguyễn Văn A', avatarUrl: 'https://avatar.com/a.jpg' },
        _count: { days: 3, members: 2, places: 6 },
        places: [
          {
            placeCache: {
              photos: [{ url: 'https://img.com/danang.jpg' }],
            },
          },
        ],
      },
    ];

    it('retrieves trips for owner role filter', async () => {
      prisma.trip.count.mockResolvedValue(1);
      prisma.trip.findMany.mockResolvedValue(mockTripsFromDb);

      const res = await service.getMyTrips(1, {
        role: TripRoleFilter.OWNER,
        page: 1,
        limit: 10,
      });

      expect(prisma.trip.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 1, status: { not: TripStatus.GENERATION_FAILED } },
          skip: 0,
          take: 10,
        }),
      );
      expect(res.meta.total).toBe(1);
      expect(res.data).toHaveLength(1);
      expect(res.data[0].isOwner).toBe(true);
      expect(res.data[0].totalDays).toBe(3);
      expect(res.data[0].memberCount).toBe(2);
      expect(res.data[0].totalPlaces).toBe(6);
      expect(res.data[0].coverPhoto).toBe('https://img.com/danang.jpg');
      expect(res.data[0].estimatedBudget).toBe(5000000);
    });

    it('retrieves trips for member role filter', async () => {
      prisma.trip.count.mockResolvedValue(0);
      prisma.trip.findMany.mockResolvedValue([]);

      await service.getMyTrips(2, {
        role: TripRoleFilter.MEMBER,
      });

      expect(prisma.trip.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            members: {
              some: { userId: 2, status: TripMemberStatus.ACTIVE },
            },
            status: { not: TripStatus.GENERATION_FAILED },
          },
        }),
      );
    });

    it('retrieves trips for ALL role filter (owner OR member)', async () => {
      prisma.trip.count.mockResolvedValue(1);
      prisma.trip.findMany.mockResolvedValue(mockTripsFromDb);

      await service.getMyTrips(1, {
        role: TripRoleFilter.ALL,
      });

      expect(prisma.trip.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: [
              { userId: 1 },
              { members: { some: { userId: 1, status: TripMemberStatus.ACTIVE } } },
            ],
            status: { not: TripStatus.GENERATION_FAILED },
          },
        }),
      );
    });
  });

  describe('updateTrip', () => {
    it('throws NotFoundException when trip does not exist', async () => {
      prisma.trip.findUnique.mockResolvedValue(null);

      await expect(service.updateTrip(999, 1, { title: 'New' })).rejects.toThrow(NotFoundException);
    });

    it('throws ForbiddenException when user is not owner', async () => {
      prisma.trip.findUnique.mockResolvedValue({ id: 10, userId: 1 });

      await expect(service.updateTrip(10, 2, { title: 'New' })).rejects.toThrow(ForbiddenException);
    });

    it('throws BadRequestException when endDate is before startDate', async () => {
      prisma.trip.findUnique.mockResolvedValue({
        id: 10,
        userId: 1,
        startDate: new Date('2026-10-05'),
        endDate: new Date('2026-10-10'),
      });

      await expect(
        service.updateTrip(10, 1, {
          endDate: '2026-10-01',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('successfully updates trip info', async () => {
      prisma.trip.findUnique.mockResolvedValue({
        id: 10,
        userId: 1,
        startDate: new Date('2026-10-01'),
        endDate: new Date('2026-10-05'),
      });
      prisma.trip.update.mockResolvedValue({ id: 10, title: 'Updated Title' });

      const res = await service.updateTrip(10, 1, {
        title: '  Updated Title  ',
        numberOfPeople: 5,
      });

      expect(prisma.trip.update).toHaveBeenCalledWith({
        where: { id: 10 },
        data: {
          title: 'Updated Title',
          numberOfPeople: 5,
        },
      });
      expect(res.title).toBe('Updated Title');
    });
  });

  describe('deleteTrip', () => {
    it('throws NotFoundException when trip does not exist', async () => {
      prisma.trip.findUnique.mockResolvedValue(null);

      await expect(service.deleteTrip(999, 1)).rejects.toThrow(NotFoundException);
    });

    it('throws ForbiddenException when caller is not trip owner', async () => {
      prisma.trip.findUnique.mockResolvedValue({ id: 10, userId: 1 });

      await expect(service.deleteTrip(10, 2)).rejects.toThrow(ForbiddenException);
    });

    it('throws ConflictException when trip is currently GENERATING', async () => {
      prisma.trip.findUnique.mockResolvedValue({ id: 10, userId: 1, status: 'GENERATING' });

      await expect(service.deleteTrip(10, 1)).rejects.toThrow(ConflictException);
    });

    it('deletes trip and completely cleans up conversation, messages, places, days, and collaborator relations', async () => {
      prisma.trip.findUnique.mockResolvedValue({ id: 10, userId: 1 });
      prisma.message.deleteMany.mockResolvedValue({ count: 5 });
      prisma.conversation.deleteMany.mockResolvedValue({ count: 1 });
      prisma.tripPlace.deleteMany.mockResolvedValue({ count: 12 });
      prisma.tripDay.deleteMany.mockResolvedValue({ count: 3 });
      prisma.tripSuggestion.deleteMany.mockResolvedValue({ count: 2 });
      prisma.tripInvite.deleteMany.mockResolvedValue({ count: 1 });
      prisma.tripMember.deleteMany.mockResolvedValue({ count: 2 });
      prisma.trip.delete.mockResolvedValue({ id: 10 });

      const result = await service.deleteTrip(10, 1);

      expect(result).toEqual({ success: true, message: 'Đã xóa chuyến đi thành công' });

      // Explicit assertion: Conversations & Messages linked to trip are cleaned up
      expect(prisma.message.deleteMany).toHaveBeenCalledWith({
        where: { conversation: { tripId: 10 } },
      });
      expect(prisma.conversation.deleteMany).toHaveBeenCalledWith({
        where: { tripId: 10 },
      });

      // Explicit assertion: Non-cascading TripPlace and TripDay deleted
      expect(prisma.tripPlace.deleteMany).toHaveBeenCalledWith({
        where: { tripId: 10 },
      });
      expect(prisma.tripDay.deleteMany).toHaveBeenCalledWith({
        where: { tripId: 10 },
      });

      // Explicit assertion: Collaborator entities deleted
      expect(prisma.tripSuggestion.deleteMany).toHaveBeenCalledWith({
        where: { tripId: 10 },
      });
      expect(prisma.tripInvite.deleteMany).toHaveBeenCalledWith({
        where: { tripId: 10 },
      });
      expect(prisma.tripMember.deleteMany).toHaveBeenCalledWith({
        where: { tripId: 10 },
      });

      // Explicit assertion: Trip itself deleted
      expect(prisma.trip.delete).toHaveBeenCalledWith({
        where: { id: 10 },
      });
    });
  });

  describe('addDay', () => {
    it('throws NotFoundException when trip does not exist', async () => {
      prisma.trip.findUnique.mockResolvedValue(null);

      await expect(service.addDay(999, 1)).rejects.toThrow(NotFoundException);
    });

    it('throws ForbiddenException when user is not owner', async () => {
      prisma.trip.findUnique.mockResolvedValue({ id: 10, userId: 1 });

      await expect(service.addDay(10, 2)).rejects.toThrow(ForbiddenException);
    });

    it('throws BadRequestException when trip is CANCELLED', async () => {
      prisma.trip.findUnique.mockResolvedValue({
        id: 10,
        userId: 1,
        status: TripStatus.CANCELLED,
      });

      await expect(service.addDay(10, 1)).rejects.toThrow(BadRequestException);
    });

    it('adds a new day with incremented dayNumber and adjusts endDate', async () => {
      prisma.trip.findUnique.mockResolvedValue({
        id: 10,
        userId: 1,
        status: TripStatus.PLANNING,
        startDate: new Date('2026-10-01'),
        endDate: new Date('2026-10-02'),
        days: [{ id: 1, dayNumber: 2 }],
      });
      prisma.tripDay.create.mockImplementation(({ data }: any) =>
        Promise.resolve({
          id: 3,
          ...data,
        }),
      );
      prisma.trip.update.mockResolvedValue({});

      const res = await service.addDay(10, 1, { title: 'Ngày 3: Hội An' });

      expect(res.dayNumber).toBe(3);
      expect(res.title).toBe('Ngày 3: Hội An');
      expect(prisma.tripDay.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tripId: 10,
            dayNumber: 3,
            title: 'Ngày 3: Hội An',
          }),
        }),
      );
      expect(prisma.trip.update).toHaveBeenCalled();
    });
  });

  describe('deleteDay', () => {
    it('throws NotFoundException when trip does not exist', async () => {
      prisma.trip.findUnique.mockResolvedValue(null);

      await expect(service.deleteDay(999, 1, 1)).rejects.toThrow(NotFoundException);
    });

    it('throws ForbiddenException when caller is not trip owner', async () => {
      prisma.trip.findUnique.mockResolvedValue({ id: 10, userId: 1 });

      await expect(service.deleteDay(10, 1, 2)).rejects.toThrow(ForbiddenException);
    });

    it('throws BadRequestException when trip has only 1 day', async () => {
      prisma.trip.findUnique.mockResolvedValue({
        id: 10,
        userId: 1,
        status: TripStatus.PLANNING,
        days: [{ id: 101, dayNumber: 1 }],
      });

      await expect(service.deleteDay(10, 101, 1)).rejects.toThrow(BadRequestException);
    });

    it('deletes day, removes day places, and re-indexes subsequent days', async () => {
      prisma.trip.findUnique.mockResolvedValue({
        id: 10,
        userId: 1,
        status: TripStatus.PLANNING,
        startDate: new Date('2026-10-01'),
        endDate: new Date('2026-10-03'),
        days: [
          { id: 101, dayNumber: 1 },
          { id: 102, dayNumber: 2 },
          { id: 103, dayNumber: 3 },
        ],
      });
      prisma.tripPlace.deleteMany.mockResolvedValue({ count: 2 });
      prisma.tripDay.delete.mockResolvedValue({ id: 102 });
      prisma.tripDay.update.mockResolvedValue({});
      prisma.trip.update.mockResolvedValue({});

      const res = await service.deleteDay(10, 102, 1);

      expect(res.success).toBe(true);
      expect(prisma.tripPlace.deleteMany).toHaveBeenCalledWith({
        where: { tripDayId: 102 },
      });
      expect(prisma.tripDay.delete).toHaveBeenCalledWith({
        where: { id: 102 },
      });
      // Day 3 must be re-indexed to Day 2
      expect(prisma.tripDay.update).toHaveBeenCalledWith({
        where: { id: 103 },
        data: { dayNumber: 2 },
      });
      // Trip endDate adjusted
      expect(prisma.trip.update).toHaveBeenCalled();
    });
  });
});
