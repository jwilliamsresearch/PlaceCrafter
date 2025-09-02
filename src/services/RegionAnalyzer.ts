import * as turf from '@turf/turf';
import type { POI, FunctionalRegion, AnalysisConfig, ClusterResult, Point, Polygon } from '../types';

export class RegionAnalyzer {
  
  /**
   * Analyze POIs and generate functional regions
   */
  async analyzeRegions(pois: POI[], config: AnalysisConfig): Promise<FunctionalRegion[]> {
    if (pois.length < config.minPoisPerRegion) {
      return [];
    }

    const regions: FunctionalRegion[] = [];
    
    try {
      // Step 1: Cluster POIs if clustering is enabled
      let clusters: POI[][] = [];
      if (config.enableClustering) {
        const clusterResult = this.clusterPOIs(pois, config);
        clusters = clusterResult.clusters.filter(cluster => cluster.length >= config.minPoisPerRegion);
      } else {
        // If clustering is disabled, treat all POIs as one cluster
        clusters = [pois];
      }

      // Step 2: Calculate kernel density if enabled
      const densityGrid = config.enableKernelDensity 
        ? this.calculateKernelDensity(pois, config.kernelBandwidth)
        : null;

      // Step 3: Generate regions for each cluster
      for (let i = 0; i < clusters.length; i++) {
        const cluster = clusters[i];
        const region = await this.createFunctionalRegion(
          cluster, 
          config, 
          i, 
          densityGrid
        );
        
        if (region) {
          regions.push(region);
        }
      }

      return regions;
    } catch (error) {
      console.error('Error analyzing regions:', error);
      throw new Error('Failed to analyze functional regions');
    }
  }

  /**
   * Cluster POIs using the specified method
   */
  private clusterPOIs(pois: POI[], config: AnalysisConfig): ClusterResult {
    switch (config.clusteringMethod) {
      case 'kmeans':
        return this.kMeansClustering(pois, config.numberOfClusters);
      case 'dbscan':
        return this.dbscanClustering(pois, config.densityRadius);
      case 'hierarchical':
        return this.hierarchicalClustering(pois, config.numberOfClusters);
      default:
        return this.kMeansClustering(pois, config.numberOfClusters);
    }
  }

  /**
   * K-Means clustering implementation
   */
  private kMeansClustering(pois: POI[], k: number): ClusterResult {
    if (pois.length < k) {
      return {
        clusters: [pois],
        centroids: [this.calculateCentroid(pois)],
      };
    }

    // Initialize centroids randomly
    let centroids = this.initializeRandomCentroids(pois, k);
    let clusters: POI[][] = [];
    let iterations = 0;
    const maxIterations = 100;

    while (iterations < maxIterations) {
      // Assign points to nearest centroid
      clusters = Array.from({ length: k }, () => []);
      
      pois.forEach(poi => {
        let minDistance = Infinity;
        let closestCentroid = 0;
        
        centroids.forEach((centroid, index) => {
          const distance = this.calculateDistance(
            [poi.lat, poi.lon], 
            [centroid.coordinates[1], centroid.coordinates[0]]
          );
          if (distance < minDistance) {
            minDistance = distance;
            closestCentroid = index;
          }
        });
        
        clusters[closestCentroid].push({ ...poi, cluster: closestCentroid });
      });

      // Recalculate centroids
      const newCentroids = clusters.map(cluster => 
        cluster.length > 0 ? this.calculateCentroid(cluster) : centroids[clusters.indexOf(cluster)]
      );

      // Check for convergence
      const converged = centroids.every((centroid, index) => {
        const distance = this.calculateDistance(
          [centroid.coordinates[1], centroid.coordinates[0]],
          [newCentroids[index].coordinates[1], newCentroids[index].coordinates[0]]
        );
        return distance < 0.001; // 1 meter threshold
      });

      centroids = newCentroids;
      iterations++;

      if (converged) break;
    }

    return {
      clusters: clusters.filter(cluster => cluster.length > 0),
      centroids,
    };
  }

