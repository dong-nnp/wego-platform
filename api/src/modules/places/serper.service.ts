import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosError } from 'axios';
import { AppConfig } from '../../config/configuration';

export interface SerperOrganicResult {
  title: string;
  link: string;
  snippet: string;
  date?: string;
  position?: number;
}

export interface SerperSearchResponse {
  searchParameters?: {
    q: string;
    gl?: string;
    hl?: string;
    num?: number;
  };
  organic?: SerperOrganicResult[];
}

export interface SerperSearchOptions {
  num?: number;
  gl?: string;
  hl?: string;
}

@Injectable()
export class SerperService {
  private readonly logger = new Logger(SerperService.name);
  private readonly apiKey: string;
  private readonly baseUrl = 'https://google.serper.dev/search';

  constructor(private readonly config: ConfigService<AppConfig>) {
    this.apiKey = this.config.get('serperApiKey', { infer: true }) ?? '';
    if (!this.apiKey) {
      this.logger.warn('SERPER_API_KEY is not configured. Web search will fallback or return empty results.');
    }
  }

  get isConfigured(): boolean {
    return Boolean(this.apiKey && this.apiKey.trim().length > 0);
  }

  async search(query: string, options: SerperSearchOptions = {}): Promise<SerperOrganicResult[]> {
    if (!this.isConfigured) {
      this.logger.warn(`Serper is not configured. Skipping search for: "${query}"`);
      return [];
    }

    try {
      const payload = {
        q: query,
        gl: options.gl ?? 'vn',
        hl: options.hl ?? 'vi',
        num: options.num ?? 10,
      };

      this.logger.debug(`Searching Serper: "${query}" (num=${payload.num})`);

      const response = await axios.post<SerperSearchResponse>(
        this.baseUrl,
        payload,
        {
          headers: {
            'X-API-KEY': this.apiKey,
            'Content-Type': 'application/json',
          },
          timeout: 15_000,
        },
      );

      return response.data?.organic ?? [];
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const axiosErr = error as AxiosError<{ message?: string }>;
        this.logger.error(
          `Serper search error for query "${query}": status=${axiosErr.response?.status}, message=${axiosErr.response?.data?.message || axiosErr.message}`,
        );
      } else {
        this.logger.error(`Serper search error for query "${query}":`, error);
      }
      return [];
    }
  }
}
