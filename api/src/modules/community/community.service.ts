import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  PostStatus,
  PostVisibility,
  Prisma,
  TripStatus,
  UploadAssetStatus,
  UploadPurpose,
} from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import {
  CommentListResponseDto,
  CommentResponseDto,
  CommunityPostDetailResponseDto,
  CommunityPostListResponseDto,
  CommunityPostResponseDto,
  CommunityPostSummaryResponseDto,
  LikeResponseDto,
} from './dto/community-response.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import { CreateCommunityPostDto } from './dto/create-community-post.dto';
import { ListCommentsQueryDto } from './dto/list-comments-query.dto';
import {
  CommunityPostSort,
  ListCommunityPostsQueryDto,
} from './dto/list-community-posts-query.dto';
import { UpdateCommunityPostDto } from './dto/update-community-post.dto';

const postFieldsSelect = Prisma.validator<Prisma.CommunityPostSelect>()({
  id: true,
  userId: true,
  tripId: true,
  title: true,
  content: true,
  coverImage: true,
  visibility: true,
  status: true,
  likeCount: true,
  commentCount: true,
  createdAt: true,
  updatedAt: true,
});

const postSummarySelect = Prisma.validator<Prisma.CommunityPostSelect>()({
  ...postFieldsSelect,
  user: { select: { id: true, fullName: true, avatarUrl: true } },
  trip: {
    select: {
      id: true,
      title: true,
      startDate: true,
      endDate: true,
      estimatedCost: true,
      _count: { select: { days: true } },
    },
  },
});

const commentSelect = Prisma.validator<Prisma.CommentSelect>()({
  id: true,
  postId: true,
  userId: true,
  parentCommentId: true,
  content: true,
  createdAt: true,
  updatedAt: true,
  user: { select: { id: true, fullName: true, avatarUrl: true } },
});

type PostSummaryRecord = Prisma.CommunityPostGetPayload<{ select: typeof postSummarySelect }>;
type CommentRecord = Prisma.CommentGetPayload<{ select: typeof commentSelect }>;

@Injectable()
export class CommunityService {
  constructor(private readonly prisma: PrismaService) {}

  async listPosts(query: ListCommunityPostsQueryDto): Promise<CommunityPostListResponseDto> {
    const where: Prisma.CommunityPostWhereInput = {
      status: PostStatus.ACTIVE,
      visibility: PostVisibility.PUBLIC,
      ...(query.userId === undefined ? {} : { userId: query.userId }),
      ...(query.tripId === undefined ? {} : { tripId: query.tripId }),
    };
    const orderBy: Prisma.CommunityPostOrderByWithRelationInput[] =
      query.sort === CommunityPostSort.POPULAR
        ? [{ likeCount: 'desc' }, { createdAt: 'desc' }]
        : [{ createdAt: 'desc' }];

    const skip =
      query.page !== undefined ? (query.page - 1) * query.limit : (query.offset ?? 0);

    const [posts, total] = await this.prisma.$transaction([
      this.prisma.communityPost.findMany({
        where,
        orderBy,
        take: query.limit,
        skip,
        select: postSummarySelect,
      }),
      this.prisma.communityPost.count({ where }),
    ]);

    return {
      data: posts.map((post) => this.toSummaryResponse(post, false)),
      total,
    };
  }

