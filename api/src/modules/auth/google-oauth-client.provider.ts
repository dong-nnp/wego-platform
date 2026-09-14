import { Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';

/**
 * DI token for the shared OAuth2Client — injected instead of `new OAuth2Client()`
 * inline so tests can substitute a fake client without hitting Google.
 */
export const GOOGLE_OAUTH_CLIENT = Symbol('GOOGLE_OAUTH_CLIENT');

export const googleOAuthClientProvider: Provider = {
  provide: GOOGLE_OAUTH_CLIENT,
  inject: [ConfigService],
  useFactory: (config: ConfigService) =>
    new OAuth2Client({
      clientId: config.getOrThrow<string>('google.webClientId'),
      clientSecret: config.getOrThrow<string>('google.clientSecret'),
    }),
};
