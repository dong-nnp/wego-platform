import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import {
  PostStatus,
  PostVisibility,
  TripStatus,
  UploadAssetStatus,
  UploadPurpose,
} from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { CommunityService } from './community.service';
import { CommunityPostSort } from './dto/list-community-posts-query.dto';

const now = new Date('2026-09-19T08:00:00.000Z');
const postRecord = () => ({
  id: 10,
  userId: 1,
  tripId: 5,
  title: 'Da Lat Tour',
  content: 'Four days in Da Lat',
  coverImage: null,
  visibility: PostVisibility.PUBLIC,
  status: PostStatus.ACTIVE,
  likeCount: 2,
  commentCount: 1,
  createdAt: now,
  updatedAt: now,
});
const author = { id: 1, fullName: 'Test User', avatarUrl: null };
const commentRecord = (id: number, parentCommentId: number | null) => ({
  id,
  postId: 10,
  userId: 1,
  parentCommentId,
  content: `Comment ${id}`,
  createdAt: new Date(now.getTime() + id),
  updatedAt: new Date(now.getTime() + id),
  user: author,
});

describe('CommunityService', () => {
  let service: CommunityService;
  let prisma: {
    communityPost: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      count: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    trip: { findFirst: jest.Mock };
    uploadAsset: { findFirst: jest.Mock; update: jest.Mock; updateMany: jest.Mock };
    like: { upsert: jest.Mock; deleteMany: jest.Mock; count: jest.Mock };
    comment: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
      count: jest.Mock;
      create: jest.Mock;
      delete: jest.Mock;
    };
    user: { findUnique: jest.Mock };
    $transaction: jest.Mock;
  };
  let notificationDispatcher: {
    dispatch: jest.Mock;
  };

  beforeEach(() => {
    notificationDispatcher = {
      dispatch: jest.fn().mockResolvedValue(null),
    };
    prisma = {
      communityPost: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      trip: { findFirst: jest.fn() },
      uploadAsset: {
        findFirst: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      like: { upsert: jest.fn(), deleteMany: jest.fn(), count: jest.fn() },
      comment: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        delete: jest.fn(),
      },
      user: {
        findUnique: jest.fn().mockResolvedValue({ fullName: 'Test User' }),
      },
      $transaction: jest.fn(async (input: unknown) => {
        if (Array.isArray(input)) {
          return Promise.all(input);
        }
        return (input as (tx: typeof prisma) => unknown)(prisma);
      }),
    };
    service = new CommunityService(
      prisma as unknown as PrismaService,
      notificationDispatcher as unknown as any,
    );
  });

  it('lists only active public posts using documented filters and popular sorting', async () => {
    prisma.communityPost.findMany.mockResolvedValue([{ ...postRecord(), user: author }]);
    prisma.communityPost.count.mockResolvedValue(1);

    await expect(
      service.listPosts({
        sort: CommunityPostSort.POPULAR,
        userId: 1,
        tripId: 5,
        limit: 10,
        offset: 0,
      }),
    ).resolves.toEqual({
      data: [{ ...postRecord(), user: author, isLiked: false }],
      total: 1,
    });
    expect(prisma.communityPost.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: PostStatus.ACTIVE,
          visibility: PostVisibility.PUBLIC,
          userId: 1,
          tripId: 5,
        },
        orderBy: [{ likeCount: 'desc' }, { createdAt: 'desc' }],
        take: 10,
        skip: 0,
      }),
    );
  });

  it('returns post detail with trip data and the authenticated like state', async () => {
    prisma.communityPost.findFirst.mockResolvedValue({
      ...postRecord(),
      user: author,
      trip: { id: 5, title: 'Trip', startDate: null, endDate: null, days: [] },
      likes: [{ id: 22 }],
    });

    await expect(service.getPost(10, 1)).resolves.toEqual(
      expect.objectContaining({ id: 10, isLiked: true, trip: expect.objectContaining({ id: 5 }) }),
    );
  });

  it('does not expose a post that is inaccessible to the caller', async () => {
    prisma.communityPost.findFirst.mockResolvedValue(null);
    await expect(service.getPost(10)).rejects.toThrow(NotFoundException);
  });

  it('creates a post only from an owned trip and attaches an owned POST_COVER asset', async () => {
    const coverImage = 'https://res.cloudinary.com/test/post.jpg';
    prisma.trip.findFirst.mockResolvedValue({ id: 5, status: TripStatus.COMPLETED });
    prisma.uploadAsset.findFirst.mockResolvedValue({ id: 44 });
    prisma.communityPost.create.mockResolvedValue({ ...postRecord(), coverImage });

    await expect(
      service.createPost(1, {
        tripId: 5,
        title: 'Da Lat Tour',
        content: 'Four days in Da Lat',
        coverImage,
        visibility: PostVisibility.PUBLIC,
      }),
    ).resolves.toEqual({ ...postRecord(), coverImage });
    expect(prisma.uploadAsset.findFirst).toHaveBeenCalledWith({
      where: {
        userId: 1,
        secureUrl: coverImage,
        purpose: UploadPurpose.POST_COVER,
        status: UploadAssetStatus.TEMPORARY,
      },
      select: { id: true },
    });
  });

  it('rejects a trip that is missing or not owned by the author', async () => {
    prisma.trip.findFirst.mockResolvedValue(null);
    await expect(
      service.createPost(1, {
        tripId: 99,
        content: 'Content',
        visibility: PostVisibility.PUBLIC,
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('rejects an unowned cover image', async () => {
    prisma.trip.findFirst.mockResolvedValue({ id: 5 });
    prisma.uploadAsset.findFirst.mockResolvedValue(null);
    await expect(
      service.createPost(1, {
        tripId: 5,
        content: 'Content',
        coverImage: 'https://res.cloudinary.com/other/post.jpg',
        visibility: PostVisibility.PUBLIC,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects empty updates and updates by a different user', async () => {
    await expect(service.updatePost(10, 1, {})).rejects.toThrow(BadRequestException);
    prisma.communityPost.findUnique.mockResolvedValue({
      userId: 2,
      status: PostStatus.ACTIVE,
      coverImage: null,
    });
    await expect(service.updatePost(10, 1, { title: 'Changed' })).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('likes idempotently and synchronizes the denormalized like count', async () => {
    prisma.communityPost.findFirst.mockResolvedValue({ id: 10 });
    prisma.like.upsert.mockResolvedValue({ id: 1 });
    prisma.like.count.mockResolvedValue(3);

    await expect(service.setLike(10, 1, true)).resolves.toEqual({
      isLiked: true,
      likeCount: 3,
    });
    expect(prisma.like.upsert).toHaveBeenCalledWith({
      where: { postId_userId: { postId: 10, userId: 1 } },
      create: { postId: 10, userId: 1 },
      update: {},
    });
    expect(prisma.communityPost.update).toHaveBeenCalledWith({
      where: { id: 10 },
      data: { likeCount: 3 },
    });
  });

  it('builds nested comment replies while paginating top-level comments', async () => {
    const root = commentRecord(1, null);
    const child = commentRecord(2, 1);
    const grandchild = commentRecord(3, 2);
    prisma.communityPost.findFirst.mockResolvedValue({ id: 10 });
    prisma.comment.findMany
      .mockResolvedValueOnce([root])
      .mockResolvedValueOnce([child, grandchild]);
    prisma.comment.count.mockResolvedValue(1);

    const result = await service.listComments(10, { limit: 20, offset: 0 });
    expect(result.total).toBe(1);
    expect(result.data[0].replies[0].replies[0].id).toBe(3);
  });

  it('rejects a reply whose parent belongs to another post', async () => {
    prisma.communityPost.findFirst.mockResolvedValue({ id: 10 });
    prisma.comment.findFirst.mockResolvedValue(null);

    await expect(
      service.createComment(10, 1, { content: 'Reply', parentCommentId: 99 }),
    ).rejects.toThrow(NotFoundException);
  });

  it('creates a comment and synchronizes the denormalized comment count', async () => {
    const comment = commentRecord(1, null);
    prisma.communityPost.findFirst.mockResolvedValue({ id: 10 });
    prisma.comment.create.mockResolvedValue(comment);
    prisma.comment.count.mockResolvedValue(4);

    await expect(service.createComment(10, 1, { content: 'Comment 1' })).resolves.toEqual({
      ...comment,
      replies: [],
    });
    expect(prisma.communityPost.update).toHaveBeenCalledWith({
      where: { id: 10 },
      data: { commentCount: 4 },
    });
  });

  it('does not allow one user to delete another user comment', async () => {
    prisma.comment.findFirst.mockResolvedValue({ userId: 2 });
    await expect(service.deleteComment(10, 1, 1)).rejects.toThrow(ForbiddenException);
    expect(prisma.comment.delete).not.toHaveBeenCalled();
  });
});
