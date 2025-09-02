import type { 
  FunctionalRegion,
  HeatmapPoint, 
  SprayPoint, 
  VisualizationOptions,
  DensityResult,
  MapBounds
} from '../types';

export class VisualizationService {
  
  /**
   * Generate heatmap data based on functional regions and their properties
   */
  static generateRegionHeatmapData(regions: FunctionalRegion[]): HeatmapPoint[] {
    const heatPoints: HeatmapPoint[] = [];
    
    regions.forEach(region => {
      if (region.properties.centroid) {
        const [lon, lat] = region.properties.centroid.coordinates;
        
        // Weight by region density and POI count
        const densityWeight = region.properties.density || 1;
        const countWeight = Math.log(region.pois.length + 1); // Logarithmic scaling
        const intensity = Math.min(densityWeight * countWeight / 10, 3); // Cap at 3x intensity
        
        heatPoints.push({
          lat,
          lng: lon,
          alt: intensity
        });
      }
    });

    return heatPoints;
  }

  /**
   * Generate Voronoi diagram based on region centroids
   */
  static generateVoronoiDiagram(
    regions: FunctionalRegion[],
    bounds: MapBounds | null = null,
    pointMode: 'centroids' | 'pois' = 'centroids'
  ): Array<{
    regionId: string;
    polygon: number[][];
    color: string;
    poiCount: number;
    centroid: { lat: number; lon: number };
  }> {
    // Get seed points based on mode
    const seedPoints: Array<{ lat: number; lon: number; regionId: string; color: string; poiCount: number }> = [];
    
    if (pointMode === 'centroids') {
      regions.forEach((region, index) => {
        if (region.properties.centroid) {
          const [lon, lat] = region.properties.centroid.coordinates;
          const regionColors = [
            '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7',
            '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9'
          ];
          const color = regionColors[index % regionColors.length];
          
          seedPoints.push({
            lat,
            lon,
            regionId: region.id,
            color,
            poiCount: region.pois.length
          });
        }
      });
    } else {
      // Use POI points directly
      regions.forEach((region, regionIndex) => {
        const regionColors = [
          '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7',
          '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9'
        ];
        const color = regionColors[regionIndex % regionColors.length];
        
        region.pois.forEach((poi, poiIndex) => {
          seedPoints.push({
            lat: poi.lat,
            lon: poi.lon,
            regionId: `${region.id}-poi-${poiIndex}`,
            color,
            poiCount: 1
          });
        });
      });
    }

    if (seedPoints.length === 0) return [];

    // Calculate bounds if not provided
    let actualBounds: MapBounds;
    if (bounds) {
      actualBounds = bounds;
    } else {
      const lats = seedPoints.map(p => p.lat);
      const lons = seedPoints.map(p => p.lon);
      const padding = 0.01;
      
      actualBounds = {
        north: Math.max(...lats) + padding,
        south: Math.min(...lats) - padding,
        east: Math.max(...lons) + padding,
        west: Math.min(...lons) - padding
      };
    }

    // Generate Voronoi cells using a simplified grid-based approach
    const gridSize = 100;
    const latStep = (actualBounds.north - actualBounds.south) / gridSize;
    const lonStep = (actualBounds.east - actualBounds.west) / gridSize;
    
    const voronoiCells: Map<string, Array<{ lat: number; lon: number }>> = new Map();
    
    // Initialize cells
    seedPoints.forEach(point => {
      voronoiCells.set(point.regionId, []);
    });

    // For each grid point, find the nearest seed point
    for (let i = 0; i <= gridSize; i++) {
      for (let j = 0; j <= gridSize; j++) {
        const lat = actualBounds.south + i * latStep;
        const lon = actualBounds.west + j * lonStep;
        
        let minDistance = Infinity;
        let nearestSeed = seedPoints[0];
        
        seedPoints.forEach(seed => {
          const distance = Math.sqrt(
            Math.pow(lat - seed.lat, 2) + Math.pow(lon - seed.lon, 2)
          );
          
          if (distance < minDistance) {
            minDistance = distance;
            nearestSeed = seed;
          }
        });
        
        voronoiCells.get(nearestSeed.regionId)?.push({ lat, lon });
      }
    }

    // Convert to polygons and return
    const voronoiPolygons: Array<{
      regionId: string;
      polygon: number[][];
      color: string;
      poiCount: number;
      centroid: { lat: number; lon: number };
    }> = [];

    seedPoints.forEach(seed => {
      const cellPoints = voronoiCells.get(seed.regionId) || [];
      
      if (cellPoints.length > 0) {
        // Create a convex hull or boundary polygon
        const polygon = this.createConvexHull(cellPoints);
        
        if (polygon.length >= 3) {
          voronoiPolygons.push({
            regionId: seed.regionId,
            polygon: polygon.map(p => [p.lon, p.lat]),
            color: seed.color,
            poiCount: seed.poiCount,
            centroid: { lat: seed.lat, lon: seed.lon }
          });
        }
      }
    });

    return voronoiPolygons;
  }

