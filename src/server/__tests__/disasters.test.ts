/**
 * Disaster API Integration Tests
 * 
 * Tests USGS earthquake data fetching, OpenWeatherMap alert processing,
 * data transformation, caching logic, and rate limit handling.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DisasterApiService } from '../services/disaster-api';
import { DisasterDataTransformer } from '../utils/data-transformer';
import { CacheManager } from '../utils/cache-manager';

// Mock external API responses
const mockUsgsResponse = {
  type: 'FeatureCollection',
  metadata: {
    generated: Date.now(),
    url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson',
    title: 'USGS Earthquakes',
    status: 200,
    api: '1.10.3',
    count: 2
  },
  features: [
    {
      type: 'Feature',
      properties: {
        mag: 7.2,
        place: '15 km ENE of Ridgecrest, CA',
        time: Date.now() - 3600000, // 1 hour ago
        updated: Date.now(),
        tz: null,
        url: 'https://earthquake.usgs.gov/earthquakes/eventpage/ci38443183',
        detail: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/detail/ci38443183.geojson',
        felt: 285,
        cdi: 7.8,
        mmi: 8.0,
        alert: 'red',
        status: 'reviewed',
        tsunami: 1,
        sig: 1000,
        net: 'ci',
        code: '38443183',
        ids: ',ci38443183,',
        sources: ',ci,',
        types: ',cap,dyfi,general-text,geoserve,impact-text,losspager,moment-tensor,nearby-cities,origin,phase-data,scitech-link,shakemap,tectonic-summary,',
        nst: 213,
        dmin: 0.08,
        rms: 0.09,
        gap: 51,
        magType: 'mww',
        type: 'earthquake',
        title: 'M 7.2 - 15 km ENE of Ridgecrest, CA'
      },
      geometry: {
        type: 'Point',
        coordinates: [-117.5986667, 35.7695, 0.94]
      },
      id: 'ci38443183'
    },
    {
      type: 'Feature',
      properties: {
        mag: 4.5,
        place: '10 km SW of Coalinga, CA',
        time: Date.now() - 7200000, // 2 hours ago
        updated: Date.now(),
        tz: null,
        url: 'https://earthquake.usgs.gov/earthquakes/eventpage/nc73584926',
        detail: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/detail/nc73584926.geojson',
        felt: 12,
        cdi: 3.2,
        mmi: null,
        alert: 'green',
        status: 'automatic',
        tsunami: 0,
        sig: 312,
        net: 'nc',
        code: '73584926',
        ids: ',nc73584926,',
        sources: ',nc,',
        types: ',cap,dyfi,general-text,geoserve,nearby-cities,origin,phase-data,scitech-link,',
        nst: 23,
        dmin: 0.05,
        rms: 0.12,
        gap: 95,
        magType: 'md',
        type: 'earthquake',
        title: 'M 4.5 - 10 km SW of Coalinga, CA'
      },
      geometry: {
        type: 'Point',
        coordinates: [-120.4238333, 36.0851667, 8.06]
      },
      id: 'nc73584926'
    }
  ]
};

const mockOpenWeatherResponse = {
  alerts: [
    {
      sender_name: 'NWS San Francisco Bay Area',
      event: 'Tsunami Warning',
      start: Date.now(),
      end: Date.now() + 86400000, // 24 hours
      description: 'A tsunami warning is in effect for the coastal areas of Northern California. Evacuate immediately to higher ground.',
      tags: ['Tsunami', 'Coastal']
    },
    {
      sender_name: 'NWS Los Angeles',
      event: 'Severe Weather Alert',
      start: Date.now(),
      end: Date.now() + 43200000, // 12 hours
      description: 'Severe thunderstorms with potential for tornadoes and large hail.',
      tags: ['Severe Weather', 'Tornado']
    }
  ]
};

// Mock API rate limit response
const mockRateLimitResponse = {
  error: {
    cod: 429,
    message: 'API key quota exceeded'
  }
};

describe('Disaster API Integration', () => {
  let disasterApiService: DisasterApiService;
  let dataTransformer: DisasterDataTransformer;
  let cacheManager: CacheManager;

  beforeEach(() => {
    // Reset all mocks
    vi.clearAllMocks();
    
    // Initialize services with mock implementations
    cacheManager = new CacheManager();
    dataTransformer = new DisasterDataTransformer();
    disasterApiService = new DisasterApiService({
      usgsApiUrl: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0',
      openWeatherApiKey: 'test-api-key',
      openWeatherApiUrl: 'https://api.openweathermap.org/data/2.5',
      cacheManager,
      dataTransformer
    });

    // Mock fetch globally
    global.fetch = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('USGS Earthquake Data Fetching', () => {
    it('should fetch and parse earthquake data successfully', async () => {
      // Arrange
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockUsgsResponse)
      } as Response);

      // Act
      const result = await disasterApiService.fetchEarthquakes({
        magnitude: 4.0,
        timeframe: '1day'
      });

      // Assert
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('earthquake.usgs.gov'),
        expect.objectContaining({
          method: 'GET',
          headers: expect.any(Object)
        })
      );
      expect(result).toHaveProperty('earthquakes');
      expect(result.earthquakes).toHaveLength(2);
      expect(result.earthquakes[0]).toMatchObject({
        id: 'ci38443183',
        magnitude: 7.2,
        location: {
          name: '15 km ENE of Ridgecrest, CA',
          coordinates: {
            longitude: -117.5986667,
            latitude: 35.7695,
            depth: 0.94
          }
        },
        alertLevel: 'red',
        tsunami: true,
        timestamp: expect.any(Date)
      });
    });

    it('should handle USGS API errors gracefully', async () => {
      // Arrange
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error'
      } as Response);

      // Act & Assert
      await expect(disasterApiService.fetchEarthquakes({
        magnitude: 4.0,
        timeframe: '1day'
      })).rejects.toThrow('USGS API request failed: 500 Internal Server Error');
    });

    it('should filter earthquakes by magnitude threshold', async () => {
      // Arrange
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockUsgsResponse)
      } as Response);

      // Act
      const result = await disasterApiService.fetchEarthquakes({
        magnitude: 5.0, // Only earthquakes >= 5.0
        timeframe: '1day'
      });

      // Assert
      expect(result.earthquakes).toHaveLength(1);
      expect(result.earthquakes[0].magnitude).toBeGreaterThanOrEqual(5.0);
      expect(result.earthquakes[0].id).toBe('ci38443183');
    });

    it('should validate earthquake data structure', async () => {
      // Arrange
      const invalidResponse = {
        ...mockUsgsResponse,
        features: [
          {
            type: 'Feature',
            properties: {
              // Missing required magnitude field
              place: 'Test Location',
              time: Date.now()
            },
            geometry: {
              type: 'Point',
              coordinates: [-120, 36, 5]
            }
          }
        ]
      };

      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(invalidResponse)
      } as Response);

      // Act & Assert
      await expect(disasterApiService.fetchEarthquakes({
        magnitude: 4.0,
        timeframe: '1day'
      })).rejects.toThrow('Invalid earthquake data structure');
    });
  });

  describe('OpenWeatherMap Alert Processing', () => {
    it('should fetch and process weather alerts successfully', async () => {
      // Arrange
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockOpenWeatherResponse)
      } as Response);

      // Act
      const result = await disasterApiService.fetchWeatherAlerts({
        latitude: 37.7749,
        longitude: -122.4194,
        radius: 50
      });

      // Assert
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('api.openweathermap.org'),
        expect.objectContaining({
          method: 'GET',
          headers: expect.objectContaining({
            'X-API-Key': 'test-api-key'
          })
        })
      );
      expect(result).toHaveProperty('alerts');
      expect(result.alerts).toHaveLength(2);
      expect(result.alerts[0]).toMatchObject({
        senderName: 'NWS San Francisco Bay Area',
        event: 'Tsunami Warning',
        severity: expect.any(String),
        startTime: expect.any(Date),
        endTime: expect.any(Date),
        description: expect.stringContaining('tsunami warning')
      });
    });

    it('should handle OpenWeatherMap API rate limits', async () => {
      // Arrange
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: false,
        status: 429,
        json: () => Promise.resolve(mockRateLimitResponse)
      } as Response);

      // Act
      const result = await disasterApiService.fetchWeatherAlerts({
        latitude: 37.7749,
        longitude: -122.4194,
        radius: 50
      });

      // Assert - Should fall back to cached data or return empty result
      expect(result).toHaveProperty('alerts');
      expect(result.rateLimited).toBe(true);
      expect(result.fallbackUsed).toBe(true);
    });

    it('should categorize alerts by severity level', async () => {
      // Arrange
      const alertsWithSeverity = {
        alerts: [
          {
            ...mockOpenWeatherResponse.alerts[0],
            event: 'Tsunami Warning'
          },
          {
            ...mockOpenWeatherResponse.alerts[1],
            event: 'Heat Advisory'
          }
        ]
      };

      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(alertsWithSeverity)
      } as Response);

      // Act
      const result = await disasterApiService.fetchWeatherAlerts({
        latitude: 37.7749,
        longitude: -122.4194,
        radius: 50
      });

      // Assert
      const tsunamiAlert = result.alerts.find(alert => alert.event === 'Tsunami Warning');
      const heatAlert = result.alerts.find(alert => alert.event === 'Heat Advisory');
      
      expect(tsunamiAlert?.severity).toBe('extreme');
      expect(heatAlert?.severity).toBe('moderate');
    });
  });

  describe('Data Transformation and Validation', () => {
    it('should transform USGS data to standardized format', () => {
      // Arrange
      const rawEarthquake = mockUsgsResponse.features[0];

      // Act
      const transformed = dataTransformer.transformEarthquakeData(rawEarthquake);

      // Assert
      expect(transformed).toMatchObject({
        id: 'ci38443183',
        type: 'earthquake',
        magnitude: 7.2,
        location: {
          name: '15 km ENE of Ridgecrest, CA',
          coordinates: {
            longitude: -117.5986667,
            latitude: 35.7695,
            depth: 0.94
          }
        },
        alertLevel: 'red',
        tsunami: true,
        significance: 1000,
        timestamp: expect.any(Date),
        source: 'usgs',
        metadata: expect.objectContaining({
          felt: 285,
          cdi: 7.8,
          mmi: 8.0
        })
      });
    });

    it('should transform OpenWeather data to standardized format', () => {
      // Arrange
      const rawAlert = mockOpenWeatherResponse.alerts[0];

      // Act
      const transformed = dataTransformer.transformWeatherAlert(rawAlert);

      // Assert
      expect(transformed).toMatchObject({
        id: expect.any(String),
        type: 'weather_alert',
        event: 'Tsunami Warning',
        severity: 'extreme',
        senderName: 'NWS San Francisco Bay Area',
        startTime: expect.any(Date),
        endTime: expect.any(Date),
        description: expect.stringContaining('tsunami warning'),
        tags: ['Tsunami', 'Coastal'],
        source: 'openweather'
      });
    });

    it('should validate data integrity during transformation', () => {
      // Arrange
      const invalidEarthquake = {
        ...mockUsgsResponse.features[0],
        properties: {
          ...mockUsgsResponse.features[0].properties,
          mag: null, // Invalid magnitude
          coordinates: ['invalid', 'coordinates'] // Invalid coordinates
        }
      };

      // Act & Assert
      expect(() => dataTransformer.transformEarthquakeData(invalidEarthquake))
        .toThrow('Invalid earthquake data: magnitude must be a number');
    });
  });

  describe('Caching Logic', () => {
    it('should cache API responses with appropriate TTL', async () => {
      // Arrange
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockUsgsResponse)
      } as Response);

      const cacheSetSpy = vi.spyOn(cacheManager, 'set');

      // Act
      await disasterApiService.fetchEarthquakes({
        magnitude: 4.0,
        timeframe: '1day'
      });

      // Assert
      expect(cacheSetSpy).toHaveBeenCalledWith(
        expect.stringMatching(/earthquakes:/),
        expect.any(Object),
        { ttl: 300000 } // 5 minutes TTL
      );
    });

    it('should return cached data when available', async () => {
      // Arrange
      const cachedData = { earthquakes: mockUsgsResponse.features };
      vi.spyOn(cacheManager, 'get').mockResolvedValue(cachedData);

      // Act
      const result = await disasterApiService.fetchEarthquakes({
        magnitude: 4.0,
        timeframe: '1day'
      });

      // Assert
      expect(fetch).not.toHaveBeenCalled();
      expect(result).toEqual(expect.objectContaining({
        earthquakes: expect.any(Array),
        fromCache: true
      }));
    });

    it('should invalidate cache on API errors', async () => {
      // Arrange
      vi.mocked(fetch)
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: () => Promise.resolve(mockUsgsResponse)
        })
        .mockResolvedValueOnce({
          ok: false,
          status: 503,
          statusText: 'Service Unavailable'
        });

      const cacheDeleteSpy = vi.spyOn(cacheManager, 'delete');

      // First call should cache
      await disasterApiService.fetchEarthquakes({ magnitude: 4.0, timeframe: '1day' });

      // Second call should fail and invalidate cache
      await expect(disasterApiService.fetchEarthquakes({ 
        magnitude: 4.0, 
        timeframe: '1day' 
      })).rejects.toThrow();

      // Assert
      expect(cacheDeleteSpy).toHaveBeenCalledWith(
        expect.stringMatching(/earthquakes:/)
      );
    });
  });

  describe('Rate Limit Handling and Fallback Mechanisms', () => {
    it('should implement exponential backoff on rate limits', async () => {
      // Arrange
      vi.mocked(fetch)
        .mockResolvedValueOnce({
          ok: false,
          status: 429,
          headers: new Headers({ 'Retry-After': '60' })
        } as Response)
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: () => Promise.resolve(mockUsgsResponse)
        } as Response);

      const delaySpy = vi.spyOn(disasterApiService, 'delay');

      // Act
      const result = await disasterApiService.fetchEarthquakes({
        magnitude: 4.0,
        timeframe: '1day',
        retryOnRateLimit: true
      });

      // Assert
      expect(delaySpy).toHaveBeenCalledWith(60000); // Should delay 60 seconds
      expect(result).toHaveProperty('earthquakes');
    });

    it('should use fallback data source when primary fails', async () => {
      // Arrange
      vi.mocked(fetch)
        .mockRejectedValueOnce(new Error('Network error'))
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: () => Promise.resolve({
            earthquakes: [mockUsgsResponse.features[0]] // Fallback data
          })
        } as Response);

      // Act
      const result = await disasterApiService.fetchEarthquakes({
        magnitude: 4.0,
        timeframe: '1day',
        useFallback: true
      });

      // Assert
      expect(result).toHaveProperty('earthquakes');
      expect(result.fallbackUsed).toBe(true);
      expect(result.earthquakes).toHaveLength(1);
    });

    it('should track API usage and respect quotas', async () => {
      // Arrange
      const quotaTracker = vi.spyOn(disasterApiService, 'trackApiUsage');

      // Act
      await disasterApiService.fetchEarthquakes({
        magnitude: 4.0,
        timeframe: '1day'
      });

      // Assert
      expect(quotaTracker).toHaveBeenCalledWith({
        service: 'usgs',
        endpoint: 'earthquakes',
        timestamp: expect.any(Date)
      });
    });

    it('should provide graceful degradation when all sources fail', async () => {
      // Arrange
      vi.mocked(fetch).mockRejectedValue(new Error('All sources unavailable'));
      vi.spyOn(cacheManager, 'get').mockResolvedValue(null);

      // Act
      const result = await disasterApiService.fetchEarthquakes({
        magnitude: 4.0,
        timeframe: '1day'
      });

      // Assert
      expect(result).toMatchObject({
        earthquakes: [],
        error: 'All data sources unavailable',
        fallbackUsed: false,
        lastUpdated: null
      });
    });
  });

  describe('Integration Error Scenarios', () => {
    it('should handle malformed JSON responses', async () => {
      // Arrange
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.reject(new SyntaxError('Unexpected token'))
      } as Response);

      // Act & Assert
      await expect(disasterApiService.fetchEarthquakes({
        magnitude: 4.0,
        timeframe: '1day'
      })).rejects.toThrow('Failed to parse API response');
    });

    it('should handle network timeouts', async () => {
      // Arrange
      vi.mocked(fetch).mockImplementation(() => 
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Request timeout')), 100)
        )
      );

      // Act & Assert
      await expect(disasterApiService.fetchEarthquakes({
        magnitude: 4.0,
        timeframe: '1day',
        timeout: 50
      })).rejects.toThrow('Request timeout');
    });

    it('should validate API key authentication', async () => {
      // Arrange
      const serviceWithInvalidKey = new DisasterApiService({
        ...disasterApiService.config,
        openWeatherApiKey: 'invalid-key'
      });

      vi.mocked(fetch).mockResolvedValueOnce({
        ok: false,
        status: 401,
        statusText: 'Unauthorized'
      } as Response);

      // Act & Assert
      await expect(serviceWithInvalidKey.fetchWeatherAlerts({
        latitude: 37.7749,
        longitude: -122.4194,
        radius: 50
      })).rejects.toThrow('Authentication failed');
    });
  });
});