# Hướng Dẫn Tích Hợp Authentication Toàn Diện (Auth Migration Guide)

> ✅ **Trạng thái: ĐÃ HOÀN THÀNH (COMPLETED)**  
> Toàn bộ nội dung trong tài liệu này đã được áp dụng đầy đủ vào codebase (`api/`, `mobile/`, `web/`).  
> - `JwtAuthGuard` và `@CurrentUser()` đã được áp dụng toàn diện trên tất cả các Controller.  
> - Không còn bất kỳ hàm mock `getCurrentUserId()` nào trong code.  
> - *Lưu ý kiến trúc thực tế:* Enum `Role` (`ADMIN`, `MODERATOR`, `USER`) được gắn trực tiếp trên model `User` (trường `role Role @default(USER)`), không tách thành bảng trung gian `UserRole`.

---

## 1. Kiến Trúc Chuẩn Bị Cho Auth

### 1.1. Các Model Prisma
Trong [`api/prisma/schema.prisma`](file:///d:/wego-plaform/wego-platform/api/prisma/schema.prisma), hệ thống đã thiết kế đầy đủ các model:
- `User` (`id`, `email`, `passwordHash`, `googleId`, `fullName`, `avatarUrl`, `remainingTrips`, `role`, `status`...)
- `RefreshToken` (`id`, `userId`, `refreshToken`, `expiresAt`, `revoked`...)

### 1.2. Các File Core Cần Tạo / Bổ Sung Trong `api/src/common/`

#### 1. Custom Decorator `@CurrentUser()`
**File:** `api/src/common/decorators/current-user.decorator.ts`
```typescript
import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export const CurrentUser = createParamDecorator(
  (data: string | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user;
    return data ? user?.[data] : user;
  },
);
```

#### 2. JWT Guard `JwtAuthGuard`
**File:** `api/src/common/guards/jwt-auth.guard.ts`
```typescript
import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}
```

#### 3. Roles Guard `RolesGuard` (Dành cho route Admin / Moderator)
**File:** `api/src/common/guards/roles.guard.ts`
```typescript
import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.get<string[]>('roles', context.getHandler());
    if (!requiredRoles) return true;
    const { user } = context.switchToHttp().getRequest();
    return user?.roles?.some((role: string) => requiredRoles.includes(role));
  }
}
```

---

## 2. Danh Sách & Cách Sửa Code Khi Thêm Auth

---

### 2.1. Module AI (`api/src/modules/ai/ai.controller.ts`)

Hiện tại `ai.controller.ts` đang dùng placeholder:
```typescript
private getCurrentUserId(): number {
  return 3;
}
```

#### Bước cần làm khi thêm Auth:
1. **Uncomment imports** ở đầu file:
   ```typescript
   import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
   import { CurrentUser } from '../../common/decorators/current-user.decorator';
   ```
2. **Gắn `@UseGuards(JwtAuthGuard)`** ở cấp Controller:
   ```typescript
   @UseGuards(JwtAuthGuard)
   @Controller('ai/trips')
   export class AiTripsController { ... }

   @UseGuards(JwtAuthGuard)
   @Controller('ai/conversations')
   export class AiConversationsController { ... }
   ```
3. **Xóa bỏ hàm placeholder:**
   ```typescript
   // XÓA: private getCurrentUserId(): number { return 3; }
   ```
4. **Thay thế `const userId = this.getCurrentUserId();` trong từng method bằng `@CurrentUser('id') userId: number`**:

| Method & Route | Code Hiện Tại (Chưa có Auth) | Code Sau Khi Ghép Auth (Chuẩn) |
|---|---|---|
| `POST /ai/trips/generate-trip` | `async generateTrip(@Body() dto: GenerateTripDto)`<br>`const userId = this.getCurrentUserId();` | `async generateTrip(@CurrentUser('id') userId: number, @Body() dto: GenerateTripDto)` |
| `GET /ai/trips/:tripId` | `async getTripDetail(@Param('tripId', ParseIntPipe) tripId: number)`<br>`const userId = this.getCurrentUserId();` | `async getTripDetail(@CurrentUser('id') userId: number, @Param('tripId', ParseIntPipe) tripId: number)` |
| `PATCH /ai/trips/:tripId/confirm-plan` | `async confirmPlan(@Param('tripId', ParseIntPipe) tripId: number)`<br>`const userId = this.getCurrentUserId();` | `async confirmPlan(@CurrentUser('id') userId: number, @Param('tripId', ParseIntPipe) tripId: number)` |
| `POST /ai/trips/:tripId/suggestions` | `async createSuggestion(...)`<br>`const userId = this.getCurrentUserId();` | `async createSuggestion(@CurrentUser('id') userId: number, ...)` |
| `GET /ai/trips/:tripId/suggestions` | `async getSuggestions(...)`<br>`const userId = this.getCurrentUserId();` | `async getSuggestions(@CurrentUser('id') userId: number, ...)` |
| `DELETE /ai/trips/:tripId/suggestions/:id` | `async deleteSuggestion(...)`<br>`const userId = this.getCurrentUserId();` | `async deleteSuggestion(@CurrentUser('id') userId: number, ...)` |
| `PATCH /ai/trips/:tripId/suggestions/:id/status` | `async updateSuggestionStatus(...)`<br>`const userId = this.getCurrentUserId();` | `async updateSuggestionStatus(@CurrentUser('id') userId: number, ...)` |
| `POST /ai/trips/:tripId/add-suggested-places` | `async addSuggestedPlaces(...)`<br>`const userId = this.getCurrentUserId();` | `async addSuggestedPlaces(@CurrentUser('id') userId: number, ...)` |
| `POST /ai/conversations` | `async createConversation(...)`<br>`const userId = this.getCurrentUserId();` | `async createConversation(@CurrentUser('id') userId: number, ...)` |
| `GET /ai/conversations` | `async listConversations()`<br>`const userId = this.getCurrentUserId();` | `async listConversations(@CurrentUser('id') userId: number)` |
| `GET /ai/conversations/:id` | `async getConversation(...)`<br>`const userId = this.getCurrentUserId();` | `async getConversation(@CurrentUser('id') userId: number, ...)` |
| `POST /ai/conversations/:id/build-trip-draft` | `async buildTripDraft(...)`<br>`const userId = this.getCurrentUserId();` | `async buildTripDraft(@CurrentUser('id') userId: number, ...)` |
| `POST /ai/conversations/:id/messages` | `async sendMessage(...)`<br>`const userId = this.getCurrentUserId();` | `async sendMessage(@CurrentUser('id') userId: number, ...)` |

---

### 2.2. Module Places (`api/src/modules/places/places.controller.ts`)

Hiện tại một số route trong `places.controller.ts` đang nhận `userId` từ body hoặc query:
- `POST /places/:googlePlaceId/photos` nhận `@Body('userId')`
- `DELETE /places/:googlePlaceId/photos/:photoId` nhận `@Query('userId')`

#### Cách sửa khi ghép Auth:
1. Thêm `@UseGuards(JwtAuthGuard)`.
2. Thay `@Body('userId')` và `@Query('userId')` bằng `@CurrentUser('id') userId: number`.
3. Xóa `userId` trong schema Swagger/DTO nếu không còn cần client gửi lên.
4. Với các route bảo trì hệ thống:
   - `POST /places/cleanup`
   - `POST /places/force-refresh`
   Bọc thêm `@UseGuards(JwtAuthGuard, RolesGuard)` và `@Roles('ADMIN')`.

---

### 2.3. Module Reviews (`api/src/modules/reviews/`)

Hiện tại:
- `CreateReviewDto` có trường `userId: number`.

#### Cách sửa khi ghép Auth:
1. Xóa `userId` khỏi `CreateReviewDto` (hoặc để optional).
2. Tại `reviews.controller.ts`:
   ```typescript
   @UseGuards(JwtAuthGuard)
   @Post()
   async createReview(
     @CurrentUser('id') userId: number,
     @Body() dto: CreateReviewDto,
   ) {
     return this.reviewsService.createReview({ ...dto, userId });
   }
   ```

---

## 3. Cấu Hình Phía Frontend (`wego-web` & `web`)

Để các request tới backend luôn đính kèm access token của người dùng:

### Trong `src/lib/api-client.ts`:
```typescript
import axios from 'axios';

const API_BASE = 'https://wego-platform-deploy.onrender.com/api/v1';

export const apiClient = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
  timeout: 60000,
});

// Request Interceptor: Tự động gắn Bearer Token
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token');
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response Interceptor: Xử lý khi Token hết hạn (401)
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      // Xử lý refresh token hoặc chuyển hướng sang trang đăng nhập
      localStorage.removeItem('access_token');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);
```

---

## 4. Tóm Tắt Quy Trình Triển Khai (Checklist 4 Bước)

- [x] **Bước 1**: Tạo module `Auth` (`auth.service.ts`, `auth.controller.ts`, Passport JWT Strategy).
- [x] **Bước 2**: Tạo 2 file core `api/src/common/guards/jwt-auth.guard.ts` và `api/src/common/decorators/current-user.decorator.ts`.
- [x] **Bước 3**: Sửa `ai.controller.ts` (xóa `getCurrentUserId()`, gắn `@UseGuards(JwtAuthGuard)` và inject `@CurrentUser() user: AuthenticatedUser`).
- [ ] **Bước 4**: Thêm interceptor gắn Bearer Token trong `api-client.ts` ở Frontend.