  /**
   * Create a simplified convex hull from points
   */
  private static createConvexHull(points: Array<{ lat: number; lon: number }>): Array<{ lat: number; lon: number }> {
    if (points.length < 3) return points;

    // Find the bottom-most point
    const bottom = points.reduce((min, p) => p.lat < min.lat ? p : min);
    
    // Sort points by polar angle relative to bottom point
    const sorted = points
      .filter(p => p !== bottom)
      .sort((a, b) => {
        const angleA = Math.atan2(a.lat - bottom.lat, a.lon - bottom.lon);
        const angleB = Math.atan2(b.lat - bottom.lat, b.lon - bottom.lon);
        return angleA - angleB;
      });

    // Use gift wrapping algorithm for convex hull
    const hull = [bottom];
    let current = bottom;
    
    do {
      let next = sorted[0] || bottom;
      
      for (const point of sorted) {
        if (point === current) continue;
        
        const cross = this.crossProduct(current, next, point);
        if (cross > 0 || (cross === 0 && this.distance(current, point) > this.distance(current, next))) {
          next = point;
        }
      }
      
      if (next !== bottom) {
        hull.push(next);
        current = next;
      } else {
        break;
      }
    } while (hull.length < points.length && current !== bottom);

    return hull.length >= 3 ? hull : points.slice(0, 8); // Fallback to first 8 points
  }

  /**
   * Calculate cross product for orientation
   */
  private static crossProduct(
    o: { lat: number; lon: number },
    a: { lat: number; lon: number },
    b: { lat: number; lon: number }
  ): number {
    return (a.lat - o.lat) * (b.lon - o.lon) - (a.lon - o.lon) * (b.lat - o.lat);
  }

  /**
   * Calculate distance between two points
   */
  private static distance(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
    return Math.sqrt(Math.pow(a.lat - b.lat, 2) + Math.pow(a.lon - b.lon, 2));
  }

  /**
   * Generate spray effects that cover region areas with region-matching colors
   */
  static generateRegionSprayPoints(
    regions: FunctionalRegion[], 
    density: number = 1.0
  ): SprayPoint[] {
    const sprayPoints: SprayPoint[] = [];

    regions.forEach((region, regionIndex) => {
      if (!region.geometry || region.geometry.type !== 'Polygon') return;
      
      const coordinates = region.geometry.coordinates[0];
      const poiCount = region.pois.length;
      
      // Get region color that matches the map regions (same as MapComponent getRegionStyle)
      const regionColors = [
        '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7',
        '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9'
      ];
      const regionColor = regionColors[regionIndex % regionColors.length];
      
      // Calculate spray density based on POI count (more POIs = denser spray)
      const sprayCount = Math.floor(density * poiCount * 15); // Scale directly with POI count
      
      // Generate points within the actual region polygon
      for (let i = 0; i < sprayCount; i++) {
        const point = this.generatePointInPolygon(coordinates);
        
        if (point) {
          sprayPoints.push({
            x: point.lon,
            y: point.lat,
            intensity: Math.random() * 0.7 + 0.3, // Higher base intensity
            color: regionColor,
            size: Math.random() * 3 + 2 // Varied sizes
          });
        }
      }
    });

    return sprayPoints;
  }

  /**
   * Generate a random point inside a polygon using rejection sampling
   */
  private static generatePointInPolygon(coordinates: number[][]): { lat: number; lon: number } | null {
    if (coordinates.length < 3) return null;
    
    // Find bounding box of polygon
    const lats = coordinates.map(coord => coord[1]);
    const lons = coordinates.map(coord => coord[0]);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLon = Math.min(...lons);
    const maxLon = Math.max(...lons);
    
    // Try up to 50 times to find a point inside the polygon
    for (let attempt = 0; attempt < 50; attempt++) {
      const lat = minLat + Math.random() * (maxLat - minLat);
      const lon = minLon + Math.random() * (maxLon - minLon);
      
      if (this.isPointInPolygon(lat, lon, coordinates)) {
        return { lat, lon };
      }
    }
    
    // Fallback to centroid if no point found
    const centroidLat = lats.reduce((a, b) => a + b, 0) / lats.length;
    const centroidLon = lons.reduce((a, b) => a + b, 0) / lons.length;
    return { lat: centroidLat, lon: centroidLon };
  }

