import { Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';

export const CLOUDINARY_CLIENT = Symbol('CLOUDINARY_CLIENT');
export type CloudinaryClient = typeof cloudinary;

export const cloudinaryProvider: Provider = {
  provide: CLOUDINARY_CLIENT,
  inject: [ConfigService],
  useFactory: (config: ConfigService): CloudinaryClient => {
    cloudinary.config({
      cloud_name: config.getOrThrow<string>('cloudinary.cloudName'),
      api_key: config.getOrThrow<string>('cloudinary.apiKey'),
      api_secret: config.getOrThrow<string>('cloudinary.apiSecret'),
      secure: true,
    });
    return cloudinary;
  },
};
