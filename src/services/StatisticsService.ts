import type { POI, FunctionalRegion, MapBounds } from '../types';

export interface AdvancedStatistics {
  spatialMetrics: {
    nearestNeighborIndex: number;
    nearestNeighborZScore: number;
    spatialAutocorrelation: number;
    dispersalIndex: number;
  };
  regionMetrics: {
    averageCompactness: number;
    regionSizeVariation: number;
    coverageEfficiency: number;
    boundaryComplexity: number;
  };
  clusteringQuality: {
    silhouetteScore: number;
    intraClusterDistance: number;
    interClusterDistance: number;
    clusteringEfficiency: number;
  };
  distributionAnalysis: {
    poisPerRegion: {
      mean: number;
      median: number;
      standardDeviation: number;
      min: number;
      max: number;
    };
    regionAreas: {
      mean: number;
      median: number;
      standardDeviation: number;
      totalCoverage: number;
    };
    densityMetrics: {
      averageDensity: number;
      densityVariation: number;
      hotspotCount: number;
    };
  };
  categoryAnalysis: {
    dominantCategories: Array<{ category: string; percentage: number; regionCount: number }>;
    categoryMixing: number;
    spatialSegregation: number;
  };
}

export class StatisticsService {
  
  /**
   * Generate comprehensive advanced statistics for POI and region analysis
   */
  static generateAdvancedStatistics(
    pois: POI[], 
    regions: FunctionalRegion[], 
    bounds?: MapBounds
  ): AdvancedStatistics {
    
    return {
      spatialMetrics: this.calculateSpatialMetrics(pois, bounds),
      regionMetrics: this.calculateRegionMetrics(regions, bounds),
      clusteringQuality: this.calculateClusteringQuality(pois, regions),
      distributionAnalysis: this.calculateDistributionAnalysis(pois, regions),
      categoryAnalysis: this.calculateCategoryAnalysis(pois, regions)
    };
  }

  /**
   * Calculate spatial distribution metrics
   */
  private static calculateSpatialMetrics(pois: POI[], bounds?: MapBounds): AdvancedStatistics['spatialMetrics'] {
    if (pois.length < 2) {
      return {
        nearestNeighborIndex: 0,
        nearestNeighborZScore: 0,
        spatialAutocorrelation: 0,
        dispersalIndex: 0
      };
    }

    // Calculate nearest neighbour distances
    const nearestDistances = pois.map(poi => {
      let minDistance = Infinity;
      
      pois.forEach(otherPoi => {
        if (poi.id !== otherPoi.id) {
          const distance = this.calculateDistance(poi.lat, poi.lon, otherPoi.lat, otherPoi.lon);
          if (distance < minDistance) {
            minDistance = distance;
          }
        }
      });
      
      return minDistance;
    });

    const observedMeanDistance = nearestDistances.reduce((sum, d) => sum + d, 0) / nearestDistances.length;
    
    // Calculate area for density
    const area = bounds ? 
      this.calculateBoundsArea(bounds) : 
      this.calculatePointsArea(pois);
    
    const density = pois.length / area;
    const expectedMeanDistance = 1 / (2 * Math.sqrt(density));
    
    const nearestNeighborIndex = observedMeanDistance / expectedMeanDistance;
    
    // Calculate Z-score
    const standardError = 0.26136 / Math.sqrt(pois.length * density);
    const nearestNeighborZScore = (observedMeanDistance - expectedMeanDistance) / standardError;

    // Simple spatial autocorrelation (Moran's I approximation)
    const spatialAutocorrelation = this.calculateSpatialAutocorrelation(pois);

    // Dispersal index (ratio of observed to random distribution)
    const dispersalIndex = this.calculateDispersalIndex(pois, area);

    return {
      nearestNeighborIndex,
      nearestNeighborZScore,
      spatialAutocorrelation,
      dispersalIndex
    };
  }

