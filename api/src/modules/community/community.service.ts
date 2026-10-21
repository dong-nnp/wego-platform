import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  NotificationType,
  PostStatus,
  PostVisibility,
  Prisma,
  ReferenceType,
  TripStatus,
  UploadAssetStatus,
  UploadPurpose,
} from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { NotificationDispatcherService } from '../notifications/notification-dispatcher.service';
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
  experienceRating: true,
  visibility: true,
  status: true,
  likeCount: true,
  commentCount: true,
  createdAt: true,
  updatedAt: true,
  media: {
    orderBy: { orderIndex: 'asc' },
    select: {
      id: true,
      url: true,
      mediaType: true,
      publicId: true,
      orderIndex: true,
      thumbnailUrl: true,
    },
  },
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
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationDispatcher: NotificationDispatcherService,
  ) {}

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

    const skip = query.page !== undefined ? (query.page - 1) * query.limit : (query.offset ?? 0);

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
            days: post.trip.days.map((day) => ({
              ...day,
              places: day.places.map((place) => ({
                ...place,
                placeCache: place.placeCache
                  ? {
                      ...place.placeCache,
                      photos: (place.placeCache.photos || [])
                        .sort((a, b) => {
                          const priority: Record<string, number> = {
                            USER_UPLOAD: 0,
                            OWNER_UPLOAD: 1,
                            SEED_WIKIMEDIA: 2,
                            SEED_UNSPLASH: 3,
                          };
                          return (priority[a.source] ?? 99) - (priority[b.source] ?? 99);
                        })
                        .slice(0, 3)
                        .map((p) => ({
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
        throw new BadRequestException(
          'Chỉ có thể chia sẻ lên cộng đồng những chuyến đi đã hoàn thành (COMPLETED)',
        );
      }

      let coverImage = dto.coverImage ?? null;
      if (coverImage) {
        await this.attachOwnedCover(tx, userId, coverImage);
      }

      let attachedMedia: Array<{
        url: string;
        mediaType: 'IMAGE' | 'VIDEO';
        publicId: string | null;
        orderIndex: number;
        thumbnailUrl: string | null;
      }> = [];

      if (dto.media && dto.media.length > 0) {
        attachedMedia = await this.validateAndAttachOwnedMedia(tx, userId, dto.media);
        if (!coverImage) {
          const firstImage = attachedMedia.find((m) => m.mediaType === 'IMAGE');
          if (firstImage) {
            coverImage = firstImage.url;
          }
        }
      }

      return tx.communityPost.create({
        data: {
          userId,
          tripId: dto.tripId,
          title: dto.title ?? null,
          content: dto.content,
          coverImage,
          experienceRating: dto.experienceRating ?? null,
          visibility: dto.visibility,
          media:
            attachedMedia.length > 0
              ? {
                  create: attachedMedia.map((m) => ({
                    url: m.url,
                    mediaType: m.mediaType,
                    publicId: m.publicId,
                    orderIndex: m.orderIndex,
                    thumbnailUrl: m.thumbnailUrl,
                  })),
                }
              : undefined,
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
        select: {
          userId: true,
          status: true,
          coverImage: true,
          media: { select: { url: true } },
        },
      });
      this.assertOwnedPost(current, userId);

      if (dto.coverImage !== undefined && dto.coverImage !== current.coverImage) {
        if (dto.coverImage) {
          await this.attachOwnedCover(tx, userId, dto.coverImage);
        }
      }

      // Xử lý cập nhật danh sách media nếu có
      if (dto.media !== undefined) {
        const attachedMedia = await this.validateAndAttachOwnedMedia(tx, userId, dto.media);
        const newUrls = new Set(dto.media.map((m) => m.url));
        const removedUrls = current.media.map((m) => m.url).filter((url) => !newUrls.has(url));
        if (removedUrls.length > 0) {
          await this.orphanMediaUrls(tx, userId, removedUrls);
        }

        await tx.communityPostMedia.deleteMany({ where: { postId: id } });
        if (attachedMedia.length > 0) {
          await tx.communityPostMedia.createMany({
            data: attachedMedia.map((m) => ({
              postId: id,
              url: m.url,
              mediaType: m.mediaType,
              publicId: m.publicId,
              orderIndex: m.orderIndex,
              thumbnailUrl: m.thumbnailUrl,
            })),
          });
        }
      }

      const updated = await tx.communityPost.update({
        where: { id },
        data: {
          ...(dto.title === undefined ? {} : { title: dto.title }),
          ...(dto.content === undefined ? {} : { content: dto.content }),
          ...(dto.coverImage === undefined ? {} : { coverImage: dto.coverImage }),
          ...(dto.experienceRating === undefined ? {} : { experienceRating: dto.experienceRating }),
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

        // Trigger thông báo an toàn: Chỉ gửi khi user like bài của người khác (self-guard xử lý tự động)
        const post = await tx.communityPost.findUnique({
          where: { id: postId },
          select: { userId: true, title: true },
        });
        if (post && post.userId !== userId) {
          const actor = await tx.user.findUnique({
            where: { id: userId },
            select: { fullName: true },
          });
          const actorName = actor?.fullName || 'Một người dùng';
          const postTitle = post.title ? `"${post.title.slice(0, 40)}..."` : 'bài viết của bạn';
          await this.notificationDispatcher.dispatch(
            {
              userId: post.userId,
              senderId: userId,
              type: NotificationType.LIKE,
              referenceType: ReferenceType.POST,
              referenceId: postId,
              title: 'Lượt thích mới',
              content: `${actorName} đã thích ${postTitle}`,
              eventKey: `LIKE:${postId}:${userId}`,
            },
            tx,
          );
        }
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

    const skip = query.page !== undefined ? (query.page - 1) * query.limit : (query.offset ?? 0);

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

      // Trigger thông báo an toàn cho bình luận
      const post = await tx.communityPost.findUnique({
        where: { id: postId },
        select: { userId: true, title: true },
      });
      const actor = await tx.user.findUnique({
        where: { id: userId },
        select: { fullName: true },
      });
      const actorName = actor?.fullName || 'Một người dùng';
      const postTitle = post?.title ? `"${post.title.slice(0, 40)}..."` : 'bài viết';

      if (dto.parentCommentId) {
        const parent = await tx.comment.findUnique({
          where: { id: dto.parentCommentId },
          select: { userId: true },
        });
        if (parent && parent.userId !== userId) {
          await this.notificationDispatcher.dispatch(
            {
              userId: parent.userId,
              senderId: userId,
              type: NotificationType.COMMENT,
              referenceType: ReferenceType.COMMENT,
              referenceId: comment.id,
              title: 'Phản hồi bình luận mới',
              content: `${actorName} đã trả lời bình luận của bạn trong ${postTitle}`,
              eventKey: `COMMENT:${comment.id}`,
            },
            tx,
          );
        }
      } else if (post && post.userId !== userId) {
        await this.notificationDispatcher.dispatch(
          {
            userId: post.userId,
            senderId: userId,
            type: NotificationType.COMMENT,
            referenceType: ReferenceType.POST,
            referenceId: postId,
            title: 'Bình luận mới',
            content: `${actorName} đã bình luận về ${postTitle}`,
            eventKey: `COMMENT:${comment.id}`,
          },
          tx,
        );
      }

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

  private async validateAndAttachOwnedMedia(
    tx: Prisma.TransactionClient,
    userId: number,
    mediaList: Array<{
      url: string;
      mediaType?: 'IMAGE' | 'VIDEO';
      publicId?: string;
      orderIndex?: number;
      thumbnailUrl?: string;
    }>,
  ): Promise<
    Array<{
      url: string;
      mediaType: 'IMAGE' | 'VIDEO';
      publicId: string | null;
      orderIndex: number;
      thumbnailUrl: string | null;
    }>
  > {
    if (mediaList.length > 10) {
      throw new BadRequestException('Mỗi bài viết chỉ được đính kèm tối đa 10 hình ảnh/video');
    }

    const videoCount = mediaList.filter((m) => m.mediaType === 'VIDEO').length;
    if (videoCount > 2) {
      throw new BadRequestException('Mỗi bài viết chỉ được đính kèm tối đa 2 video');
    }

    const results: Array<{
      url: string;
      mediaType: 'IMAGE' | 'VIDEO';
      publicId: string | null;
      orderIndex: number;
      thumbnailUrl: string | null;
    }> = [];

    for (let i = 0; i < mediaList.length; i++) {
      const item = mediaList[i];
      const asset = await tx.uploadAsset.findFirst({
        where: {
          userId,
          secureUrl: item.url,
          purpose: { in: [UploadPurpose.POST_MEDIA, UploadPurpose.POST_COVER] },
          status: { in: [UploadAssetStatus.TEMPORARY, UploadAssetStatus.ATTACHED] },
        },
        select: { id: true, publicId: true },
      });

      if (!asset) {
        throw new BadRequestException(
          `Media "${item.url}" phải được tải lên từ tài khoản của bạn qua hệ thống WEGO`,
        );
      }

      await tx.uploadAsset.update({
        where: { id: asset.id },
        data: { status: UploadAssetStatus.ATTACHED, attachedAt: new Date() },
      });

      results.push({
        url: item.url,
        mediaType: item.mediaType === 'VIDEO' ? 'VIDEO' : 'IMAGE',
        publicId: item.publicId || asset.publicId,
        orderIndex: item.orderIndex ?? i,
        thumbnailUrl:
          item.thumbnailUrl ??
          (item.mediaType === 'VIDEO' ? item.url.replace(/\.[^/.]+$/, '.jpg') : null),
      });
    }

    return results;
  }

  private async orphanMediaUrls(
    tx: Prisma.TransactionClient,
    userId: number,
    urls: string[],
  ): Promise<void> {
    if (urls.length === 0) return;
    await tx.uploadAsset.updateMany({
      where: {
        userId,
        secureUrl: { in: urls },
        purpose: { in: [UploadPurpose.POST_MEDIA, UploadPurpose.POST_COVER] },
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
  async clonePostTrip(
    postId: number,
    userId: number,
  ): Promise<{ clonedTripId: number; message: string }> {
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
          endDate:
            originalTrip.days.length > 0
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
