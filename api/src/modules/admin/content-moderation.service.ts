import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ContentReportStatus,
  ContentTargetType,
  PostStatus,
  Prisma,
  ReviewStatus,
  Role,
  UploadAssetStatus,
} from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/jwt-payload.type';
import { AdminAuditService } from './admin-audit.service';
import {
  ChangeModeratedContentStatusDto,
  ContentReportDecision,
  CreateContentReportDto,
  DeletePlacePhotoDto,
  ListContentReportsQueryDto,
  ModerationAction,
  ModerationReasonDto,
  ResolveContentReportDto,
} from './dto/content-moderation.dto';

const actorSelect = { id: true, fullName: true, email: true } as const;

@Injectable()
export class ContentModerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
  ) {}

  async createReport(reporterId: number, dto: CreateContentReportDto) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const ownerId = await this.getTargetOwner(tx, dto.targetType, dto.targetId);
        if (ownerId === reporterId) {
          throw new ForbiddenException('You cannot report content that you created');
        }

        return tx.contentReport.create({
          data: {
            reporterId,
            targetType: dto.targetType,
            targetId: dto.targetId,
            reason: dto.reason,
            note: dto.note || null,
          },
          select: {
            id: true,
            targetType: true,
            targetId: true,
            reason: true,
            note: true,
            status: true,
            createdAt: true,
          },
        });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('You already submitted this report');
      }
      throw error;
    }
  }

  async listReports(query: ListContentReportsQueryDto) {
    const createdAt = this.dateRange(query.from, query.to);
    const where: Prisma.ContentReportWhereInput = {
      status: query.status,
      targetType: query.targetType,
      reason: query.reason,
      createdAt,
    };

    const allGroups = await this.prisma.contentReport.groupBy({
      by: ['targetType', 'targetId'],
      where,
    });
    const orderBy =
      query.sort === 'newest'
        ? [{ _max: { createdAt: 'desc' as const } }]
        : query.sort === 'oldest'
          ? [{ _max: { createdAt: 'asc' as const } }]
          : [{ _count: { targetId: 'desc' as const } }, { _max: { createdAt: 'desc' as const } }];
    const groups = await this.prisma.contentReport.groupBy({
      by: ['targetType', 'targetId'],
      where,
      _count: { _all: true },
      _max: { createdAt: true },
      orderBy,
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    });

    const groupConditions = groups.map((group) => ({
      targetType: group.targetType,
      targetId: group.targetId,
    }));
    const reports = groupConditions.length
      ? await this.prisma.contentReport.findMany({
          where: { ...where, OR: groupConditions },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: {
            id: true,
            targetType: true,
            targetId: true,
            reason: true,
            note: true,
            status: true,
            createdAt: true,
            reporter: { select: actorSelect },
          },
        })
      : [];
    const targets = await this.loadTargetSummaries(groupConditions);

    return {
      data: groups.map((group) => {
        const related = reports.filter(
          (report) => report.targetType === group.targetType && report.targetId === group.targetId,
        );
        return {
          targetType: group.targetType,
          targetId: group.targetId,
          target: targets.get(this.targetKey(group.targetType, group.targetId)) ?? null,
          reportCount: group._count._all,
          reasons: [...new Set(related.map((report) => report.reason))],
          latestReport: related[0] ?? null,
          latestReportedAt: group._max.createdAt,
        };
      }),
      meta: {
        total: allGroups.length,
        page: query.page,
        limit: query.limit,
        totalPages: Math.ceil(allGroups.length / query.limit),
      },
    };
  }

  async getReport(reportId: number) {
    const report = await this.prisma.contentReport.findUnique({
      where: { id: reportId },
      select: {
        id: true,
        reporterId: true,
        targetType: true,
        targetId: true,
        reason: true,
        note: true,
        status: true,
        resolutionNote: true,
        resolvedAt: true,
        createdAt: true,
        updatedAt: true,
        reporter: { select: actorSelect },
        resolvedBy: { select: actorSelect },
      },
    });
    if (!report) throw new NotFoundException('Content report not found');

    const [relatedReports, target, history] = await Promise.all([
      this.prisma.contentReport.findMany({
        where: { targetType: report.targetType, targetId: report.targetId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: {
          id: true,
          reason: true,
          note: true,
          status: true,
          resolutionNote: true,
          resolvedAt: true,
          createdAt: true,
          reporter: { select: actorSelect },
          resolvedBy: { select: actorSelect },
        },
      }),
      this.getTargetDetail(report.targetType, report.targetId),
      this.prisma.adminAuditLog.findMany({
        where: {
          targetType: this.auditTargetType(report.targetType),
          targetId: String(report.targetId),
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: {
          id: true,
          action: true,
          reason: true,
          beforeData: true,
          afterData: true,
          createdAt: true,
          admin: { select: actorSelect },
        },
      }),
    ]);

    return { report, target, relatedReports, moderationHistory: history };
  }

  async resolveReport(admin: AuthenticatedUser, reportId: number, dto: ResolveContentReportDto) {
    return this.prisma.$transaction(async (tx) => {
      const report = await tx.contentReport.findUnique({
        where: { id: reportId },
        select: { id: true, targetType: true, targetId: true, status: true },
      });
      if (!report) throw new NotFoundException('Content report not found');
      if (report.status !== ContentReportStatus.PENDING) {
        throw new ConflictException('Content report has already been processed');
      }
      this.validateResolution(report.targetType, dto);

      const targetBefore = await this.applyModerationAction(
        tx,
        report.targetType,
        report.targetId,
        dto.moderationAction,
      );
      const resolvedAt = new Date();
      const status =
        dto.decision === ContentReportDecision.RESOLVED
          ? ContentReportStatus.RESOLVED
          : ContentReportStatus.DISMISSED;
      const resolved = await tx.contentReport.updateMany({
        where: {
          targetType: report.targetType,
          targetId: report.targetId,
          status: ContentReportStatus.PENDING,
        },
        data: {
          status,
          resolvedById: admin.id,
          resolutionNote: dto.resolutionNote,
          resolvedAt,
        },
      });
      if (resolved.count === 0) {
        throw new ConflictException('Content reports changed concurrently');
      }

      await this.audit.record(tx, {
        adminId: admin.id,
        action: 'CONTENT_REPORTS_RESOLVED',
        targetType: this.auditTargetType(report.targetType),
        targetId: report.targetId,
        reason: dto.resolutionNote,
        beforeData: {
          reportStatus: ContentReportStatus.PENDING,
          target: targetBefore ?? null,
        },
        afterData: {
          reportStatus: status,
          decision: dto.decision,
          moderationAction: dto.moderationAction,
          resolvedReportCount: resolved.count,
        },
      });

      return {
        targetType: report.targetType,
        targetId: report.targetId,
        status,
        moderationAction: dto.moderationAction,
        resolvedReportCount: resolved.count,
        resolvedAt,
      };
    });
  }

  async changePostStatus(
    admin: AuthenticatedUser,
    postId: number,
    dto: ChangeModeratedContentStatusDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.communityPost.findUnique({
        where: { id: postId },
        select: { id: true, status: true },
      });
      if (!current) throw new NotFoundException('Community post not found');
      if (current.status === PostStatus.DELETED) {
        throw new ConflictException('Deleted posts cannot be restored');
      }
      if (current.status === dto.status) {
        throw new ConflictException(`Community post is already ${dto.status}`);
      }

      const [updated] = await tx.communityPost.updateManyAndReturn({
        where: { id: postId, status: current.status },
        data: { status: dto.status },
        select: { id: true, status: true, updatedAt: true },
      });
      if (!updated) throw new ConflictException('Community post status changed concurrently');
      await this.audit.record(tx, {
        adminId: admin.id,
        action: 'COMMUNITY_POST_STATUS_CHANGED',
        targetType: 'COMMUNITY_POST',
        targetId: postId,
        reason: dto.reason,
        beforeData: { status: current.status },
        afterData: { status: updated.status },
      });
      return updated;
    });
  }

  async changeReviewStatus(
    admin: AuthenticatedUser,
    reviewId: number,
    dto: ChangeModeratedContentStatusDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.placeReview.findUnique({
        where: { id: reviewId },
        select: { id: true, status: true },
      });
      if (!current) throw new NotFoundException('Review not found');
      if (current.status === ReviewStatus.DELETED) {
        throw new ConflictException('Deleted reviews cannot be restored');
      }
      if (current.status === dto.status) {
        throw new ConflictException(`Review is already ${dto.status}`);
      }

      const [updated] = await tx.placeReview.updateManyAndReturn({
        where: { id: reviewId, status: current.status },
        data: { status: dto.status as ReviewStatus },
        select: { id: true, status: true, updatedAt: true },
      });
      if (!updated) throw new ConflictException('Review status changed concurrently');
      await this.audit.record(tx, {
        adminId: admin.id,
        action: 'PLACE_REVIEW_STATUS_CHANGED',
        targetType: 'PLACE_REVIEW',
        targetId: reviewId,
        reason: dto.reason,
        beforeData: { status: current.status },
        afterData: { status: updated.status },
      });
      return updated;
    });
  }

  async deleteComment(
    admin: AuthenticatedUser,
    commentId: number,
    dto: ModerationReasonDto,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const comment = await tx.comment.findUnique({
        where: { id: commentId },
        select: { id: true, postId: true, userId: true, parentCommentId: true, content: true },
      });
      if (!comment) throw new NotFoundException('Comment not found');

      await tx.comment.delete({ where: { id: commentId } });
      const commentCount = await tx.comment.count({ where: { postId: comment.postId } });
      await tx.communityPost.update({
        where: { id: comment.postId },
        data: { commentCount },
      });
      await this.audit.record(tx, {
        adminId: admin.id,
        action: 'COMMENT_DELETED',
        targetType: 'COMMENT',
        targetId: commentId,
        reason: dto.reason,
        beforeData: comment,
        afterData: { deleted: true, postId: comment.postId, commentCount },
      });
    });
  }

  async deletePlacePhoto(
    actor: AuthenticatedUser,
    googlePlaceId: string,
    photoId: number,
    dto?: DeletePlacePhotoDto,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const photo = await tx.placePhoto.findFirst({
        where: { id: photoId, placeCache: { googlePlaceId } },
        select: {
          id: true,
          placeCacheId: true,
          url: true,
          source: true,
          isPrimary: true,
          uploadedById: true,
        },
      });
      if (!photo) throw new NotFoundException('Place photo not found');

      const isAdmin = actor.role === Role.ADMIN;
      if (!isAdmin && photo.uploadedById !== actor.id) {
        throw new ForbiddenException('You can only delete your own place photo');
      }
      if (isAdmin && !dto?.reason) {
        throw new BadRequestException('reason is required when an administrator deletes a photo');
      }

      await tx.placePhoto.delete({ where: { id: photoId } });
      await this.orphanPhotoUpload(tx, photo.uploadedById, photo.url);
      if (photo.isPrimary) {
        const replacement = await tx.placePhoto.findFirst({
          where: { placeCacheId: photo.placeCacheId },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          select: { id: true },
        });
        if (replacement) {
          await tx.placePhoto.update({
            where: { id: replacement.id },
            data: { isPrimary: true },
          });
        }
      }

      if (isAdmin) {
        await this.audit.record(tx, {
          adminId: actor.id,
          action: 'PLACE_PHOTO_DELETED',
          targetType: 'PLACE_PHOTO',
          targetId: photoId,
          reason: dto!.reason!,
          beforeData: photo,
          afterData: { deleted: true, placeCacheId: photo.placeCacheId },
        });
      }
    });
  }

  private async getTargetOwner(
    tx: Prisma.TransactionClient,
    targetType: ContentTargetType,
    targetId: number,
  ) {
    switch (targetType) {
      case ContentTargetType.POST: {
        const target = await tx.communityPost.findUnique({
          where: { id: targetId },
          select: { userId: true, status: true },
        });
        if (!target || target.status === PostStatus.DELETED) {
          throw new NotFoundException('Community post not found');
        }
        return target.userId;
      }
      case ContentTargetType.COMMENT: {
        const target = await tx.comment.findUnique({
          where: { id: targetId },
          select: { userId: true },
        });
        if (!target) throw new NotFoundException('Comment not found');
        return target.userId;
      }
      case ContentTargetType.REVIEW: {
        const target = await tx.placeReview.findUnique({
          where: { id: targetId },
          select: { userId: true, status: true },
        });
        if (!target || target.status === ReviewStatus.DELETED) {
          throw new NotFoundException('Review not found');
        }
        return target.userId;
      }
      case ContentTargetType.PLACE_PHOTO: {
        const target = await tx.placePhoto.findUnique({
          where: { id: targetId },
          select: { uploadedById: true },
        });
        if (!target) throw new NotFoundException('Place photo not found');
        return target.uploadedById;
      }
    }
  }

  private validateResolution(targetType: ContentTargetType, dto: ResolveContentReportDto): void {
    if (
      dto.decision === ContentReportDecision.DISMISSED &&
      dto.moderationAction !== ModerationAction.NONE
    ) {
      throw new BadRequestException('Dismissed reports cannot modify the target');
    }
    const allowed =
      targetType === ContentTargetType.POST || targetType === ContentTargetType.REVIEW
        ? [ModerationAction.HIDE, ModerationAction.NONE]
        : [ModerationAction.DELETE, ModerationAction.NONE];
    if (!allowed.includes(dto.moderationAction)) {
      throw new BadRequestException(`${dto.moderationAction} is not valid for ${targetType}`);
    }
  }

  private async applyModerationAction(
    tx: Prisma.TransactionClient,
    targetType: ContentTargetType,
    targetId: number,
    action: ModerationAction,
  ): Promise<Prisma.InputJsonValue | undefined> {
    if (action === ModerationAction.NONE) return undefined;

    if (targetType === ContentTargetType.POST) {
      const target = await tx.communityPost.findUnique({
        where: { id: targetId },
        select: { status: true },
      });
      if (!target || target.status === PostStatus.DELETED) {
        throw new NotFoundException('Community post not found');
      }
      await tx.communityPost.update({
        where: { id: targetId },
        data: { status: PostStatus.HIDDEN },
      });
      return { status: target.status };
    }
    if (targetType === ContentTargetType.REVIEW) {
      const target = await tx.placeReview.findUnique({
        where: { id: targetId },
        select: { status: true },
      });
      if (!target || target.status === ReviewStatus.DELETED) {
        throw new NotFoundException('Review not found');
      }
      await tx.placeReview.update({
        where: { id: targetId },
        data: { status: ReviewStatus.HIDDEN },
      });
      return { status: target.status };
    }
    if (targetType === ContentTargetType.COMMENT) {
      const target = await tx.comment.findUnique({
        where: { id: targetId },
        select: { postId: true, userId: true, parentCommentId: true },
      });
      if (!target) throw new NotFoundException('Comment not found');
      await tx.comment.delete({ where: { id: targetId } });
      const commentCount = await tx.comment.count({ where: { postId: target.postId } });
      await tx.communityPost.update({
        where: { id: target.postId },
        data: { commentCount },
      });
      return { ...target, commentCount };
    }

    const target = await tx.placePhoto.findUnique({
      where: { id: targetId },
      select: { placeCacheId: true, uploadedById: true, source: true, isPrimary: true, url: true },
    });
    if (!target) throw new NotFoundException('Place photo not found');
    await tx.placePhoto.delete({ where: { id: targetId } });
    await this.orphanPhotoUpload(tx, target.uploadedById, target.url);
    if (target.isPrimary) {
      const replacement = await tx.placePhoto.findFirst({
        where: { placeCacheId: target.placeCacheId },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: { id: true },
      });
      if (replacement) {
        await tx.placePhoto.update({
          where: { id: replacement.id },
          data: { isPrimary: true },
        });
      }
    }
    return target;
  }

  private async orphanPhotoUpload(
    tx: Prisma.TransactionClient,
    uploadedById: number | null,
    url: string,
  ): Promise<void> {
    if (uploadedById === null) return;
    await tx.uploadAsset.updateMany({
      where: {
        userId: uploadedById,
        secureUrl: url,
        status: UploadAssetStatus.ATTACHED,
      },
      data: { status: UploadAssetStatus.ORPHANED, attachedAt: null },
    });
  }

  private async loadTargetSummaries(
    groups: Array<{ targetType: ContentTargetType; targetId: number }>,
  ): Promise<Map<string, unknown>> {
    const ids = (type: ContentTargetType) =>
      groups.filter((group) => group.targetType === type).map((group) => group.targetId);
    const [posts, comments, reviews, photos] = await Promise.all([
      this.prisma.communityPost.findMany({
        where: { id: { in: ids(ContentTargetType.POST) } },
        select: {
          id: true,
          title: true,
          content: true,
          status: true,
          user: { select: actorSelect },
        },
      }),
      this.prisma.comment.findMany({
        where: { id: { in: ids(ContentTargetType.COMMENT) } },
        select: {
          id: true,
          content: true,
          user: { select: actorSelect },
          post: { select: { id: true, title: true } },
        },
      }),
      this.prisma.placeReview.findMany({
        where: { id: { in: ids(ContentTargetType.REVIEW) } },
        select: {
          id: true,
          rating: true,
          comment: true,
          status: true,
          user: { select: actorSelect },
          placeCache: { select: { id: true, googlePlaceId: true, name: true } },
        },
      }),
      this.prisma.placePhoto.findMany({
        where: { id: { in: ids(ContentTargetType.PLACE_PHOTO) } },
        select: {
          id: true,
          url: true,
          source: true,
          uploadedBy: { select: actorSelect },
          placeCache: { select: { id: true, googlePlaceId: true, name: true } },
        },
      }),
    ]);
    const result = new Map<string, unknown>();
    for (const post of posts) {
      result.set(this.targetKey(ContentTargetType.POST, post.id), {
        ...post,
        content: this.excerpt(post.content),
      });
    }
    for (const comment of comments) {
      result.set(this.targetKey(ContentTargetType.COMMENT, comment.id), {
        ...comment,
        content: this.excerpt(comment.content),
        status: 'ACTIVE',
      });
    }
    for (const review of reviews) {
      result.set(this.targetKey(ContentTargetType.REVIEW, review.id), {
        ...review,
        rating: review.rating.toNumber(),
        comment: review.comment ? this.excerpt(review.comment) : null,
      });
    }
    for (const photo of photos) {
      result.set(this.targetKey(ContentTargetType.PLACE_PHOTO, photo.id), {
        ...photo,
        status: 'ACTIVE',
      });
    }
    return result;
  }

  private async getTargetDetail(targetType: ContentTargetType, targetId: number) {
    switch (targetType) {
      case ContentTargetType.POST:
        return this.prisma.communityPost.findUnique({
          where: { id: targetId },
          include: { user: { select: actorSelect } },
        });
      case ContentTargetType.COMMENT:
        return this.prisma.comment.findUnique({
          where: { id: targetId },
          include: {
            user: { select: actorSelect },
            post: { select: { id: true, title: true, status: true } },
          },
        });
      case ContentTargetType.REVIEW: {
        const review = await this.prisma.placeReview.findUnique({
          where: { id: targetId },
          include: {
            user: { select: actorSelect },
            placeCache: { select: { id: true, googlePlaceId: true, name: true } },
            photos: true,
          },
        });
        return review ? { ...review, rating: review.rating.toNumber() } : null;
      }
      case ContentTargetType.PLACE_PHOTO:
        return this.prisma.placePhoto.findUnique({
          where: { id: targetId },
          include: {
            uploadedBy: { select: actorSelect },
            placeCache: { select: { id: true, googlePlaceId: true, name: true } },
          },
        });
    }
  }

  private auditTargetType(type: ContentTargetType): string {
    switch (type) {
      case ContentTargetType.POST:
        return 'COMMUNITY_POST';
      case ContentTargetType.COMMENT:
        return 'COMMENT';
      case ContentTargetType.REVIEW:
        return 'PLACE_REVIEW';
      case ContentTargetType.PLACE_PHOTO:
        return 'PLACE_PHOTO';
    }
  }

  private targetKey(type: ContentTargetType, id: number): string {
    return `${type}:${id}`;
  }

  private excerpt(value: string): string {
    return value.length <= 300 ? value : `${value.slice(0, 297)}...`;
  }

  private dateRange(from?: string, to?: string): Prisma.DateTimeFilter | undefined {
    if (!from && !to) return undefined;
    if (from && to && new Date(from) > new Date(to)) {
      throw new BadRequestException('from must be before or equal to to');
    }
    return {
      gte: from ? new Date(from) : undefined,
      lte: to ? new Date(to) : undefined,
    };
  }
}