  async getPost(id: number, viewerId?: number): Promise<CommunityPostDetailResponseDto> {
    const post = await this.prisma.communityPost.findFirst({
      where: {
        id,
        status: PostStatus.ACTIVE,
        OR: [
          { visibility: PostVisibility.PUBLIC },
          ...(viewerId === undefined ? [] : [{ userId: viewerId }]),
        ],
      },
      select: {
        ...postSummarySelect,
        trip: {
          select: {
            id: true,
            title: true,
            description: true,
            startDate: true,
            endDate: true,
            estimatedCost: true,
            numberOfPeople: true,
            _count: { select: { days: true } },
            days: {
              orderBy: { dayNumber: 'asc' },
              include: {
                places: {
                  orderBy: { orderIndex: 'asc' },
                  include: {
                    placeCache: {
                      include: { photos: true },
                    },
                  },
                },
              },
            },
          },
        },
        likes: {
          where: { userId: viewerId ?? -1 },
          select: { id: true },
          take: 1,
        },
      },
    });
    if (!post) {
      throw new NotFoundException('Community post not found');
    }

    return {
      ...this.toSummaryResponse(post, post.likes.length > 0),
      trip: post.trip
        ? {
            ...post.trip,
            days: (post.trip as any).days?.map((day: any) => ({
              ...day,
              places: day.places?.map((place: any) => ({
                ...place,
                placeCache: place.placeCache
                  ? {
                      ...place.placeCache,
                      photos: (place.placeCache.photos || [])
                        .sort((a: any, b: any) => {
                          const priority: Record<string, number> = { USER_UPLOAD: 0, OWNER_UPLOAD: 1, SEED_WIKIMEDIA: 2, SEED_UNSPLASH: 3 };
                          return (priority[a.source] ?? 99) - (priority[b.source] ?? 99);
                        })
                        .slice(0, 3)
                        .map((p: any) => ({
                          id: p.id,
                          photoUrl: p.url,
                          source: p.source,
                          isPrimary: p.isPrimary,
                          isIllustrative: p.isIllustrative,
                        })),
                    }
                  : null,
              })),
            })),
          }
        : null,
    };
  }

  async createPost(userId: number, dto: CreateCommunityPostDto): Promise<CommunityPostResponseDto> {
    return this.prisma.$transaction(async (tx) => {
      const trip = await tx.trip.findFirst({
        where: { id: dto.tripId, userId },
        select: { id: true, status: true },
      });
      if (!trip) {
        throw new NotFoundException('Trip not found');
      }

      if (trip.status !== TripStatus.COMPLETED) {
        throw new BadRequestException('Chỉ có thể chia sẻ lên cộng đồng những chuyến đi đã hoàn thành (COMPLETED)');
      }

      if (dto.coverImage) {
        await this.attachOwnedCover(tx, userId, dto.coverImage);
      }

      return tx.communityPost.create({
        data: {
          userId,
          tripId: dto.tripId,
          title: dto.title ?? null,
          content: dto.content,
          coverImage: dto.coverImage ?? null,
          visibility: dto.visibility,
        },
        select: postFieldsSelect,
      });
    });
  }

  async updatePost(
    id: number,
    userId: number,
    dto: UpdateCommunityPostDto,
  ): Promise<CommunityPostResponseDto> {
    if (Object.keys(dto).length === 0) {
      throw new BadRequestException('At least one post field must be provided');
    }

    return this.prisma.$transaction(async (tx) => {
      const current = await tx.communityPost.findUnique({
        where: { id },
        select: { userId: true, status: true, coverImage: true },
      });
      this.assertOwnedPost(current, userId);

      if (dto.coverImage !== undefined && dto.coverImage !== current.coverImage) {
        await this.attachOwnedCover(tx, userId, dto.coverImage);
      }

      const updated = await tx.communityPost.update({
        where: { id },
        data: {
          ...(dto.title === undefined ? {} : { title: dto.title }),
          ...(dto.content === undefined ? {} : { content: dto.content }),
          ...(dto.coverImage === undefined ? {} : { coverImage: dto.coverImage }),
          ...(dto.visibility === undefined ? {} : { visibility: dto.visibility }),
        },
        select: postFieldsSelect,
      });

      if (
        current.coverImage &&
        dto.coverImage !== undefined &&
        dto.coverImage !== current.coverImage
      ) {
        await this.orphanCover(tx, userId, current.coverImage);
      }

      return updated;
    });
  }

  async deletePost(id: number, userId: number): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const current = await tx.communityPost.findUnique({
        where: { id },
        select: { userId: true, status: true, coverImage: true },
      });
      this.assertOwnedPost(current, userId);