  /**
   * Point-in-polygon test using ray casting algorithm
   */
  private static isPointInPolygon(lat: number, lon: number, coordinates: number[][]): boolean {
    let inside = false;
    
    for (let i = 0, j = coordinates.length - 1; i < coordinates.length; j = i++) {
      const xi = coordinates[i][0]; // lon
      const yi = coordinates[i][1]; // lat
      const xj = coordinates[j][0]; // lon
      const yj = coordinates[j][1]; // lat
      
      if (((yi > lat) !== (yj > lat)) && (lon < (xj - xi) * (lat - yi) / (yj - yi) + xi)) {
        inside = !inside;
      }
    }
    
    return inside;
  }

  /**
   * Generate density grid based on functional regions rather than POIs
   */
  static generateRegionDensityGrid(
    regions: FunctionalRegion[],
    mapBounds: MapBounds | null = null,
    gridSize: number = 30
  ): DensityResult {
    // Calculate bounds from region data if not provided
    let actualBounds: MapBounds;
    if (mapBounds) {
      actualBounds = mapBounds;
    } else {
      // Calculate bounds from all region centroids
      const centroids = regions
        .map(r => r.properties.centroid)
        .filter(Boolean) as Array<{ coordinates: [number, number] }>;
      
      if (centroids.length === 0) {
        return {
          grid: [],
          bounds: { north: 0, south: 0, east: 0, west: 0 },
          cellSize: 0,
          maxDensity: 0
        };
      }
      
      const lats = centroids.map(c => c.coordinates[1]);
      const lons = centroids.map(c => c.coordinates[0]);
      const padding = 0.01; // Add some padding around the data
      
      actualBounds = {
        north: Math.max(...lats) + padding,
        south: Math.min(...lats) - padding,
        east: Math.max(...lons) + padding,
        west: Math.min(...lons) - padding
      };
    }
    
    const latRange = actualBounds.north - actualBounds.south;
    const lonRange = actualBounds.east - actualBounds.west;
    
    const cellSizeLat = latRange / gridSize;
    const cellSizeLon = lonRange / gridSize;
    
    const grid: number[][] = Array(gridSize).fill(null).map(() => Array(gridSize).fill(0));
    
    // Count regions and their influence in each grid cell
    for (let i = 0; i < gridSize; i++) {
      for (let j = 0; j < gridSize; j++) {
        const gridLat = actualBounds.south + (i + 0.5) * cellSizeLat;
        const gridLon = actualBounds.west + (j + 0.5) * cellSizeLon;
        
        let totalInfluence = 0;
        
        regions.forEach(region => {
          if (!region.properties.centroid) return;
          
          const [regionLon, regionLat] = region.properties.centroid.coordinates;
          const distance = Math.sqrt(
            Math.pow(regionLat - gridLat, 2) + Math.pow(regionLon - gridLon, 2)
          );
          
          // Region influence decreases with distance
          const maxInfluenceDistance = 0.01; // ~1km in degrees
          if (distance < maxInfluenceDistance) {
            const influence = (region.properties.density || 1) * 
                            Math.exp(-distance / (maxInfluenceDistance / 3));
            totalInfluence += influence;
          }
        });
        
        grid[i][j] = totalInfluence;
      }
    }
    
    const maxDensity = Math.max(...grid.flat());
    
    return {
      grid,
      bounds: actualBounds,
      cellSize: Math.max(cellSizeLat, cellSizeLon) * 111320,
      maxDensity
    };
  }

  /**
   * Generate region boundary strength visualization
   */
  static generateRegionBoundaryStrength(regions: FunctionalRegion[]): {
    points: Array<{ lat: number; lon: number; strength: number; color: string }>;
  } {
    const boundaryPoints: Array<{ lat: number; lon: number; strength: number; color: string }> = [];
    
    regions.forEach(region => {
      if (!region.geometry || region.geometry.type !== 'Polygon') return;
      
      const coordinates = region.geometry.coordinates[0];
      const regionStrength = Math.log(region.pois.length + 1) / 5; // Normalize strength
      const regionColor = this.getRegionCategoryColor(region.properties.dominantCategory);
      
      // Sample points along the boundary
      for (let i = 0; i < coordinates.length - 1; i += Math.max(1, Math.floor(coordinates.length / 20))) {
        const [lon, lat] = coordinates[i];
        
        boundaryPoints.push({
          lat,
          lon,
          strength: regionStrength,
          color: regionColor
        });
      }
    });
    
    return { points: boundaryPoints };
  }

