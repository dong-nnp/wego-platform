import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../../common/guards/optional-jwt-auth.guard';
import type { AuthenticatedUser } from '../auth/types/jwt-payload.type';
import { CommunityService } from './community.service';
import {
  CommentListResponseDto,
  CommentResponseDto,
  CommunityPostDetailResponseDto,
  CommunityPostListResponseDto,
  CommunityPostResponseDto,
  LikeResponseDto,
} from './dto/community-response.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import { CreateCommunityPostDto } from './dto/create-community-post.dto';
import { ListCommentsQueryDto } from './dto/list-comments-query.dto';
import { ListCommunityPostsQueryDto } from './dto/list-community-posts-query.dto';
import { UpdateCommunityPostDto } from './dto/update-community-post.dto';

@ApiTags('community')
@Controller('community/posts')
export class CommunityController {
  constructor(private readonly communityService: CommunityService) {}

  @Get()
  @ApiOperation({ summary: 'List active public community posts' })
  @ApiOkResponse({ type: CommunityPostListResponseDto })
  listPosts(@Query() query: ListCommunityPostsQueryDto): Promise<CommunityPostListResponseDto> {
    return this.communityService.listPosts(query);
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get a community post; authentication is optional' })
  @ApiOkResponse({ type: CommunityPostDetailResponseDto })
  getPost(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user?: AuthenticatedUser,
  ): Promise<CommunityPostDetailResponseDto> {
    return this.communityService.getPost(id, user?.id);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a community post from an owned trip' })
  @ApiCreatedResponse({ type: CommunityPostResponseDto })
  createPost(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateCommunityPostDto,
  ): Promise<CommunityPostResponseDto> {
    return this.communityService.createPost(user.id, dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update an owned community post' })
  @ApiOkResponse({ type: CommunityPostResponseDto })
  updatePost(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateCommunityPostDto,
  ): Promise<CommunityPostResponseDto> {
    return this.communityService.updatePost(id, user.id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Soft-delete an owned community post' })
  @ApiNoContentResponse()
  deletePost(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    return this.communityService.deletePost(id, user.id);
  }

  @Post(':id/clone')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Clone/copy a community trip into current user personal trips' })
  clonePostTrip(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.communityService.clonePostTrip(id, user.id);
  }

  @Post(':id/likes')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Like a community post' })
  @ApiOkResponse({ type: LikeResponseDto })
  likePost(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<LikeResponseDto> {
    return this.communityService.setLike(id, user.id, true);
  }

  @Delete(':id/likes')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Remove a like from a community post' })
  @ApiOkResponse({ type: LikeResponseDto })
  unlikePost(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<LikeResponseDto> {
    return this.communityService.setLike(id, user.id, false);
  }

  @Get(':id/comments')
  @ApiOperation({ summary: 'List comments of an active public community post' })
  @ApiOkResponse({ type: CommentListResponseDto })
  listComments(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: ListCommentsQueryDto,
  ): Promise<CommentListResponseDto> {
    return this.communityService.listComments(id, query);
  }

  @Post(':id/comments')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Comment on a community post' })
  @ApiCreatedResponse({ type: CommentResponseDto })
  createComment(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateCommentDto,
  ): Promise<CommentResponseDto> {
    return this.communityService.createComment(id, user.id, dto);
  }

  @Delete(':postId/comments/:commentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete an owned comment' })
  @ApiNoContentResponse()
  deleteComment(
    @Param('postId', ParseIntPipe) postId: number,
    @Param('commentId', ParseIntPipe) commentId: number,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    return this.communityService.deleteComment(postId, commentId, user.id);
  }
}
