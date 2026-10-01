import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PostStatus, PostVisibility, Prisma } from '@prisma/client';

export class CommunityAuthorResponseDto {
  @ApiProperty({ example: 1 })
  id: number;

  @ApiProperty({ example: 'Nguyen Van A' })
  fullName: string;

  @ApiPropertyOptional({ nullable: true })
  avatarUrl: string | null;
}

export class CommunityPostResponseDto {
  @ApiProperty({ example: 1 })
  id: number;

  @ApiProperty({ example: 1 })
  userId: number;

  @ApiPropertyOptional({ nullable: true, example: 1 })
  tripId: number | null;

  @ApiPropertyOptional({ nullable: true, example: 'Da Lat Tour' })
  title: string | null;

  @ApiProperty()
  content: string;

  @ApiPropertyOptional({ nullable: true })
  coverImage: string | null;

  @ApiPropertyOptional({ nullable: true, example: 5 })
  experienceRating?: number | null;

  @ApiPropertyOptional({
    description: 'Danh sách ảnh và video đính kèm bài viết',
    type: 'array',
  })
  media?: Array<{
    id: number;
    url: string;
    mediaType: 'IMAGE' | 'VIDEO';
    publicId?: string | null;
    orderIndex: number;
    thumbnailUrl?: string | null;
  }>;

  @ApiProperty({ enum: PostVisibility })
  visibility: PostVisibility;

  @ApiProperty({ enum: PostStatus })
  status: PostStatus;

  @ApiProperty({ example: 1200 })
  likeCount: number;

  @ApiProperty({ example: 45 })
  commentCount: number;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class CommunityPostSummaryResponseDto extends CommunityPostResponseDto {
  @ApiProperty({ type: CommunityAuthorResponseDto })
  user: CommunityAuthorResponseDto;

  @ApiProperty({ example: false })
  isLiked: boolean;

  @ApiPropertyOptional({ nullable: true })
  trip?: {
    id: number;
    title: string;
    startDate: Date | null;
    endDate: Date | null;
    estimatedCost: Prisma.Decimal | null;
    _count?: { days: number };
  } | null;
}

export class CommunityTripResponseDto {
  @ApiProperty({ example: 1 })
  id: number;

  @ApiProperty()
  title: string;

  @ApiPropertyOptional({ nullable: true })
  startDate: Date | null;

  @ApiPropertyOptional({ nullable: true })
  endDate: Date | null;

  @ApiPropertyOptional({ nullable: true })
  estimatedCost: Prisma.Decimal | null;

  @ApiPropertyOptional({ nullable: true })
  _count?: { days: number };

  @ApiProperty({ type: 'array', items: { type: 'object' } })
  days: unknown[];
}

export class CommunityPostDetailResponseDto extends CommunityPostSummaryResponseDto {
  @ApiPropertyOptional({ type: CommunityTripResponseDto, nullable: true })
  declare trip?: CommunityTripResponseDto | null;
}

export class CommunityPostListResponseDto {
  @ApiProperty({ type: [CommunityPostSummaryResponseDto] })
  data: CommunityPostSummaryResponseDto[];

  @ApiProperty({ example: 50 })
  total: number;
}

export class LikeResponseDto {
  @ApiProperty()
  isLiked: boolean;

  @ApiProperty()
  likeCount: number;
}

export class CommentResponseDto {
  @ApiProperty()
  id: number;

  @ApiProperty()
  postId: number;

  @ApiProperty()
  userId: number;

  @ApiPropertyOptional({ nullable: true })
  parentCommentId: number | null;

  @ApiProperty()
  content: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  @ApiProperty({ type: CommunityAuthorResponseDto })
  user: CommunityAuthorResponseDto;

  @ApiProperty({ type: () => [CommentResponseDto] })
  replies: CommentResponseDto[];
}

export class CommentListResponseDto {
  @ApiProperty({ type: [CommentResponseDto] })
  data: CommentResponseDto[];

  @ApiProperty()
  total: number;
}
