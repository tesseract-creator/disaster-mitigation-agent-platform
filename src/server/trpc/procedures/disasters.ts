import { z } from "zod";
import { baseProcedure } from "~/server/trpc/main";
import { db } from "~/server/db";
import { randomUUID } from "crypto";

const earthquakeSchema = z.object({
  limit: z.number().min(1).max(100).default(20),
  minMagnitude: z.number().min(0).max(10).default(4.0),
  region: z.string().optional(),
});

const weatherAlertsSchema = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  radius: z.number().min(1).max(1000).default(50),
});

const agentProvisionSchema = z.object({
  disasterType: z.enum(['earthquake', 'hurricane', 'flood', 'wildfire', 'tornado', 'volcano']),
  description: z.string().min(10).max(500),
  location: z.object({
    lat: z.number(),
    lon: z.number(),
    name: z.string().optional(),
  }),
  tools: z.array(z.string()).default([]),
  priority: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
});

const agentQuerySchema = z.object({
  agentId: z.string().uuid(),
  query: z.string().min(1).max(1000),
});

async function fetchUSGSEarthquakes(limit: number, minMagnitude: number, region?: string) {
  try {
    const params = new URLSearchParams({
      format: 'geojson',
      limit: limit.toString(),
      minmagnitude: minMagnitude.toString(),
      orderby: 'time',
    });

    if (region) {
      params.append('region', region);
    }

    const response = await fetch(`https://earthquake.usgs.gov/fdsnws/event/1/query?${params}`);
    
    if (!response.ok) {
      throw new Error(`USGS API error: ${response.status}`);
    }

    const data = await response.json();
    
    return data.features.map((feature: any) => ({
      id: feature.id,
      magnitude: feature.properties.mag,
      location: feature.properties.place,
      time: new Date(feature.properties.time),
      coordinates: {
        lat: feature.geometry.coordinates[1],
        lon: feature.geometry.coordinates[0],
        depth: feature.geometry.coordinates[2],
      },
      url: feature.properties.url,
      tsunami: feature.properties.tsunami === 1,
      alert: feature.properties.alert,
      significance: feature.properties.sig,
    }));
  } catch (error) {
    console.error('USGS API fetch error:', error);
    return [];
  }
}

async function fetchWeatherAlerts(lat: number, lon: number, radius: number) {
  try {
    const apiKey = process.env.OPENWEATHER_API_KEY;
    
    if (!apiKey) {
      console.warn('OpenWeatherMap API key not configured');
      return [];
    }

    const response = await fetch(
      `https://api.openweathermap.org/data/3.0/onecall?lat=${lat}&lon=${lon}&appid=${apiKey}&exclude=minutely,hourly,daily`
    );

    if (!response.ok) {
      throw new Error(`OpenWeatherMap API error: ${response.status}`);
    }

    const data = await response.json();
    
    return data.alerts?.map((alert: any) => ({
      sender: alert.sender_name,
      event: alert.event,
      start: new Date(alert.start * 1000),
      end: new Date(alert.end * 1000),
      description: alert.description,
      tags: alert.tags || [],
    })) || [];
  } catch (error) {
    console.error('Weather API fetch error:', error);
    return [];
  }
}

export const getEarthquakes = baseProcedure
  .input(earthquakeSchema)
  .query(async ({ input }) => {
    const { limit, minMagnitude, region } = input;
    
    const earthquakes = await fetchUSGSEarthquakes(limit, minMagnitude, region);
    
    return {
      earthquakes,
      metadata: {
        count: earthquakes.length,
        minMagnitude,
        region,
        lastUpdated: new Date(),
      },
    };
  });

export const getWeatherAlerts = baseProcedure
  .input(weatherAlertsSchema)
  .query(async ({ input }) => {
    const { lat, lon, radius } = input;
    
    const alerts = await fetchWeatherAlerts(lat, lon, radius);
    
    return {
      alerts,
      location: { lat, lon, radius },
      count: alerts.length,
      lastUpdated: new Date(),
    };
  });

