import { Test, TestingModule } from '@nestjs/testing';
import { PlacesService } from './places.service';
import { PrismaService } from '../../prisma/prisma.service';
import { GooglePlacesService } from './google-places.service';
import { WikipediaImageService } from './wikipedia-image.service';
import { CloudinaryService } from '../cloudinary/cloudinary.service';

describe('PlacesService', () => {
  let service: PlacesService;
  let prisma: any;
  let googlePlaces: any;
  let wikipediaImage: any;
  let cloudinaryService: any;

  const mockPlaces = [
    {
      id: 1,
      googlePlaceId: 'place_1',
      name: 'Cafe A',
      formattedAddress: '123 Hang Gai, Ha Noi',
      latitude: '21.0300',
      longitude: '105.8500',
      googleRating: '4.5',
      types: 'cafe,food,point_of_interest',
      photos: [{ url: 'https://example.com/photo1.jpg', isPrimary: true }],
      lastUpdated: new Date(),
    },
    {
      id: 2,
      googlePlaceId: 'place_2',
      name: 'Restaurant B',
      formattedAddress: '456 Tran Phu, Ha Noi',
      latitude: '21.0200',
      longitude: '105.8400',
      googleRating: '3.8',
      types: 'restaurant,food',
      photos: [],
      lastUpdated: new Date(),
    },
    {
      id: 3,
      googlePlaceId: 'place_3',
      name: 'Far Away Resort C',
      formattedAddress: 'Sapa, Lao Cai',
      latitude: '22.3364',
      longitude: '103.8438',
      googleRating: '4.8',
      types: 'lodging,resort',
      photos: [],
      lastUpdated: new Date(),
    },
  ];

  beforeEach(async () => {
    prisma = {
      placeCache: {
        findMany: jest.fn().mockResolvedValue(mockPlaces),
        findUnique: jest.fn(),
        upsert: jest.fn(),
      },
    };

    googlePlaces = {
      searchText: jest.fn().mockResolvedValue([]),
      getPlaceById: jest.fn(),
    };

    wikipediaImage = {
      fetchWikipediaImage: jest.fn(),
    };

    cloudinaryService = {
      uploadFile: jest.fn(),
      uploadFromUrl: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PlacesService,
        { provide: PrismaService, useValue: prisma },
        { provide: GooglePlacesService, useValue: googlePlaces },
        { provide: WikipediaImageService, useValue: wikipediaImage },
        { provide: CloudinaryService, useValue: cloudinaryService },
      ],
    }).compile();

    service = module.get<PlacesService>(PlacesService);
  });

  describe('search', () => {
    it('supports backward compatibility with string query and limit', async () => {
      const result = await service.search('cafe', 5);
      expect(result.success).toBe(true);
      expect(prisma.placeCache.findMany).toHaveBeenCalled();
      const callArgs = prisma.placeCache.findMany.mock.calls[0][0];
      expect(callArgs.where.searchText.contains).toBe('cafe');
    });

    it('filters by category, minRating, and tags in Prisma where clause', async () => {
      await service.search({
        q: 'Hanoi',
        limit: 10,
        category: 'cafe',
        minRating: 4.0,
        tags: 'chill,couple',
      });

      const callArgs = prisma.placeCache.findMany.mock.calls[0][0];
      expect(callArgs.where.googleRating).toEqual({ gte: 4.0 });
      expect(callArgs.where.types).toEqual({ contains: 'cafe' });
      expect(callArgs.where.placeTags).toBeDefined();
    });

    it('filters places by radius and user coordinates (Haversine)', async () => {
      // User is at Hoan Kiem, Ha Noi (21.0285, 105.8542)
      // Place 1 & 2 are nearby (< 3km), Place 3 (Sapa) is > 250km away
      const result = await service.search({
        q: 'Hanoi',
        lat: 21.0285,
        lng: 105.8542,
        radius: 5000, // 5km
      });

      expect(result.success).toBe(true);
      const names = result.data.map((p: any) => p.name);
      expect(names).toContain('Cafe A');
      expect(names).toContain('Restaurant B');
      expect(names).not.toContain('Far Away Resort C');
      // Distance is calculated and returned in meters
      expect(result.data[0].distance).toBeDefined();
      expect(typeof result.data[0].distance).toBe('number');
    });

    it('sorts by near_me correctly', async () => {
      const result = await service.search({
        q: 'Hanoi',
        lat: 21.0285,
        lng: 105.8542,
        sort: 'near_me',
      });

      expect(result.success).toBe(true);
      // Place 1 is closer to Hoan Kiem than Place 2
      expect(result.data[0].name).toBe('Cafe A');
    });

    it('sorts by high_rating correctly', async () => {
      const result = await service.search({
        q: 'Hanoi',
        sort: 'high_rating',
      });

      const callArgs = prisma.placeCache.findMany.mock.calls[0][0];
      expect(callArgs.orderBy).toEqual({ googleRating: 'desc' });
    });
  });
});
