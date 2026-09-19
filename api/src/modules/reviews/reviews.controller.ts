import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Query,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiParam,
  ApiBearerAuth,
  ApiOkResponse,
  ApiCreatedResponse,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ReviewsService } from './reviews.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { UpdateReviewDto } from './dto/update-review.dto';
import { GetReviewsQueryDto } from './dto/get-reviews-query.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/types/jwt-payload.type';

@ApiTags('reviews')
@ApiParam({
  name: 'googlePlaceId',
  description: 'Google Place ID của địa điểm',
  example: 'ChIJlclXM5WrNTERDqL5tGu_ugE',
})
@Controller('places/:googlePlaceId/reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách đánh giá của địa điểm (Công khai)' })
  @ApiOkResponse({ description: 'Danh sách đánh giá phân trang' })
  @ApiNotFoundResponse({ description: 'Địa điểm không tồn tại' })
  getReviews(
    @Param('googlePlaceId') googlePlaceId: string,
    @Query() query: GetReviewsQueryDto,
  ) {
    return this.reviewsService.getReviews(googlePlaceId, query.page, query.limit);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lấy đánh giá của chính người dùng hiện tại cho địa điểm' })
  @ApiOkResponse({ description: 'Đánh giá của người dùng hoặc null nếu chưa đánh giá' })
  @ApiUnauthorizedResponse({ description: 'Chưa đăng nhập hoặc token không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Địa điểm không tồn tại' })
  getMyReview(
    @Param('googlePlaceId') googlePlaceId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reviewsService.getUserReviewForPlace(googlePlaceId, user.id);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Tạo đánh giá mới cho địa điểm' })
  @ApiCreatedResponse({ description: 'Tạo đánh giá thành công' })
  @ApiConflictResponse({ description: 'Bạn đã đánh giá địa điểm này rồi' })
  @ApiUnauthorizedResponse({ description: 'Chưa đăng nhập hoặc token không hợp lệ' })
  @ApiNotFoundResponse({ description: 'Địa điểm không tồn tại' })
  createReview(
    @Param('googlePlaceId') googlePlaceId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateReviewDto,
  ) {
    return this.reviewsService.createReview(googlePlaceId, user.id, dto);
  }

  @Patch('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cập nhật đánh giá của chính mình cho địa điểm' })
  @ApiOkResponse({ description: 'Cập nhật đánh giá thành công' })
  @ApiNotFoundResponse({ description: 'Địa điểm không tồn tại hoặc chưa đánh giá địa điểm này' })
  @ApiUnauthorizedResponse({ description: 'Chưa đăng nhập hoặc token không hợp lệ' })
  updateMyReview(
    @Param('googlePlaceId') googlePlaceId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateReviewDto,
  ) {
    return this.reviewsService.updateReview(googlePlaceId, user.id, dto);
  }

  @Delete('me')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Xóa đánh giá của chính mình cho địa điểm (soft delete)' })
  @ApiOkResponse({ description: 'Xóa đánh giá thành công' })
  @ApiNotFoundResponse({ description: 'Địa điểm không tồn tại hoặc chưa đánh giá địa điểm này' })
  @ApiUnauthorizedResponse({ description: 'Chưa đăng nhập hoặc token không hợp lệ' })
  deleteMyReview(
    @Param('googlePlaceId') googlePlaceId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reviewsService.deleteReview(googlePlaceId, user.id);
  }
}
