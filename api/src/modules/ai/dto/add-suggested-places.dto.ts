import { IsArray, IsInt, IsString, ArrayMaxSize } from 'class-validator';

export class AddSuggestedPlacesDto {
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  placeCacheIds: string[]; // 1 phần tử = bấm "+", nhiều = "Tự động lưu", max 10

  @IsInt()
  messageId: number; // message chứa gợi ý (để track nguồn)
}
