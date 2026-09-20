import { PostVisibility } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { CreateCommentDto } from './create-comment.dto';
import { CreateCommunityPostDto } from './create-community-post.dto';
import { ListCommunityPostsQueryDto } from './list-community-posts-query.dto';
import { UpdateCommunityPostDto } from './update-community-post.dto';

describe('Community DTOs', () => {
  it('coerces numeric query params and applies pagination defaults', async () => {
    const dto = plainToInstance(ListCommunityPostsQueryDto, { userId: '2' });
    await expect(validate(dto)).resolves.toHaveLength(0);
    expect(dto).toMatchObject({ userId: 2, limit: 10, offset: 0, sort: 'newest' });
  });

  it('rejects invalid pagination and sort values', async () => {
    const dto = plainToInstance(ListCommunityPostsQueryDto, {
      sort: 'rating',
      limit: 0,
      offset: -1,
    });
    expect(await validate(dto)).toHaveLength(3);
  });

  it('validates and trims a create-post request', async () => {
    const dto = plainToInstance(CreateCommunityPostDto, {
      tripId: 5,
      title: '  Da Lat  ',
      content: '  Itinerary  ',
      coverImage: null,
      visibility: PostVisibility.PUBLIC,
    });
    await expect(validate(dto)).resolves.toHaveLength(0);
    expect(dto.title).toBe('Da Lat');
    expect(dto.content).toBe('Itinerary');
  });

  it('rejects a create-post request with no trip, blank content or bad visibility', async () => {
    const dto = plainToInstance(CreateCommunityPostDto, {
      content: '   ',
      visibility: 'FRIENDS',
    });
    expect((await validate(dto)).length).toBeGreaterThanOrEqual(3);
  });

  it('rejects fields outside the update contract through whitelist validation metadata', async () => {
    const dto = plainToInstance(UpdateCommunityPostDto, { tripId: 9, title: null });
    const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining(['tripId', 'title']),
    );
  });

  it('accepts top-level comments and rejects empty comment content', async () => {
    const valid = plainToInstance(CreateCommentDto, {
      content: ' Comment ',
      parentCommentId: null,
    });
    await expect(validate(valid)).resolves.toHaveLength(0);
    expect(valid.content).toBe('Comment');

    const invalid = plainToInstance(CreateCommentDto, { content: ' ' });
    expect(await validate(invalid)).toHaveLength(1);
  });
});
