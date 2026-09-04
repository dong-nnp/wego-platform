import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { AppConfig } from '../../config/configuration';

export interface GooglePlace {
  id: string;
  displayName: { text: string; languageCode: string };
  formattedAddress: string;
  location: { latitude: number; longitude: number };
  rating?: number;
  userRatingCount?: number;
  priceLevel?: string;
  types?: string[];
  websiteUri?: string;
  nationalPhoneNumber?: string;
  googleMapsUri?: string;
  businessStatus?: string;
  regularOpeningHours?: {
    openNow?: boolean;
    weekdayDescriptions?: string[];
  };
}

const PLACES_API_URL = 'https://places.googleapis.com/v1/places:searchText';
const PLACE_DETAIL_URL = 'https://places.googleapis.com/v1/places';

const FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.location',
  'places.rating',
  'places.userRatingCount',
  'places.priceLevel',
  'places.types',
  'places.websiteUri',
  'places.nationalPhoneNumber',
  'places.googleMapsUri',
  'places.businessStatus',
  'places.regularOpeningHours',
].join(',');

const DETAIL_FIELD_MASK = [
  'id',
  'displayName',
  'formattedAddress',
  'location',
  'rating',
  'userRatingCount',
  'priceLevel',
  'types',
  'websiteUri',
  'nationalPhoneNumber',
  'googleMapsUri',
  'businessStatus',
  'regularOpeningHours',
].join(',');

@Injectable()
export class GooglePlacesService {
  private readonly apiKey: string;

  constructor(private readonly config: ConfigService<AppConfig>) {
    this.apiKey = this.config.get('googlePlacesApiKey', { infer: true }) ?? '';
  }

  async searchText(query: string, maxResults = 10): Promise<GooglePlace[]> {
    if (!this.apiKey) return [];

    const res = await axios.post<{ places: GooglePlace[] }>(
      PLACES_API_URL,
      {
        textQuery: query,
        languageCode: 'vi',
        maxResultCount: Math.min(maxResults, 20),
        locationBias: {
          rectangle: {
            low: { latitude: 8.18, longitude: 102.14 },
            high: { latitude: 23.39, longitude: 109.46 },
          },
        },
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': this.apiKey,
          'X-Goog-FieldMask': FIELD_MASK,
        },
      },
    );

    return res.data.places ?? [];
  }

  async getPlaceById(googlePlaceId: string): Promise<GooglePlace | null> {
    if (!this.apiKey) return null;

    try {
      const res = await axios.get<GooglePlace>(
        `${PLACE_DETAIL_URL}/${googlePlaceId}`,
        {
          headers: {
            'X-Goog-Api-Key': this.apiKey,
            'X-Goog-FieldMask': DETAIL_FIELD_MASK,
          },
        },
      );
      return res.data ?? null;
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        return null;
      }
      throw error;
    }
  }
}