  /**
   * Calculate region-based metrics
   */
  private static calculateRegionMetrics(regions: FunctionalRegion[], bounds?: MapBounds): AdvancedStatistics['regionMetrics'] {
    if (regions.length === 0) {
      return {
        averageCompactness: 0,
        regionSizeVariation: 0,
        coverageEfficiency: 0,
        boundaryComplexity: 0
      };
    }

    // Calculate compactness for each region (isoperimetric quotient)
    const compactnessList = regions.map(region => {
      if (!region.properties.area || !region.geometry) return 0;
      
      const area = region.properties.area;
      const perimeter = this.calculatePerimeter(region.geometry);
      
      // Isoperimetric quotient: 4π * area / perimeter²
      return (4 * Math.PI * area) / (perimeter * perimeter);
    });

    const averageCompactness = compactnessList.reduce((sum, c) => sum + c, 0) / compactnessList.length;

    // Region size variation (coefficient of variation)
    const areas = regions.map(r => r.properties.area || 0);
    const meanArea = areas.reduce((sum, a) => sum + a, 0) / areas.length;
    const variance = areas.reduce((sum, a) => sum + Math.pow(a - meanArea, 2), 0) / areas.length;
    const regionSizeVariation = Math.sqrt(variance) / meanArea;

    // Coverage efficiency
    const totalRegionArea = areas.reduce((sum, a) => sum + a, 0);
    const totalBoundsArea = bounds ? this.calculateBoundsArea(bounds) : totalRegionArea;
    const coverageEfficiency = totalRegionArea / totalBoundsArea;

    // Boundary complexity (average perimeter to area ratio)
    const boundaryComplexity = regions.reduce((sum, region) => {
      if (!region.properties.area || !region.geometry) return sum;
      const perimeter = this.calculatePerimeter(region.geometry);
      return sum + (perimeter / Math.sqrt(region.properties.area));
    }, 0) / regions.length;

    return {
      averageCompactness,
      regionSizeVariation,
      coverageEfficiency,
      boundaryComplexity
    };
  }

  /**
   * Calculate clustering quality metrics
   */
  private static calculateClusteringQuality(pois: POI[], regions: FunctionalRegion[]): AdvancedStatistics['clusteringQuality'] {
    if (regions.length === 0 || pois.length === 0) {
      return {
        silhouetteScore: 0,
        intraClusterDistance: 0,
        interClusterDistance: 0,
        clusteringEfficiency: 0
      };
    }

    // Calculate intra-cluster distances (within regions)
    let totalIntraDistance = 0;
    let intraCount = 0;

    regions.forEach(region => {
      const regionPois = region.pois;
      if (regionPois.length > 1) {
        for (let i = 0; i < regionPois.length; i++) {
          for (let j = i + 1; j < regionPois.length; j++) {
            const distance = this.calculateDistance(
              regionPois[i].lat, regionPois[i].lon,
              regionPois[j].lat, regionPois[j].lon
            );
            totalIntraDistance += distance;
            intraCount++;
          }
        }
      }
    });

    const intraClusterDistance = intraCount > 0 ? totalIntraDistance / intraCount : 0;

    // Calculate inter-cluster distances (between region centroids)
    let totalInterDistance = 0;
    let interCount = 0;

    for (let i = 0; i < regions.length; i++) {
      for (let j = i + 1; j < regions.length; j++) {
        const centroid1 = regions[i].properties.centroid;
        const centroid2 = regions[j].properties.centroid;
        
        if (centroid1 && centroid2) {
          const distance = this.calculateDistance(
            centroid1.coordinates[1], centroid1.coordinates[0],
            centroid2.coordinates[1], centroid2.coordinates[0]
          );
          totalInterDistance += distance;
          interCount++;
        }
      }
    }

    const interClusterDistance = interCount > 0 ? totalInterDistance / interCount : 0;

    // Simple silhouette approximation
    const silhouetteScore = interClusterDistance > 0 ? 
      (interClusterDistance - intraClusterDistance) / Math.max(interClusterDistance, intraClusterDistance) : 0;

    // Clustering efficiency (ratio of inter to intra distances)
    const clusteringEfficiency = intraClusterDistance > 0 ? interClusterDistance / intraClusterDistance : 0;

    return {
      silhouetteScore,
      intraClusterDistance,
      interClusterDistance,
      clusteringEfficiency
    };
  }