  /**
   * DBSCAN clustering implementation
   */
  private dbscanClustering(pois: POI[], radius: number): ClusterResult {
    const visited = new Set<string>();
    const clusters: POI[][] = [];
    
    pois.forEach(poi => {
      if (visited.has(poi.id)) return;
      
      visited.add(poi.id);
      const neighbors = this.getNeighbors(poi, pois, radius);
      
      if (neighbors.length < 3) { // minPts = 3
        // Point is noise, skip
      } else {
        const cluster: POI[] = [];
        this.expandCluster(poi, neighbors, cluster, visited, pois, radius);
        clusters.push(cluster);
      }
    });

    const centroids = clusters.map(cluster => this.calculateCentroid(cluster));
    
    return {
      clusters: clusters.filter(cluster => cluster.length > 0),
      centroids,
    };
  }

  /**
   * Hierarchical clustering implementation (simplified agglomerative)
   */
  private hierarchicalClustering(pois: POI[], k: number): ClusterResult {
    if (pois.length < k) {
      return {
        clusters: [pois],
        centroids: [this.calculateCentroid(pois)],
      };
    }

    // Start with each point as its own cluster
    const clusters: POI[][] = pois.map(poi => [poi]);
    
    // Merge clusters until we have k clusters
    while (clusters.length > k) {
      let minDistance = Infinity;
      let mergeIndices = [0, 1];
      
      // Find closest pair of clusters
      for (let i = 0; i < clusters.length; i++) {
        for (let j = i + 1; j < clusters.length; j++) {
          const distance = this.calculateClusterDistance(clusters[i], clusters[j]);
          if (distance < minDistance) {
            minDistance = distance;
            mergeIndices = [i, j];
          }
        }
      }
      
      // Merge the closest clusters
      const [i, j] = mergeIndices;
      clusters[i] = [...clusters[i], ...clusters[j]];
      clusters.splice(j, 1);
    }

    const centroids = clusters.map(cluster => this.calculateCentroid(cluster));
    
    return {
      clusters,
      centroids,
    };
  }

  /**
   * Create a functional region from a cluster of POIs
   */
  private async createFunctionalRegion(
    pois: POI[], 
    config: AnalysisConfig, 
    index: number,
    densityGrid?: number[][] | null
  ): Promise<FunctionalRegion | null> {
    if (pois.length === 0) return null;

    const centroid = this.calculateCentroid(pois);
    let geometry: Polygon;

    if (config.enableConvexHull && pois.length >= 3) {
      // Create convex hull
      const points = pois.map(poi => turf.point([poi.lon, poi.lat]));
      const collection = turf.featureCollection(points);
      const hull = turf.convex(collection);
      
      if (hull && hull.geometry.type === 'Polygon') {
        geometry = hull.geometry as Polygon;
      } else {
        // Fallback to buffer around centroid
        geometry = this.createBufferGeometry(centroid, 500);
      }
    } else {
      // Create buffer around centroid
      geometry = this.createBufferGeometry(centroid, config.densityRadius);
    }

    // Calculate region properties
    const area = turf.area(turf.polygon(geometry.coordinates)) / 1000000; // Convert to km²
    const density = pois.length / Math.max(area, 0.001); // Avoid division by zero
    const dominantCategory = this.getDominantPOICategory(pois);

    return {
      id: `region-${index}`,
      type: 'Feature',
      pois,
      geometry,
      properties: {
        centroid,
        area,
        density,
        poiCount: pois.length,
        dominantCategory,
      },
    };
  }

  /**
   * Calculate kernel density estimation for POIs
   */
  private calculateKernelDensity(pois: POI[], bandwidth: number): number[][] {
    if (pois.length === 0) return [];

    // Calculate bounds
    const lats = pois.map(p => p.lat);
    const lons = pois.map(p => p.lon);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLon = Math.min(...lons);
    const maxLon = Math.max(...lons);

    // Create grid
    const gridSize = 50; // 50x50 grid
    const latStep = (maxLat - minLat) / gridSize;
    const lonStep = (maxLon - minLon) / gridSize;
    
    const grid: number[][] = [];
    
    for (let i = 0; i < gridSize; i++) {
      grid[i] = [];
      for (let j = 0; j < gridSize; j++) {
        const gridLat = minLat + i * latStep;
        const gridLon = minLon + j * lonStep;
        
        // Calculate density at this grid point
        let density = 0;
        pois.forEach(poi => {
          const distance = this.calculateDistance([gridLat, gridLon], [poi.lat, poi.lon]);
          // Gaussian kernel
          const weight = Math.exp(-0.5 * Math.pow(distance / bandwidth, 2));
          density += weight;
        });
        
        grid[i][j] = density;
      }
    }
    
    return grid;
  }