  /**
   * Generate contour data based on region influence fields
   */
  static generateRegionInfluenceContours(
    regions: FunctionalRegion[],
    bounds: MapBounds | null = null,
    levels: number = 4
  ): Array<{ level: number; points: Array<{ lat: number; lon: number }> }> {
    const densityResult = this.generateRegionDensityGrid(regions, bounds, 25);
    const { grid } = densityResult;
    const contours: Array<{ level: number; points: Array<{ lat: number; lon: number }> }> = [];
    
    const maxDensity = densityResult.maxDensity;
    const latStep = (densityResult.bounds.north - densityResult.bounds.south) / grid.length;
    const lonStep = (densityResult.bounds.east - densityResult.bounds.west) / grid[0].length;
    
    // Generate contour levels
    for (let level = 1; level <= levels; level++) {
      const threshold = (level / levels) * maxDensity;
      const points: Array<{ lat: number; lon: number }> = [];
      
      for (let i = 1; i < grid.length - 1; i++) {
        for (let j = 1; j < grid[i].length - 1; j++) {
          const currentValue = grid[i][j];
          
          // Check if this point is near the contour level
          if (Math.abs(currentValue - threshold) < threshold * 0.1) {
            const lat = densityResult.bounds.south + (i + 0.5) * latStep;
            const lon = densityResult.bounds.west + (j + 0.5) * lonStep;
            
            points.push({ lat, lon });
          }
        }
      }
      
      if (points.length > 0) {
        contours.push({ level, points });
      }
    }
    
    return contours;
  }

  /**
   * Generate region quality/confidence visualization
   */
  static generateRegionQualityIndicators(regions: FunctionalRegion[]): Array<{
    lat: number;
    lon: number;
    quality: number;
    size: number;
    color: string;
  }> {
    return regions.map(region => {
      if (!region.properties.centroid) return null;
      
      const [lon, lat] = region.properties.centroid.coordinates;
      
      // Calculate quality score based on multiple factors
      const poiCount = region.pois.length;
      const density = region.properties.density || 0;
      const area = region.properties.area || 0;
      
      // Quality score: balance of size, density, and POI count
      let quality = 0;
      if (poiCount >= 5) quality += 0.3; // Minimum POI threshold
      if (density > 10) quality += 0.3; // Good density
      if (area > 0.1 && area < 10) quality += 0.2; // Reasonable size
      if (region.properties.dominantCategory) quality += 0.2; // Has clear category
      
      const size = Math.max(8, Math.min(25, poiCount * 1.5)); // Size based on POI count
      const color = this.getQualityColor(quality);
      
      return { lat, lon, quality, size, color };
    }).filter(Boolean) as Array<{ lat: number; lon: number; quality: number; size: number; color: string }>;
  }

  private static gaussianRandom(): number {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  }

  private static getRegionCategoryColor(category?: string): string {
    const colorMap: Record<string, string> = {
      'food_beverage': '#FF6B6B',
      'shopping': '#4ECDC4',
      'tourism_leisure': '#45B7D1',
      'public_services': '#96CEB4',
      'healthcare': '#F38BA8',
      'transportation': '#A8DADC',
      'financial': '#F4A261',
      'business_professional': '#E76F51'
    };
    
    return colorMap[category || ''] || '#9E9E9E';
  }

  private static getQualityColor(quality: number): string {
    if (quality >= 0.8) return '#4CAF50'; // High quality - green
    if (quality >= 0.6) return '#FF9800'; // Medium quality - orange
    if (quality >= 0.4) return '#FF5722'; // Low quality - red
    return '#9E9E9E'; // Very low quality - grey
  }

  static createVisualizationStyles(options: VisualizationOptions) {
    return {
      heatmap: {
        radius: 30,
        blur: 20,
        maxZoom: 18,
        gradient: {
          0.0: '#313695',
          0.1: '#4575b4',
          0.2: '#74add1',
          0.3: '#abd9e9',
          0.4: '#e0f3f8',
          0.5: '#ffffcc',
          0.6: '#fee090',
          0.7: '#fdae61',
          0.8: '#f46d43',
          0.9: '#d73027',
          1.0: '#a50026'
        }
      },
      spray: {
        fillOpacity: options.sprayOpacity,
        strokeOpacity: options.sprayOpacity * 0.8,
        strokeWidth: 0.5
      },
      region: {
        fillOpacity: options.regionOpacity,
        strokeOpacity: options.regionOpacity * 0.8,
        strokeWidth: 2
      },
      poi: {
        fillOpacity: options.poiOpacity,
        strokeOpacity: options.poiOpacity * 0.8,
        strokeWidth: 1
      }
    };
  }
} 