  /**
   * Calculate distribution analysis
   */
  private static calculateDistributionAnalysis(pois: POI[], regions: FunctionalRegion[]): AdvancedStatistics['distributionAnalysis'] {
    // POIs per region statistics
    const poisPerRegion = regions.map(r => r.pois.length);
    const poisMean = poisPerRegion.reduce((sum, count) => sum + count, 0) / poisPerRegion.length;
    const poisMedian = this.calculateMedian(poisPerRegion);
    const poisStdDev = Math.sqrt(
      poisPerRegion.reduce((sum, count) => sum + Math.pow(count - poisMean, 2), 0) / poisPerRegion.length
    );

    // Region areas statistics
    const areas = regions.map(r => r.properties.area || 0);
    const areasMean = areas.reduce((sum, area) => sum + area, 0) / areas.length;
    const areasMedian = this.calculateMedian(areas);
    const areasStdDev = Math.sqrt(
      areas.reduce((sum, area) => sum + Math.pow(area - areasMean, 2), 0) / areas.length
    );
    const totalCoverage = areas.reduce((sum, area) => sum + area, 0);

    // Density metrics
    const densities = regions.map(r => r.properties.density || 0);
    const averageDensity = densities.reduce((sum, density) => sum + density, 0) / densities.length;
    const densityVariation = Math.sqrt(
      densities.reduce((sum, density) => sum + Math.pow(density - averageDensity, 2), 0) / densities.length
    ) / averageDensity;
    
    // Count hotspots (regions with density > 1.5 * average)
    const hotspotThreshold = averageDensity * 1.5;
    const hotspotCount = densities.filter(d => d > hotspotThreshold).length;

    return {
      poisPerRegion: {
        mean: poisMean || 0,
        median: poisMedian || 0,
        standardDeviation: poisStdDev || 0,
        min: Math.min(...poisPerRegion) || 0,
        max: Math.max(...poisPerRegion) || 0
      },
      regionAreas: {
        mean: areasMean || 0,
        median: areasMedian || 0,
        standardDeviation: areasStdDev || 0,
        totalCoverage: totalCoverage || 0
      },
      densityMetrics: {
        averageDensity: averageDensity || 0,
        densityVariation: densityVariation || 0,
        hotspotCount: hotspotCount || 0
      }
    };
  }

  /**
   * Calculate category analysis
   */
  private static calculateCategoryAnalysis(pois: POI[], regions: FunctionalRegion[]): AdvancedStatistics['categoryAnalysis'] {
    // Find dominant categories
    const categoryRegionCount: Record<string, number> = {};
    const totalRegions = regions.length;

    regions.forEach(region => {
      if (region.properties.dominantCategory) {
        categoryRegionCount[region.properties.dominantCategory] = 
          (categoryRegionCount[region.properties.dominantCategory] || 0) + 1;
      }
    });

    const dominantCategories = Object.entries(categoryRegionCount)
      .map(([category, count]) => ({
        category,
        percentage: (count / totalRegions) * 100,
        regionCount: count
      }))
      .sort((a, b) => b.percentage - a.percentage);

    // Category mixing (Shannon diversity index)
    const categoryMixing = this.calculateShannonDiversity(dominantCategories.map(d => d.regionCount));

    // Spatial segregation (simplified measure)
    const spatialSegregation = this.calculateSpatialSegregation(regions);

    return {
      dominantCategories,
      categoryMixing,
      spatialSegregation
    };
  }

  // Helper methods
  private static calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Earth's radius in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  }

  private static calculateBoundsArea(bounds: MapBounds): number {
    const latDiff = bounds.north - bounds.south;
    const lonDiff = bounds.east - bounds.west;
    return latDiff * lonDiff * 12100; // Approximate km² conversion
  }