  /**
   * Helper methods
   */
  private calculateCentroid(pois: POI[]): Point {
    const sumLat = pois.reduce((sum, poi) => sum + poi.lat, 0);
    const sumLon = pois.reduce((sum, poi) => sum + poi.lon, 0);
    return {
      type: 'Point',
      coordinates: [sumLon / pois.length, sumLat / pois.length],
    };
  }

  private calculateDistance(point1: [number, number], point2: [number, number]): number {
    const from = turf.point([point1[1], point1[0]]);
    const to = turf.point([point2[1], point2[0]]);
    return turf.distance(from, to, { units: 'meters' });
  }

  private initializeRandomCentroids(pois: POI[], k: number): Point[] {
    const centroids: Point[] = [];
    const used = new Set<number>();
    
    while (centroids.length < k && used.size < pois.length) {
      const randomIndex = Math.floor(Math.random() * pois.length);
      if (!used.has(randomIndex)) {
        used.add(randomIndex);
        const poi = pois[randomIndex];
        centroids.push({
          type: 'Point',
          coordinates: [poi.lon, poi.lat],
        });
      }
    }
    
    return centroids;
  }

  private getNeighbors(poi: POI, pois: POI[], radius: number): POI[] {
    return pois.filter(other => {
      if (other.id === poi.id) return false;
      const distance = this.calculateDistance([poi.lat, poi.lon], [other.lat, other.lon]);
      return distance <= radius;
    });
  }

  private expandCluster(
    poi: POI, 
    neighbors: POI[], 
    cluster: POI[], 
    visited: Set<string>, 
    allPois: POI[], 
    radius: number
  ): void {
    cluster.push(poi);
    
    for (const neighbor of neighbors) {
      if (!visited.has(neighbor.id)) {
        visited.add(neighbor.id);
        const neighborNeighbors = this.getNeighbors(neighbor, allPois, radius);
        
        if (neighborNeighbors.length >= 3) {
          neighbors.push(...neighborNeighbors);
        }
      }
      
      // Add to cluster if not already in any cluster
      if (!cluster.some(p => p.id === neighbor.id)) {
        cluster.push(neighbor);
      }
    }
  }

  private calculateClusterDistance(cluster1: POI[], cluster2: POI[]): number {
    const centroid1 = this.calculateCentroid(cluster1);
    const centroid2 = this.calculateCentroid(cluster2);
    return this.calculateDistance(
      [centroid1.coordinates[1], centroid1.coordinates[0]],
      [centroid2.coordinates[1], centroid2.coordinates[0]]
    );
  }

  private createBufferGeometry(centre: Point, radius: number): Polygon {
    const centrePoint = turf.point(centre.coordinates);
    const buffered = turf.buffer(centrePoint, radius, { units: 'meters' });
    
    if (!buffered || buffered.geometry.type !== 'Polygon') {
      // Fallback: create a simple square buffer
      const offset = radius / 111000; // Rough conversion to degrees
      const coords = centre.coordinates;
      return {
        type: 'Polygon',
        coordinates: [[
          [coords[0] - offset, coords[1] - offset],
          [coords[0] + offset, coords[1] - offset],
          [coords[0] + offset, coords[1] + offset],
          [coords[0] - offset, coords[1] + offset],
          [coords[0] - offset, coords[1] - offset],
        ]],
      };
    }
    
    return buffered.geometry as Polygon;
  }

  private getDominantPOICategory(pois: POI[]): string {
    const categoryCounts: Record<string, number> = {};
    
    pois.forEach(poi => {
      categoryCounts[poi.category] = (categoryCounts[poi.category] || 0) + 1;
    });
    
    let maxCount = 0;
    let dominantCategory = 'mixed';
    
    Object.entries(categoryCounts).forEach(([category, count]) => {
      if (count > maxCount) {
        maxCount = count;
        dominantCategory = category;
      }
    });
    
    return dominantCategory;
  }

  private getRegionKernelDensity(centroid: Point, densityGrid: number[][]): number {
    // Simple interpolation to get density at centroid location
    // This is a simplified version - could be enhanced with proper interpolation
    const gridSize = densityGrid.length;
    const centerIndex = Math.floor(gridSize / 2);
    
    if (densityGrid[centerIndex] && densityGrid[centerIndex][centerIndex] !== undefined) {
      return densityGrid[centerIndex][centerIndex];
    }
    
    return 0;
  }
} 