import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import {
  InviteStatus,
  NotificationType,
  Prisma,
  ReferenceType,
  TripMemberStatus,
  TripStatus,
} from '@prisma/client';
import * as crypto from 'crypto';
import QRCode from 'qrcode';
import { NotificationDispatcherService } from '../notifications/notification-dispatcher.service';
import {
  CreateTripInviteDto,
  TripInviteResponseDto,
  TripPreviewDto,
  TripMemberResponseDto,
} from './dto/trip-invite.dto';
import {
  GetMyTripsQueryDto,
  TripRoleFilter,
  TripSummaryItemDto,
  TripSummaryResponseDto,
  UpdateTripDto,
} from './dto/trip-crud.dto';
import { CreateTripDayDto } from './dto/trip-day.dto';
import { CreateExpenseDto, UpdateExpenseDto } from './dto/trip-expense.dto';

@Injectable()
export class TripsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    @Optional() private readonly notificationDispatcher?: NotificationDispatcherService,
  ) {}

  /** Lấy base web URL cho invite links */
  private getAppWebUrl(): string {
    const configured = this.configService.get<string>('appWebUrl');
    return (configured || 'http://localhost:5173').replace(/\/+$/, '');
  }

  // ─── INVITES ─────────────────────────────────────────────────────────────

  /**
   * Tạo lời mời mới cho chuyến đi (chỉ chủ chuyến đi).
   * Tạo token UUID, tính thời gian hết hạn (mặc định 7 ngày), sinh QR code Data URL.
   */
  async createInvite(
    tripId: number,
    userId: number,
    dto?: CreateTripInviteDto,
  ): Promise<TripInviteResponseDto> {
    const trip = await this.prisma.trip.findUnique({
      where: { id: tripId },
      select: { id: true, userId: true, status: true },
    });

    if (!trip) {
      throw new NotFoundException('Chuyến đi không tồn tại');
    }

    if (trip.userId !== userId) {
      throw new ForbiddenException('Chỉ chủ chuyến đi mới có quyền tạo lời mời');
    }

    if (trip.status === TripStatus.CANCELLED) {
      throw new BadRequestException('Không thể tạo lời mời cho chuyến đi đã bị hủy');
    }

    const token = crypto.randomUUID();
    const expiresInDays = dto?.expiresInDays ?? 7;
    const expiredAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);

    const invite = await this.prisma.tripInvite.create({
      data: {
        tripId,
        inviterId: userId,
        token,
        status: InviteStatus.PENDING,
        expiredAt,
      },
    });

    const inviteUrl = `${this.getAppWebUrl()}/join/${token}`;
    const qrCodeDataUrl = await QRCode.toDataURL(inviteUrl, {
      width: 320,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    });

    return {
      id: invite.id,
      tripId: invite.tripId,
      token: invite.token,
      inviteUrl,
      qrCodeDataUrl,
      expiredAt: invite.expiredAt,
      status: invite.status,
      createdAt: invite.createdAt,
    };
  }

  /**
   * Lấy danh sách các link mời đang active (PENDING và chưa hết hạn) của trip.
   */
  async getActiveInvites(tripId: number, userId: number): Promise<TripInviteResponseDto[]> {
    const trip = await this.prisma.trip.findUnique({
      where: { id: tripId },
      select: { id: true, userId: true },
    });

    if (!trip) {
      throw new NotFoundException('Chuyến đi không tồn tại');
    }

    if (trip.userId !== userId) {
      throw new ForbiddenException('Chỉ chủ chuyến đi mới có quyền xem danh sách lời mời');
    }

    const now = new Date();
    const invites = await this.prisma.tripInvite.findMany({
      where: {
        tripId,
        status: InviteStatus.PENDING,
        OR: [{ expiredAt: null }, { expiredAt: { gt: now } }],
      },
      orderBy: { createdAt: 'desc' },
    });

    const baseUrl = this.getAppWebUrl();

    return Promise.all(
      invites.map(async (inv) => {
        const inviteUrl = `${baseUrl}/join/${inv.token}`;
        const qrCodeDataUrl = await QRCode.toDataURL(inviteUrl, {
          width: 320,
          margin: 2,
          color: {
            dark: '#0f172a',
            light: '#ffffff',
          },
        });

        return {
          id: inv.id,
          tripId: inv.tripId,
          token: inv.token,
          inviteUrl,
          qrCodeDataUrl,
          expiredAt: inv.expiredAt,
          status: inv.status,
          createdAt: inv.createdAt,
        };
      }),
    );
  }

  /**
   * Thu hồi / vô hiệu hóa một link mời.
   */
  async revokeInvite(
    tripId: number,
    inviteId: number,
    userId: number,
  ): Promise<{ message: string }> {
    const trip = await this.prisma.trip.findUnique({
      where: { id: tripId },
      select: { id: true, userId: true },
    });

    if (!trip) {
      throw new NotFoundException('Chuyến đi không tồn tại');
    }

    if (trip.userId !== userId) {
      throw new ForbiddenException('Chỉ chủ chuyến đi mới có quyền thu hồi lời mời');
    }

    const invite = await this.prisma.tripInvite.findFirst({
      where: { id: inviteId, tripId },
    });

    if (!invite) {
      throw new NotFoundException('Lời mời không tồn tại hoặc không thuộc chuyến đi này');
    }

    await this.prisma.tripInvite.update({
      where: { id: inviteId },
      data: { status: InviteStatus.EXPIRED },
    });

    return { message: 'Đã thu hồi link mời thành công' };
  }

  /**
   * Xem trước thông tin chuyến đi qua token mời (Public API - không yêu cầu JWT).
   * Chỉ trả về thông tin tóm tắt để bảo vệ quyền riêng tư lịch trình.
   */
  async previewInvite(token: string): Promise<TripPreviewDto> {
    const invite = await this.prisma.tripInvite.findUnique({
      where: { token },
      include: {
        trip: {
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                avatarUrl: true,
              },
            },
            members: {
              where: { status: TripMemberStatus.ACTIVE },
              select: { id: true },
            },
            days: {
              select: { id: true },
            },
          },
        },
      },
    });

    if (!invite) {
      throw new NotFoundException('Link mời không hợp lệ hoặc không tồn tại');
    }

    const now = new Date();
    if (invite.status === InviteStatus.EXPIRED || (invite.expiredAt && invite.expiredAt < now)) {
      if (invite.status !== InviteStatus.EXPIRED) {
        try {
          await this.prisma.tripInvite.update({
            where: { id: invite.id },
            data: { status: InviteStatus.EXPIRED },
          });
        } catch {
          // non-blocking
        }
      }
      throw new BadRequestException('Link mời đã hết hạn');
    }

    if (invite.trip.status === TripStatus.CANCELLED) {
      throw new BadRequestException('Chuyến đi đã bị hủy');
    }

    // Tính số ngày từ trip.days nếu có, hoặc tính từ startDate/endDate
    let numberOfDays = invite.trip.days.length;
    if (numberOfDays === 0 && invite.trip.startDate && invite.trip.endDate) {
      const diffTime = Math.abs(
        new Date(invite.trip.endDate).getTime() - new Date(invite.trip.startDate).getTime(),
      );
      numberOfDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
    }

    return {
      tripId: invite.trip.id,
      title: invite.trip.title,
      description: invite.trip.description,
      startDate: invite.trip.startDate,
      endDate: invite.trip.endDate,
      numberOfDays: numberOfDays > 0 ? numberOfDays : null,
      numberOfPeople: invite.trip.numberOfPeople,
      owner: {
        id: invite.trip.user.id,
        fullName: invite.trip.user.fullName,
        avatarUrl: invite.trip.user.avatarUrl,
      },
      memberCount: invite.trip.members.length + 1, // members + owner
      status: invite.trip.status,
      expiredAt: invite.expiredAt,
    };
  }

  /**
   * Chấp nhận lời mời tham gia trip (Yêu cầu JWT).
   * Thêm user vào TripMember với status ACTIVE.
   */
  async acceptInvite(token: string, userId: number): Promise<{ message: string; tripId: number }> {
    const invite = await this.prisma.tripInvite.findUnique({
      where: { token },
      include: {
        trip: {
          select: { id: true, userId: true, status: true, title: true },
        },
      },
    });

    if (!invite) {
      throw new NotFoundException('Link mời không hợp lệ hoặc không tồn tại');
    }

    const now = new Date();
    if (invite.status === InviteStatus.EXPIRED || (invite.expiredAt && invite.expiredAt < now)) {
      if (invite.status !== InviteStatus.EXPIRED) {
        try {
          await this.prisma.tripInvite.update({
            where: { id: invite.id },
            data: { status: InviteStatus.EXPIRED },
          });
        } catch {
          // non-blocking
        }
      }
      throw new BadRequestException('Link mời đã hết hạn');
    }

    if (invite.trip.status === TripStatus.CANCELLED) {
      throw new BadRequestException('Chuyến đi đã bị hủy');
    }

    if (invite.trip.userId === userId) {
      throw new BadRequestException('Bạn là chủ sở hữu của chuyến đi này');
    }

    const existingMember = await this.prisma.tripMember.findUnique({
      where: {
        tripId_userId: {
          tripId: invite.tripId,
          userId,
        },
      },
    });

    if (existingMember?.status === TripMemberStatus.ACTIVE) {
      return {
        message: 'Bạn đã là thành viên của chuyến đi này',
        tripId: invite.tripId,
      };
    }

    await this.prisma.$transaction(async (tx) => {
      if (existingMember) {
        // Từng rời trip, giờ vào lại -> kích hoạt lại
        await tx.tripMember.update({
          where: { id: existingMember.id },
          data: {
            status: TripMemberStatus.ACTIVE,
            joinedAt: new Date(),
          },
        });
      } else {
        await tx.tripMember.create({
          data: {
            tripId: invite.tripId,
            userId,
            status: TripMemberStatus.ACTIVE,
          },
        });
      }

      // Nếu invite chưa ghi nhận invitedUserId lần đầu thì lưu lại, giữ status PENDING để người khác vẫn dùng được
      if (!invite.invitedUserId) {
        try {
          await tx.tripInvite.update({
            where: { id: invite.id },
            data: { invitedUserId: userId },
          });
        } catch {
          // non-blocking
        }
      }

      // Enqueue sự kiện Transactional Outbox thông báo cho chủ sở hữu chuyến đi
      if (this.notificationDispatcher && invite.trip.userId !== userId) {
        let joinerName = 'Một thành viên';
        try {
          const joiner = await tx.user.findUnique({
            where: { id: userId },
            select: { fullName: true },
          });
          if (joiner?.fullName) {
            joinerName = joiner.fullName;
          }
        } catch {
          // fallback joinerName
        }

        const tripTitle = invite.trip.title ? `"${invite.trip.title}"` : 'chuyến đi';

        await this.notificationDispatcher.enqueueOutbox(
          {
            eventKey: `TRIP_JOIN:${invite.tripId}:${userId}`,
            eventType: 'TRIP_INVITE_ACCEPTED',
            payload: {
              userId: invite.trip.userId,
              senderId: userId,
              type: NotificationType.INVITE,
              referenceType: ReferenceType.TRIP,
              referenceId: invite.tripId,
              title: 'Thành viên mới tham gia chuyến đi',
              content: `${joinerName} đã tham gia ${tripTitle} của bạn`,
              eventKey: `TRIP_JOIN:${invite.tripId}:${userId}`,
            },
          },
          tx,
        );
      }
    });

    return {
      message: 'Tham gia chuyến đi thành công',
      tripId: invite.tripId,
    };
  }

  // ─── MEMBERS MANAGEMENT ──────────────────────────────────────────────────

  /**
   * Lấy danh sách thành viên của chuyến đi (Chủ trip + các thành viên ACTIVE).
   * Caller phải là chủ trip hoặc thành viên ACTIVE.
   */
  async getMembers(tripId: number, userId: number): Promise<TripMemberResponseDto[]> {
    const trip = await this.prisma.trip.findUnique({
      where: { id: tripId },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            avatarUrl: true,
          },
        },
        members: {
          where: { status: TripMemberStatus.ACTIVE },
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                email: true,
                avatarUrl: true,
              },
            },
          },
          orderBy: { joinedAt: 'asc' },
        },
      },
    });

    if (!trip) {
      throw new NotFoundException('Chuyến đi không tồn tại');
    }

    const isOwner = trip.userId === userId;
    const isMember = trip.members.some((m) => m.userId === userId);

    if (!isOwner && !isMember) {
      throw new ForbiddenException('Bạn không phải thành viên của chuyến đi này');
    }

    const result: TripMemberResponseDto[] = [];

    // Thêm Owner trước
    result.push({
      id: 0,
      tripId: trip.id,
      userId: trip.user.id,
      role: 'OWNER',
      status: 'ACTIVE',
      joinedAt: trip.createdAt,
      user: {
        id: trip.user.id,
        fullName: trip.user.fullName,
        email: trip.user.email,
        avatarUrl: trip.user.avatarUrl,
      },
    });

    // Thêm các Member
    for (const m of trip.members) {
      result.push({
        id: m.id,
        tripId: m.tripId,
        userId: m.userId,
        role: 'MEMBER',
        status: m.status,
        joinedAt: m.joinedAt,
        user: {
          id: m.user.id,
          fullName: m.user.fullName,
          email: m.user.email,
          avatarUrl: m.user.avatarUrl,
        },
      });
    }

    return result;
  }

  /**
   * Xóa thành viên khỏi chuyến đi (Chỉ chủ trip).
   * memberId có thể là TripMember.id hoặc TripMember.userId.
   */
  async removeMember(
    tripId: number,
    memberId: number,
    userId: number,
  ): Promise<{ message: string }> {
    const trip = await this.prisma.trip.findUnique({
      where: { id: tripId },
      select: { id: true, userId: true },
    });

    if (!trip) {
      throw new NotFoundException('Chuyến đi không tồn tại');
    }

    if (trip.userId !== userId) {
      throw new ForbiddenException('Chỉ chủ chuyến đi mới có quyền xóa thành viên');
    }

    // Tìm member theo id hoặc userId
    const member = await this.prisma.tripMember.findFirst({
      where: {
        tripId,
        OR: [{ id: memberId }, { userId: memberId }],
        status: TripMemberStatus.ACTIVE,
      },
    });

    if (!member) {
      throw new NotFoundException('Không tìm thấy thành viên hoạt động trong chuyến đi');
    }

    if (member.userId === userId) {
      throw new BadRequestException('Chủ chuyến đi không thể tự xóa chính mình');
    }

    await this.prisma.tripMember.update({
      where: { id: member.id },
      data: { status: TripMemberStatus.LEFT },
    });

    return { message: 'Đã xóa thành viên khỏi chuyến đi thành công' };
  }

  /**
   * Thành viên tự rời khỏi chuyến đi (Chủ trip không thể tự rời).
   */
  async leaveTrip(tripId: number, userId: number): Promise<{ message: string }> {
    const trip = await this.prisma.trip.findUnique({
      where: { id: tripId },
      select: { id: true, userId: true },
    });

    if (!trip) {
      throw new NotFoundException('Chuyến đi không tồn tại');
    }

    if (trip.userId === userId) {
      throw new ForbiddenException(
        'Chủ chuyến đi không thể tự rời chuyến đi. Vui lòng chuyển quyền hoặc xóa chuyến đi.',
      );
    }

    const member = await this.prisma.tripMember.findUnique({
      where: {
        tripId_userId: {
          tripId,
          userId,
        },
      },
    });

    if (!member || member.status !== TripMemberStatus.ACTIVE) {
      throw new NotFoundException('Bạn không phải thành viên hoạt động của chuyến đi này');
    }

    await this.prisma.tripMember.update({
      where: { id: member.id },
      data: { status: TripMemberStatus.LEFT },
    });

    return { message: 'Đã rời khỏi chuyến đi thành công' };
  }

  // ─── CORE TRIP LIFECYCLE (CRUD) ──────────────────────────────────────────

  /**
   * Lấy danh sách các chuyến đi của tôi (làm Owner hoặc Member), hỗ trợ filter & phân trang.
   * Dùng _count để tránh N+1 query.
   */
  async getMyTrips(userId: number, query: GetMyTripsQueryDto): Promise<TripSummaryResponseDto> {
    const page = query.page && query.page > 0 ? query.page : 1;
    const limit = query.limit && query.limit > 0 ? Math.min(query.limit, 50) : 10;
    const skip = (page - 1) * limit;

    const where: Prisma.TripWhereInput = {};

    if (query.status) {
      where.status = query.status;
    } else {
      where.status = { not: 'GENERATION_FAILED' };
    }

    if (query.role === TripRoleFilter.OWNER) {
      where.userId = userId;
    } else if (query.role === TripRoleFilter.MEMBER) {
      where.members = {
        some: { userId, status: TripMemberStatus.ACTIVE },
      };
    } else {
      // ALL: hoặc là owner hoặc là active member
      where.OR = [{ userId }, { members: { some: { userId, status: TripMemberStatus.ACTIVE } } }];
    }

    const [total, trips] = await Promise.all([
      this.prisma.trip.count({ where }),
      this.prisma.trip.findMany({
        where,
        skip,
        take: limit,
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          userId: true,
          title: true,
          description: true,
          startDate: true,
          endDate: true,
          status: true,
          visibility: true,
          estimatedBudget: true,
          numberOfPeople: true,
          freeAIEditLimit: true,
          usedAIEditCount: true,
          createdAt: true,
          updatedAt: true,
          user: {
            select: { id: true, fullName: true, avatarUrl: true },
          },
          _count: {
            select: {
              days: true,
              members: { where: { status: TripMemberStatus.ACTIVE } },
              places: true,
            },
          },
          places: {
            take: 1,
            where: { placeCache: { photos: { some: {} } } },
            select: {
              placeCache: {
                select: {
                  photos: {
                    take: 1,
                    orderBy: { isPrimary: 'desc' },
                    select: { url: true },
                  },
                },
              },
            },
          },
        },
      }),
    ]);

    const data: TripSummaryItemDto[] = trips.map((t) => {
      const coverPhoto = t.places?.[0]?.placeCache?.photos?.[0]?.url ?? null;

      return {
        id: t.id,
        title: t.title,
        description: t.description,
        startDate: t.startDate,
        endDate: t.endDate,
        status: t.status,
        visibility: t.visibility,
        estimatedBudget: t.estimatedBudget ? Number(t.estimatedBudget) : null,
        numberOfPeople: t.numberOfPeople,
        freeAIEditLimit: t.freeAIEditLimit,
        usedAIEditCount: t.usedAIEditCount,
        isOwner: t.userId === userId,
        owner: t.user,
        totalDays: t._count.days,
        totalPlaces: t._count.places,
        memberCount: t._count.members,
        coverPhoto,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
      };
    });

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  /**
   * Cập nhật thông tin cơ bản chuyến đi (chỉ dành cho Owner).
   */
  async updateTrip(tripId: number, userId: number, dto: UpdateTripDto) {
    const trip = await this.prisma.trip.findUnique({
      where: { id: tripId },
    });

    if (!trip) {
      throw new NotFoundException('Chuyến đi không tồn tại');
    }

    if (trip.userId !== userId) {
      throw new ForbiddenException('Chỉ chủ chuyến đi mới có quyền cập nhật thông tin chuyến đi');
    }

    const data: Prisma.TripUpdateInput = {};
    if (dto.title !== undefined) data.title = dto.title.trim();
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.numberOfPeople !== undefined) data.numberOfPeople = dto.numberOfPeople;
    if (dto.estimatedBudget !== undefined) data.estimatedBudget = dto.estimatedBudget;
    if (dto.visibility !== undefined) data.visibility = dto.visibility;
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.returnDepartureTime !== undefined) data.returnDepartureTime = dto.returnDepartureTime;

    let startDate: Date | undefined = trip.startDate ?? undefined;
    let endDate: Date | undefined = trip.endDate ?? undefined;

    if (dto.startDate !== undefined) {
      startDate = new Date(dto.startDate);
      data.startDate = startDate;
    }
    if (dto.endDate !== undefined) {
      endDate = new Date(dto.endDate);
      data.endDate = endDate;
    }

    if (startDate && endDate && endDate < startDate) {
      throw new BadRequestException('Ngày kết thúc không thể trước ngày bắt đầu');
    }

    return this.prisma.trip.update({
      where: { id: tripId },
      data,
    });
  }

  /**
   * Đánh dấu chuyến đi là COMPLETED (Chỉ dành cho Owner).
   */
  async completeTrip(tripId: number, userId: number) {
    const trip = await this.prisma.trip.findUnique({
      where: { id: tripId },
    });

    if (!trip) {
      throw new NotFoundException('Chuyến đi không tồn tại');
    }

    if (trip.userId !== userId) {
      throw new ForbiddenException('Chỉ chủ chuyến đi mới có quyền hoàn thành chuyến đi');
    }

    // Idempotent: Nếu đã hoàn thành trước đó, trả về luôn mà không thay đổi completedAt hay tạo tác vụ trùng
    if (trip.status === TripStatus.COMPLETED) {
      return trip;
    }

    if (trip.status === TripStatus.CANCELLED) {
      throw new BadRequestException('Không thể hoàn thành chuyến đi đã bị hủy');
    }

    // Chỉ cho phép chuyển từ trạng thái hợp lệ (như PLANNING, DRAFT) sang COMPLETED
    if (trip.status !== TripStatus.PLANNING && trip.status !== TripStatus.DRAFT) {
      throw new BadRequestException(
        `Không thể hoàn thành chuyến đi khi đang ở trạng thái "${trip.status}"`,
      );
    }

    // Lưu completedAt là thời điểm xác nhận; giữ nguyên ngày dự kiến
    return this.prisma.trip.update({
      where: { id: tripId },
      data: {
        status: TripStatus.COMPLETED,
        completedAt: new Date(),
      },
    });
  }

  /**
   * Xóa vĩnh viễn chuyến đi và dọn sạch các bảng liên đới (chỉ dành cho Owner).
   * Transaction all-or-nothing: Message -> Conversation -> TripPlace -> TripDay -> TripSuggestion/Invite/Member -> Trip.
   */
  async deleteTrip(tripId: number, userId: number) {
    const trip = await this.prisma.trip.findUnique({
      where: { id: tripId },
    });

    if (!trip) {
      throw new NotFoundException('Chuyến đi không tồn tại');
    }

    if (trip.userId !== userId) {
      throw new ForbiddenException('Chỉ chủ chuyến đi mới có quyền xóa chuyến đi');
    }

    if (trip.status === 'GENERATING') {
      throw new ConflictException(
        'Chuyến đi đang trong quá trình tạo bởi AI. Vui lòng đợi quá trình hoàn tất trước khi thao tác.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      // Tái kiểm tra trạng thái bên trong transaction để chống race condition
      const currentTrip = await tx.trip.findUnique({
        where: { id: tripId },
        select: { id: true, status: true },
      });
      if (!currentTrip || currentTrip.status === 'GENERATING') {
        throw new ConflictException(
          'Chuyến đi đang trong quá trình tạo bởi AI hoặc không thể xóa lúc này.',
        );
      }

      // 1. Dọn dẹp tin nhắn và hội thoại chat AI gắn với trip này
      await tx.message.deleteMany({
        where: { conversation: { tripId } },
      });
      await tx.conversation.deleteMany({ where: { tripId } });

      // 2. Bắt buộc xóa TripPlace trước vì quan hệ TripPlace.tripId không có onDelete: Cascade
      await tx.tripPlace.deleteMany({ where: { tripId } });
      await tx.tripDay.deleteMany({ where: { tripId } });

      // 3. Dọn dẹp các bảng cộng tác liên quan
      await tx.tripSuggestion.deleteMany({ where: { tripId } });
      await tx.tripInvite.deleteMany({ where: { tripId } });
      await tx.tripMember.deleteMany({ where: { tripId } });

      // 4. Xóa Trip chính thức (AIRecommendationLog, CommunityPost, TripQuotaLog tự động SetNull qua DB constraint)
      await tx.trip.delete({ where: { id: tripId } });

      return { success: true, message: 'Đã xóa chuyến đi thành công' };
    });
  }

  /**
   * Thêm một ngày mới vào cuối lịch trình (Chỉ dành cho Owner).
   */
  async addDay(tripId: number, userId: number, dto?: CreateTripDayDto) {
    const trip = await this.prisma.trip.findUnique({
      where: { id: tripId },
      include: {
        days: {
          orderBy: { dayNumber: 'desc' },
          take: 1,
        },
      },
    });

    if (!trip) {
      throw new NotFoundException('Chuyến đi không tồn tại');
    }

    if (trip.userId !== userId) {
      throw new ForbiddenException('Chỉ chủ chuyến đi mới có quyền thêm ngày vào lịch trình');
    }

    if (trip.status === TripStatus.COMPLETED || trip.status === TripStatus.CANCELLED) {
      throw new BadRequestException('Không thể chỉnh sửa chuyến đi đã hoàn thành hoặc đã hủy');
    }

    const lastDay = trip.days[0];
    const nextDayNumber = (lastDay?.dayNumber ?? 0) + 1;

    let targetDate: Date | null = null;
    if (dto?.date) {
      targetDate = new Date(dto.date);
    } else if (trip.startDate) {
      targetDate = new Date(trip.startDate.getTime() + (nextDayNumber - 1) * 24 * 60 * 60 * 1000);
    }

    return this.prisma.$transaction(async (tx) => {
      const newDay = await tx.tripDay.create({
        data: {
          tripId,
          dayNumber: nextDayNumber,
          title: dto?.title?.trim() || `Ngày ${nextDayNumber}`,
          date: targetDate,
          note: dto?.note ?? null,
        },
      });

      // Tự động kéo dài endDate nếu ngày mới vượt qua endDate hiện tại
      if (targetDate && (!trip.endDate || targetDate > trip.endDate)) {
        await tx.trip.update({
          where: { id: tripId },
          data: { endDate: targetDate },
        });
      }

      return newDay;
    });
  }

  /**
   * Xóa một ngày khỏi lịch trình và dồn các ngày phía sau lên (Chỉ dành cho Owner).
   */
  async deleteDay(tripId: number, dayId: number, userId: number) {
    const trip = await this.prisma.trip.findUnique({
      where: { id: tripId },
      include: {
        days: {
          orderBy: { dayNumber: 'asc' },
        },
      },
    });

    if (!trip) {
      throw new NotFoundException('Chuyến đi không tồn tại');
    }

    if (trip.userId !== userId) {
      throw new ForbiddenException('Chỉ chủ chuyến đi mới có quyền xóa ngày khỏi lịch trình');
    }

    if (trip.status === TripStatus.COMPLETED || trip.status === TripStatus.CANCELLED) {
      throw new BadRequestException('Không thể chỉnh sửa chuyến đi đã hoàn thành hoặc đã hủy');
    }

    if (trip.days.length <= 1) {
      throw new BadRequestException('Chuyến đi phải có ít nhất 1 ngày lịch trình');
    }

    const dayToDelete = trip.days.find((d) => d.id === dayId);
    if (!dayToDelete) {
      throw new NotFoundException('Không tìm thấy ngày này trong chuyến đi');
    }

    return this.prisma.$transaction(async (tx) => {
      // 1. Xóa các địa điểm thuộc ngày này
      await tx.tripPlace.deleteMany({ where: { tripDayId: dayId } });

      // 2. Xóa bản ghi ngày
      await tx.tripDay.delete({ where: { id: dayId } });

      // 3. Dồn các ngày sau lên theo thứ tự tăng dần để không xung đột @@unique([tripId, dayNumber])
      const subsequentDays = trip.days.filter((d) => d.dayNumber > dayToDelete.dayNumber);
      for (const day of subsequentDays) {
        await tx.tripDay.update({
          where: { id: day.id },
          data: { dayNumber: day.dayNumber - 1 },
        });
      }

      // 4. Rút ngắn endDate của chuyến đi nếu có startDate
      const remainingCount = trip.days.length - 1;
      if (trip.startDate && remainingCount > 0) {
        const newEndDate = new Date(
          trip.startDate.getTime() + (remainingCount - 1) * 24 * 60 * 60 * 1000,
        );
        await tx.trip.update({
          where: { id: tripId },
          data: { endDate: newEndDate },
        });
      }

      return { success: true, message: `Đã xóa ngày ${dayToDelete.dayNumber} thành công` };
    });
  }

  // ─── EXPENSES (Ghi chép chi tiêu thực tế) ─────────────────────────────────

  private async verifyTripAccess(tripId: number, userId: number) {
    const trip = await this.prisma.trip.findUnique({
      where: { id: tripId },
      select: {
        id: true,
        userId: true,
        members: {
          where: { userId, status: TripMemberStatus.ACTIVE },
          select: { id: true },
        },
      },
    });

    if (!trip) {
      throw new NotFoundException('Chuyến đi không tồn tại');
    }

    const isOwner = trip.userId === userId;
    const isMember = trip.members.length > 0;

    if (!isOwner && !isMember) {
      throw new ForbiddenException(
        'Bạn không có quyền truy cập hoặc ghi chi tiêu cho chuyến đi này',
      );
    }

    return trip;
  }

  async getExpenses(tripId: number, userId: number) {
    await this.verifyTripAccess(tripId, userId);

    const expenses = await this.prisma.tripExpense.findMany({
      where: { tripId },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      include: {
        payer: {
          select: { id: true, fullName: true, avatarUrl: true },
        },
      },
    });

    const categoryBreakdown: Record<string, number> = {
      FOOD: 0,
      TRANSPORT: 0,
      LODGING: 0,
      ACTIVITY: 0,
      SHOPPING: 0,
      OTHER: 0,
    };

    let totalSpent = 0;
    const formattedExpenses = expenses.map((e) => {
      const numAmount = Number(e.amount);
      totalSpent += numAmount;
      if (categoryBreakdown[e.category] !== undefined) {
        categoryBreakdown[e.category] += numAmount;
      } else {
        categoryBreakdown[e.category] = numAmount;
      }
      return {
        ...e,
        amount: numAmount,
      };
    });

    return {
      expenses: formattedExpenses,
      totalSpent,
      categoryBreakdown,
    };
  }

  async createExpense(tripId: number, userId: number, dto: CreateExpenseDto) {
    await this.verifyTripAccess(tripId, userId);

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { fullName: true },
    });

    const expense = await this.prisma.tripExpense.create({
      data: {
        tripId,
        payerId: userId,
        payerName: dto.payerName?.trim() || user?.fullName || 'Người tham gia',
        title: dto.title.trim(),
        amount: dto.amount,
        category: dto.category,
        date: dto.date ? new Date(dto.date) : new Date(),
        dayNumber: dto.dayNumber ?? null,
        note: dto.note?.trim() || null,
      },
      include: {
        payer: {
          select: { id: true, fullName: true, avatarUrl: true },
        },
      },
    });

    return {
      ...expense,
      amount: Number(expense.amount),
    };
  }

  async updateExpense(tripId: number, expenseId: number, userId: number, dto: UpdateExpenseDto) {
    await this.verifyTripAccess(tripId, userId);

    const expense = await this.prisma.tripExpense.findUnique({
      where: { id: expenseId },
    });

    if (!expense || expense.tripId !== tripId) {
      throw new NotFoundException('Khoản chi không tồn tại trong chuyến đi này');
    }

    const updated = await this.prisma.tripExpense.update({
      where: { id: expenseId },
      data: {
        title: dto.title !== undefined ? dto.title.trim() : undefined,
        amount: dto.amount !== undefined ? dto.amount : undefined,
        category: dto.category !== undefined ? dto.category : undefined,
        date: dto.date !== undefined ? (dto.date ? new Date(dto.date) : null) : undefined,
        dayNumber: dto.dayNumber !== undefined ? dto.dayNumber : undefined,
        note: dto.note !== undefined ? dto.note?.trim() || null : undefined,
        payerName: dto.payerName !== undefined ? dto.payerName?.trim() || null : undefined,
      },
      include: {
        payer: {
          select: { id: true, fullName: true, avatarUrl: true },
        },
      },
    });

    return {
      ...updated,
      amount: Number(updated.amount),
    };
  }

  async deleteExpense(tripId: number, expenseId: number, userId: number) {
    await this.verifyTripAccess(tripId, userId);

    const expense = await this.prisma.tripExpense.findUnique({
      where: { id: expenseId },
    });

    if (!expense || expense.tripId !== tripId) {
      throw new NotFoundException('Khoản chi không tồn tại trong chuyến đi này');
    }

    await this.prisma.tripExpense.delete({
      where: { id: expenseId },
    });

    return { success: true, message: 'Đã xóa khoản chi thành công' };
  }
}