  private static calculatePointsArea(pois: POI[]): number {
    const lats = pois.map(p => p.lat);
    const lons = pois.map(p => p.lon);
    const latRange = Math.max(...lats) - Math.min(...lats);
    const lonRange = Math.max(...lons) - Math.min(...lons);
    return latRange * lonRange * 12100;
  }

  private static calculatePerimeter(geometry: { type: string; coordinates: number[][][] }): number {
    if (!geometry || geometry.type !== 'Polygon') return 0;
    
    const coordinates = geometry.coordinates[0];
    let perimeter = 0;
    
    for (let i = 0; i < coordinates.length - 1; i++) {
      const [lon1, lat1] = coordinates[i];
      const [lon2, lat2] = coordinates[i + 1];
      perimeter += this.calculateDistance(lat1, lon1, lat2, lon2);
    }
    
    return perimeter;
  }

  private static calculateMedian(values: number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  }

  private static calculateSpatialAutocorrelation(pois: POI[]): number {
    // Simplified Moran's I calculation
    if (pois.length < 3) return 0;
    
    const categories = [...new Set(pois.map(p => p.category))];
    if (categories.length < 2) return 0;
    
    // Use binary category similarity as a simple measure
    let autocorrelation = 0;
    let weightSum = 0;
    
    for (let i = 0; i < pois.length; i++) {
      for (let j = 0; j < pois.length; j++) {
        if (i !== j) {
          const distance = this.calculateDistance(pois[i].lat, pois[i].lon, pois[j].lat, pois[j].lon);
          const weight = distance > 0 ? 1 / distance : 0;
          const similarity = pois[i].category === pois[j].category ? 1 : 0;
          
          autocorrelation += weight * similarity;
          weightSum += weight;
        }
      }
    }
    
    return weightSum > 0 ? autocorrelation / weightSum : 0;
  }

  private static calculateDispersalIndex(pois: POI[], area: number): number {
    // Clark-Evans index variation
    const density = pois.length / area;
    const expectedSpacing = 1 / (2 * Math.sqrt(density));
    
    let totalSpacing = 0;
    let count = 0;
    
    for (let i = 0; i < Math.min(pois.length, 100); i++) { // Sample to avoid O(n²)
      let minDistance = Infinity;
      for (let j = 0; j < pois.length; j++) {
        if (i !== j) {
          const distance = this.calculateDistance(pois[i].lat, pois[i].lon, pois[j].lat, pois[j].lon);
          if (distance < minDistance) {
            minDistance = distance;
          }
        }
      }
      totalSpacing += minDistance;
      count++;
    }
    
    const observedSpacing = count > 0 ? totalSpacing / count : 0;
    return expectedSpacing > 0 ? observedSpacing / expectedSpacing : 0;
  }

  private static calculateShannonDiversity(counts: number[]): number {
    const total = counts.reduce((sum, count) => sum + count, 0);
    if (total === 0) return 0;
    
    return -counts.reduce((sum, count) => {
      if (count === 0) return sum;
      const proportion = count / total;
      return sum + proportion * Math.log(proportion);
    }, 0);
  }

  private static calculateSpatialSegregation(regions: FunctionalRegion[]): number {
    // Calculate how spatially separated different categories are
    if (regions.length < 2) return 0;
    
    const categories = [...new Set(regions.map(r => r.properties.dominantCategory).filter(Boolean))];
    if (categories.length < 2) return 0;
    
    let segregationSum = 0;
    let pairCount = 0;
    
    for (let i = 0; i < regions.length; i++) {
      for (let j = i + 1; j < regions.length; j++) {
        const centroid1 = regions[i].properties.centroid;
        const centroid2 = regions[j].properties.centroid;
        
        if (centroid1 && centroid2) {
          const distance = this.calculateDistance(
            centroid1.coordinates[1], centroid1.coordinates[0],
            centroid2.coordinates[1], centroid2.coordinates[0]
          );
          
          const categorySame = regions[i].properties.dominantCategory === regions[j].properties.dominantCategory;
          segregationSum += categorySame ? distance : -distance;
          pairCount++;
        }
      }
    }
    
    return pairCount > 0 ? segregationSum / pairCount : 0;
  }
} 