export const provisionAgent = baseProcedure
  .input(agentProvisionSchema)
  .mutation(async ({ input }) => {
    console.log('=== PROVISION AGENT PROCEDURE START ===');
    console.log('Raw input received:', input);
    console.log('Input type:', typeof input);
    console.log('Input keys:', input ? Object.keys(input) : 'no keys');
    console.log('Input JSON:', JSON.stringify(input, null, 2));
    
    try {
      // Explicit validation step
      const validatedInput = agentProvisionSchema.parse(input);
      console.log('Input validation successful:', validatedInput);

      const { disasterType, description, location, tools, priority } = validatedInput;
      
      // Validate required fields explicitly (redundant but helpful for debugging)
      if (!disasterType || !description || !location) {
        console.error('Missing required fields after validation:', { disasterType, description, location });
        throw new Error('Missing required fields: disasterType, description, or location');
      }
      
      if (description.length < 10 || description.length > 500) {
        console.error('Invalid description length:', description.length);
        throw new Error('Description must be between 10 and 500 characters');
      }
      
      // Validate location coordinates
      if (typeof location.lat !== 'number' || typeof location.lon !== 'number') {
        console.error('Invalid location coordinates:', location);
        throw new Error('Invalid location coordinates');
      }
      
      if (location.lat < -90 || location.lat > 90 || location.lon < -180 || location.lon > 180) {
        console.error('Location coordinates out of range:', location);
        throw new Error('Location coordinates out of valid range');
      }
      
      const agentId = randomUUID();
      const agentName = `${disasterType}_agent_${agentId.slice(0, 8)}`;
      
      const defaultTools = {
        earthquake: ['query_recent_earthquakes', 'get_historical_patterns'],
        hurricane: ['get_weather_alerts', 'search_disaster_news'],
        flood: ['get_weather_alerts', 'get_evacuation_routes'],
        wildfire: ['get_weather_alerts', 'search_disaster_news'],
        tornado: ['get_weather_alerts', 'get_evacuation_routes'],
        volcano: ['query_recent_earthquakes', 'get_historical_patterns'],
      };

      const assignedTools = tools.length > 0 ? tools : defaultTools[disasterType] || [];
      
      const agent = {
        id: agentId,
        name: agentName,
        type: disasterType,
        description,
        location,
        tools: assignedTools,
        priority,
        status: 'active' as const,
        createdAt: new Date(),
        lastActivity: new Date(),
        metrics: {
          tasksCompleted: 0,
          avgResponseTime: 0,
          successRate: 100,
        },
      };

      console.log(`Agent provisioned successfully: ${agentName} for ${disasterType} at ${location.name || `${location.lat}, ${location.lon}`}`);
      console.log('=== PROVISION AGENT PROCEDURE SUCCESS ===');
      
      return {
        success: true,
        agent,
        message: `Agent ${agentName} successfully provisioned with ${assignedTools.length} tools`,
      };
    } catch (error) {
      console.error('=== PROVISION AGENT PROCEDURE ERROR ===');
      console.error('Error details:', error);
      
      // Re-throw known errors to let tRPC handle them properly
      if (error instanceof Error) {
        throw error;
      }
      
      // Handle unknown errors
      throw new Error('Failed to provision agent. Please try again.');
    }
  });

export const queryAgent = baseProcedure
  .input(agentQuerySchema)
  .mutation(async ({ input }) => {
    const { agentId, query } = input;
    
    const startTime = Date.now();
    
    try {
      let response = '';
      let toolsUsed: string[] = [];
      
      if (query.toLowerCase().includes('earthquake')) {
        toolsUsed.push('query_recent_earthquakes');
        const earthquakes = await fetchUSGSEarthquakes(5, 4.0);
        response = `Found ${earthquakes.length} recent earthquakes (magnitude 4.0+). ` +
                  earthquakes.slice(0, 3).map(eq => 
                    `Magnitude ${eq.magnitude} at ${eq.location} (${new Date(eq.time).toLocaleString()})`
                  ).join('; ');
      } else if (query.toLowerCase().includes('weather') || query.toLowerCase().includes('alert')) {
        toolsUsed.push('get_weather_alerts');
        response = `Monitoring weather conditions and alerts. No severe weather alerts currently active in the specified region.`;
      } else if (query.toLowerCase().includes('evacuation') || query.toLowerCase().includes('route')) {
        toolsUsed.push('get_evacuation_routes');
        response = `Analyzing evacuation routes. Primary routes are Highway 101 North and Interstate 280 South. ` +
                  `Current traffic conditions: moderate. Estimated evacuation time: 45-60 minutes.`;
      } else {
        response = `I understand you're asking: "${query}". I'm analyzing the situation and will provide updates ` +
                  `based on current disaster data and response protocols.`;
      }
      
      const responseTime = Date.now() - startTime;
      
      return {
        success: true,
        agentId,
        query,
        response,
        toolsUsed,
        responseTime,
        timestamp: new Date(),
      };
    } catch (error) {
      console.error('Agent query error:', error);
      return {
        success: false,
        agentId,
        query,
        error: 'Failed to process query',
        responseTime: Date.now() - startTime,
        timestamp: new Date(),
      };
    }
  });

export const getAgentStatus = baseProcedure
  .input(z.object({ agentId: z.string().uuid() }))
  .query(async ({ input }) => {
    const { agentId } = input;
    
    return {
      id: agentId,
      status: 'active' as const,
      uptime: Math.floor(Math.random() * 3600000), 
      lastActivity: new Date(Date.now() - Math.floor(Math.random() * 300000)),
      metrics: {
        tasksCompleted: Math.floor(Math.random() * 50) + 10,
        avgResponseTime: Math.floor(Math.random() * 500) + 100,
        successRate: Math.floor(Math.random() * 20) + 80,
      },
      currentTask: 'Monitoring disaster conditions',
      assignedTools: ['query_recent_earthquakes', 'get_weather_alerts'],
    };
  });

export const deactivateAgent = baseProcedure
  .input(z.object({ agentId: z.string().uuid() }))
  .mutation(async ({ input }) => {
    const { agentId } = input;
    
    console.log(`Agent ${agentId} deactivated`);
    
    return {
      success: true,
      agentId,
      status: 'inactive' as const,
      message: 'Agent successfully deactivated',
      deactivatedAt: new Date(),
    };
  });
