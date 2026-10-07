import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  ContentReportReason,
  ContentReportStatus,
  ContentTargetType,
  PhotoSource,
  PostStatus,
  Role,
} from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/jwt-payload.type';
import { AdminAuditService } from './admin-audit.service';
import { ContentModerationService } from './content-moderation.service';
import { ContentReportDecision, ModerationAction } from './dto/content-moderation.dto';

describe('ContentModerationService', () => {
  const admin: AuthenticatedUser = { id: 1, email: 'admin@example.com', role: Role.ADMIN };
  let service: ContentModerationService;
  let prisma: {
    contentReport: {
      create: jest.Mock;
      findUnique: jest.Mock;
      findMany: jest.Mock;
      groupBy: jest.Mock;
      updateMany: jest.Mock;
    };
    communityPost: {
      findUnique: jest.Mock;
      findMany: jest.Mock;
      update: jest.Mock;
      updateManyAndReturn: jest.Mock;
    };
    comment: {
      findUnique: jest.Mock;
      findMany: jest.Mock;
      delete: jest.Mock;
      count: jest.Mock;
    };
    placeReview: {
      findUnique: jest.Mock;
      findMany: jest.Mock;
      update: jest.Mock;
      updateManyAndReturn: jest.Mock;
    };
    placePhoto: {
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      findMany: jest.Mock;
      delete: jest.Mock;
      update: jest.Mock;
    };
    uploadAsset: { updateMany: jest.Mock };
    adminAuditLog: { findMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let audit: { record: jest.Mock };

  beforeEach(() => {
    prisma = {
      contentReport: {
        create: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        groupBy: jest.fn(),
        updateMany: jest.fn(),
      },
      communityPost: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
        updateManyAndReturn: jest.fn(),
      },
      comment: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        delete: jest.fn(),
        count: jest.fn(),
      },
      placeReview: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
        updateManyAndReturn: jest.fn(),
      },
      placePhoto: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        delete: jest.fn(),
        update: jest.fn(),
      },
      uploadAsset: { updateMany: jest.fn() },
      adminAuditLog: { findMany: jest.fn() },
      $transaction: jest.fn(async (callback: (tx: typeof prisma) => unknown) => callback(prisma)),
    };
    audit = { record: jest.fn().mockResolvedValue(undefined) };
    service = new ContentModerationService(
      prisma as unknown as PrismaService,
      audit as unknown as AdminAuditService,
    );
  });

  it('creates a pending report after validating the target owner', async () => {
    prisma.communityPost.findUnique.mockResolvedValue({ userId: 9, status: PostStatus.ACTIVE });
    prisma.contentReport.create.mockResolvedValue({
      id: 10,
      targetType: ContentTargetType.POST,
      targetId: 20,
      reason: ContentReportReason.SPAM,
      note: null,
      status: ContentReportStatus.PENDING,
      createdAt: new Date('2026-10-02T00:00:00.000Z'),
    });

    await service.createReport(2, {
      targetType: ContentTargetType.POST,
      targetId: 20,
      reason: ContentReportReason.SPAM,
    });

    expect(prisma.contentReport.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          reporterId: 2,
          targetType: ContentTargetType.POST,
          targetId: 20,
          reason: ContentReportReason.SPAM,
        }),
      }),
    );
  });

  it('rejects reporting content created by the reporter', async () => {
    prisma.communityPost.findUnique.mockResolvedValue({ userId: 2, status: PostStatus.ACTIVE });

    await expect(
      service.createReport(2, {
        targetType: ContentTargetType.POST,
        targetId: 20,
        reason: ContentReportReason.SPAM,
      }),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.contentReport.create).not.toHaveBeenCalled();
  });

  it('returns a paginated moderation queue grouped by target', async () => {
    const reportedAt = new Date('2026-10-02T00:00:00.000Z');
    prisma.contentReport.groupBy
      .mockResolvedValueOnce([{ targetType: ContentTargetType.POST, targetId: 20 }])
      .mockResolvedValueOnce([
        {
          targetType: ContentTargetType.POST,
          targetId: 20,
          _count: { _all: 2 },
          _max: { createdAt: reportedAt },
        },
      ]);
    prisma.contentReport.findMany.mockResolvedValue([
      {
        id: 11,
        targetType: ContentTargetType.POST,
        targetId: 20,
        reason: ContentReportReason.SPAM,
        note: null,
        status: ContentReportStatus.PENDING,
        createdAt: reportedAt,
        reporter: { id: 2, fullName: 'Reporter', email: 'reporter@example.com' },
      },
      {
        id: 10,
        targetType: ContentTargetType.POST,
        targetId: 20,
        reason: ContentReportReason.HARASSMENT,
        note: null,
        status: ContentReportStatus.PENDING,
        createdAt: new Date('2026-10-01T00:00:00.000Z'),
        reporter: { id: 3, fullName: 'Reporter 2', email: 'reporter2@example.com' },
      },
    ]);
    prisma.communityPost.findMany.mockResolvedValue([
      {
        id: 20,
        title: 'Reported post',
        content: 'Reported content',
        status: PostStatus.ACTIVE,
        user: { id: 9, fullName: 'Author', email: 'author@example.com' },
      },
    ]);
    prisma.comment.findMany.mockResolvedValue([]);
    prisma.placeReview.findMany.mockResolvedValue([]);
    prisma.placePhoto.findMany.mockResolvedValue([]);

    const result = await service.listReports({
      page: 1,
      limit: 20,
      status: ContentReportStatus.PENDING,
      sort: 'most_reported',
    });

    expect(result.meta).toEqual({ total: 1, page: 1, limit: 20, totalPages: 1 });
    expect(result.data[0]).toEqual(
      expect.objectContaining({
        targetType: ContentTargetType.POST,
        targetId: 20,
        reportCount: 2,
        reasons: [ContentReportReason.SPAM, ContentReportReason.HARASSMENT],
        latestReport: expect.objectContaining({ id: 11 }),
        target: expect.objectContaining({ id: 20, title: 'Reported post' }),
      }),
    );
  });

  it('hides a post and resolves all pending reports for that target atomically', async () => {
    prisma.contentReport.findUnique.mockResolvedValue({
      id: 10,
      targetType: ContentTargetType.POST,
      targetId: 20,
      status: ContentReportStatus.PENDING,
    });
    prisma.communityPost.findUnique.mockResolvedValue({ status: PostStatus.ACTIVE });
    prisma.contentReport.updateMany.mockResolvedValue({ count: 3 });

    const result = await service.resolveReport(admin, 10, {
      decision: ContentReportDecision.RESOLVED,
      moderationAction: ModerationAction.HIDE,
      resolutionNote: 'Confirmed spam',
    });

    expect(prisma.communityPost.update).toHaveBeenCalledWith({
      where: { id: 20 },
      data: { status: PostStatus.HIDDEN },
    });
    expect(prisma.contentReport.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          targetType: ContentTargetType.POST,
          targetId: 20,
          status: ContentReportStatus.PENDING,
        },
        data: expect.objectContaining({ status: ContentReportStatus.RESOLVED, resolvedById: 1 }),
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({
        action: 'CONTENT_REPORTS_RESOLVED',
        targetType: 'COMMUNITY_POST',
        targetId: 20,
      }),
    );
    expect(result.resolvedReportCount).toBe(3);
  });

  it('does not allow a dismissed report to modify its target', async () => {
    prisma.contentReport.findUnique.mockResolvedValue({
      id: 10,
      targetType: ContentTargetType.POST,
      targetId: 20,
      status: ContentReportStatus.PENDING,
    });

    await expect(
      service.resolveReport(admin, 10, {
        decision: ContentReportDecision.DISMISSED,
        moderationAction: ModerationAction.HIDE,
        resolutionNote: 'Not a violation',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.communityPost.update).not.toHaveBeenCalled();
  });

  it('deletes a comment tree, recalculates the post counter, and writes an audit log', async () => {
    prisma.comment.findUnique.mockResolvedValue({
      id: 30,
      postId: 20,
      userId: 9,
      parentCommentId: null,
      content: 'Violation',
    });
    prisma.comment.count.mockResolvedValue(4);

    await service.deleteComment(admin, 30, { reason: 'Harassment' });

    expect(prisma.comment.delete).toHaveBeenCalledWith({ where: { id: 30 } });
    expect(prisma.communityPost.update).toHaveBeenCalledWith({
      where: { id: 20 },
      data: { commentCount: 4 },
    });
    expect(audit.record).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({ action: 'COMMENT_DELETED', targetId: 30 }),
    );
  });

  it('requires a reason when an administrator deletes a place photo', async () => {
    prisma.placePhoto.findFirst.mockResolvedValue({
      id: 40,
      placeCacheId: 5,
      url: 'https://example.com/photo.jpg',
      source: PhotoSource.USER_UPLOAD,
      isPrimary: false,
      uploadedById: 9,
    });

    await expect(service.deletePlacePhoto(admin, 'google-1', 40)).rejects.toThrow(
      BadRequestException,
    );
    expect(prisma.placePhoto.delete).not.toHaveBeenCalled();
  });

  it('deletes a photo as admin, promotes a replacement primary, and records the action', async () => {
    prisma.placePhoto.findFirst
      .mockResolvedValueOnce({
        id: 40,
        placeCacheId: 5,
        url: 'https://example.com/photo.jpg',
        source: PhotoSource.USER_UPLOAD,
        isPrimary: true,
        uploadedById: 9,
      })
      .mockResolvedValueOnce({ id: 41 });

    await service.deletePlacePhoto(admin, 'google-1', 40, { reason: 'Copyright' });

    expect(prisma.placePhoto.delete).toHaveBeenCalledWith({ where: { id: 40 } });
    expect(prisma.placePhoto.update).toHaveBeenCalledWith({
      where: { id: 41 },
      data: { isPrimary: true },
    });
    expect(audit.record).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({ action: 'PLACE_PHOTO_DELETED', reason: 'Copyright' }),
    );
  });
});