      await tx.communityPost.update({
        where: { id },
        data: { status: PostStatus.DELETED },
      });
      if (current.coverImage) {
        await this.orphanCover(tx, userId, current.coverImage);
      }
    });
  }

  async setLike(postId: number, userId: number, isLiked: boolean): Promise<LikeResponseDto> {
    return this.prisma.$transaction(async (tx) => {
      await this.assertAccessiblePost(tx, postId, userId);

      if (isLiked) {
        await tx.like.upsert({
          where: { postId_userId: { postId, userId } },
          create: { postId, userId },
          update: {},
        });
      } else {
        await tx.like.deleteMany({ where: { postId, userId } });
      }

      const likeCount = await tx.like.count({ where: { postId } });
      await tx.communityPost.update({ where: { id: postId }, data: { likeCount } });

      return { isLiked, likeCount };
    });
  }

  async listComments(postId: number, query: ListCommentsQueryDto): Promise<CommentListResponseDto> {
    await this.assertPublicPost(postId);

    const skip =
      query.page !== undefined ? (query.page - 1) * query.limit : (query.offset ?? 0);

    const [roots, replies, total] = await this.prisma.$transaction([
      this.prisma.comment.findMany({
        where: { postId, parentCommentId: null },
        orderBy: { createdAt: 'asc' },
        take: query.limit,
        skip,
        select: commentSelect,
      }),
      this.prisma.comment.findMany({
        where: { postId, parentCommentId: { not: null } },
        orderBy: { createdAt: 'asc' },
        select: commentSelect,
      }),
      this.prisma.comment.count({ where: { postId, parentCommentId: null } }),
    ]);

    return { data: this.buildCommentTrees(roots, replies), total };
  }

  async createComment(
    postId: number,
    userId: number,
    dto: CreateCommentDto,
  ): Promise<CommentResponseDto> {
    return this.prisma.$transaction(async (tx) => {
      await this.assertAccessiblePost(tx, postId, userId);
      if (dto.parentCommentId !== undefined && dto.parentCommentId !== null) {
        const parent = await tx.comment.findFirst({
          where: { id: dto.parentCommentId, postId },
          select: { id: true },
        });
        if (!parent) {
          throw new NotFoundException('Parent comment not found');
        }
      }

      const comment = await tx.comment.create({
        data: {
          postId,
          userId,
          parentCommentId: dto.parentCommentId ?? null,
          content: dto.content,
        },
        select: commentSelect,
      });
      const commentCount = await tx.comment.count({ where: { postId } });
      await tx.communityPost.update({ where: { id: postId }, data: { commentCount } });

      return this.toCommentResponse(comment);
    });
  }

  async deleteComment(postId: number, commentId: number, userId: number): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const comment = await tx.comment.findFirst({
        where: { id: commentId, postId },
        select: { userId: true },
      });
      if (!comment) {
        throw new NotFoundException('Comment not found');
      }
      if (comment.userId !== userId) {
        throw new ForbiddenException('You can only delete your own comment');
      }

      await tx.comment.delete({ where: { id: commentId } });
      const commentCount = await tx.comment.count({ where: { postId } });
      await tx.communityPost.update({ where: { id: postId }, data: { commentCount } });
    });
  }

  private async assertPublicPost(postId: number): Promise<void> {
    const post = await this.prisma.communityPost.findFirst({
      where: { id: postId, status: PostStatus.ACTIVE, visibility: PostVisibility.PUBLIC },
      select: { id: true },
    });
    if (!post) {
      throw new NotFoundException('Community post not found');
    }
  }

  private async assertAccessiblePost(
    tx: Prisma.TransactionClient,
    postId: number,
    userId: number,
  ): Promise<void> {
    const post = await tx.communityPost.findFirst({
      where: {
        id: postId,
        status: PostStatus.ACTIVE,
        OR: [{ visibility: PostVisibility.PUBLIC }, { userId }],
      },
      select: { id: true },
    });
    if (!post) {
      throw new NotFoundException('Community post not found');
    }
  }

  private assertOwnedPost(
    post: { userId: number; status: PostStatus; coverImage: string | null } | null,
    userId: number,
  ): asserts post is { userId: number; status: PostStatus; coverImage: string | null } {
    if (!post || post.status === PostStatus.DELETED) {
      throw new NotFoundException('Community post not found');
    }
    if (post.userId !== userId) {
      throw new ForbiddenException('You can only modify your own post');
    }
  }

  private async attachOwnedCover(
    tx: Prisma.TransactionClient,
    userId: number,
    coverImage: string,
  ): Promise<void> {
    const asset = await tx.uploadAsset.findFirst({
      where: {
        userId,
        secureUrl: coverImage,
        purpose: UploadPurpose.POST_COVER,
        status: UploadAssetStatus.TEMPORARY,
      },
      select: { id: true },
    });
    if (!asset) {
      throw new BadRequestException(
        'Cover image must come from an authenticated post-cover upload',
      );
    }

    await tx.uploadAsset.update({
      where: { id: asset.id },
      data: { status: UploadAssetStatus.ATTACHED, attachedAt: new Date() },
    });
  }

  private async orphanCover(
    tx: Prisma.TransactionClient,
    userId: number,
    coverImage: string,
  ): Promise<void> {
    await tx.uploadAsset.updateMany({
      where: {
        userId,
        secureUrl: coverImage,
        purpose: UploadPurpose.POST_COVER,
        status: UploadAssetStatus.ATTACHED,
      },
      data: { status: UploadAssetStatus.ORPHANED, attachedAt: null },
    });
  }

  private toSummaryResponse(
    post: PostSummaryRecord,
    isLiked: boolean,
  ): CommunityPostSummaryResponseDto {
    return { ...post, isLiked };
  }

  private toCommentResponse(comment: CommentRecord): CommentResponseDto {
    return { ...comment, replies: [] };
  }

  private buildCommentTrees(
    roots: CommentRecord[],
    replies: CommentRecord[],
  ): CommentResponseDto[] {
    const nodes = new Map<number, CommentResponseDto>();
    for (const comment of [...roots, ...replies]) {
      nodes.set(comment.id, this.toCommentResponse(comment));
    }
    for (const reply of replies) {
      if (reply.parentCommentId !== null) {
        nodes.get(reply.parentCommentId)?.replies.push(nodes.get(reply.id)!);
      }
    }

    return roots.map((root) => nodes.get(root.id)!);
  }

  /**
   * Sao chép toàn bộ lịch trình từ một bài viết cộng đồng về tài khoản cá nhân.
   */
  async clonePostTrip(postId: number, userId: number): Promise<{ clonedTripId: number; message: string }> {
    const post = await this.prisma.communityPost.findFirst({
      where: { id: postId, status: PostStatus.ACTIVE },
      include: {
        trip: {
          include: {
            days: {
              orderBy: { dayNumber: 'asc' },
              include: {
                places: {
                  orderBy: { orderIndex: 'asc' },
                },
              },
            },
          },
        },
      },
    });

    if (!post || !post.trip) {
      throw new NotFoundException('Bài viết hoặc chuyến đi không tồn tại');
    }

    const originalTrip = post.trip;

    const clonedTrip = await this.prisma.$transaction(async (tx) => {
      // 1. Tạo trip mới cho user với status PLANNING
      const newTrip = await tx.trip.create({
        data: {
          userId,
          title: originalTrip.title ? `${originalTrip.title} (Bản sao)` : 'Chuyến đi mới',
          description: originalTrip.description,
          startDate: new Date(),
          endDate: originalTrip.days.length > 0
            ? new Date(Date.now() + (originalTrip.days.length - 1) * 24 * 60 * 60 * 1000)
            : new Date(),
          numberOfPeople: originalTrip.numberOfPeople ?? 2,
          estimatedCost: originalTrip.estimatedCost,
          visibility: 'PRIVATE',
          status: 'PLANNING',
          freeAIEditLimit: 3,
          usedAIEditCount: 0,
        },
      });

      // 2. Tạo bản sao các ngày và địa điểm
      for (const day of originalTrip.days) {
        const newDay = await tx.tripDay.create({
          data: {
            tripId: newTrip.id,
            dayNumber: day.dayNumber,
            title: day.title,
            dayStartTime: day.dayStartTime,
            estimatedCost: day.estimatedCost,
            note: day.note,
          },
        });

        for (const place of day.places) {
          await tx.tripPlace.create({
            data: {
              tripDayId: newDay.id,
              tripId: newTrip.id,
              placeCacheId: place.placeCacheId,
              orderIndex: place.orderIndex,
              arrivalTime: place.arrivalTime,
              duration: place.duration,
              estimatedCost: place.estimatedCost,
              transportation: place.transportation,
              note: place.note,
              aiPlaceName: place.aiPlaceName,
              aiDescription: place.aiDescription,
              isVerified: place.isVerified,
            },
          });
        }
      }

      return newTrip;
    });

    return {
      clonedTripId: clonedTrip.id,
      message: 'Đã sao chép lịch trình thành công!',
    };
  }
}
