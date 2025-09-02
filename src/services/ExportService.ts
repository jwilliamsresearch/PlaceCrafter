import type { POI, FunctionalRegion } from '../types';
import type { AdvancedStatistics } from './StatisticsService';

export class ExportService {
  
  /**
   * Export functional regions as GeoJSON
   */
  static exportRegionsAsGeoJSON(regions: FunctionalRegion[]): string {
    const geojson = {
      type: 'FeatureCollection',
      features: regions.map(region => ({
        type: 'Feature',
        id: region.id,
        geometry: region.geometry,
        properties: {
          ...region.properties,
          poiCount: region.pois.length,
          poiIds: region.pois.map(poi => poi.id),
          exportTimestamp: new Date().toISOString()
        }
      }))
    };
    
    return JSON.stringify(geojson, null, 2);
  }

  /**
   * Export POIs as GeoJSON
   */
  static exportPOIsAsGeoJSON(pois: POI[]): string {
    const geojson = {
      type: 'FeatureCollection',
      features: pois.map(poi => ({
        type: 'Feature',
        id: poi.id,
        geometry: {
          type: 'Point',
          coordinates: [poi.lon, poi.lat]
        },
        properties: {
          name: poi.name,
          type: poi.type,
          category: poi.category,
          subcategory: poi.subcategory,
          cluster: poi.cluster,
          tags: poi.tags,
          exportTimestamp: new Date().toISOString()
        }
      }))
    };
    
    return JSON.stringify(geojson, null, 2);
  }

  /**
   * Export POIs as CSV
   */
  static exportPOIsAsCSV(pois: POI[]): string {
    if (pois.length === 0) return '';
    
    const headers = [
      'id', 'name', 'latitude', 'longitude', 'type', 'category', 
      'subcategory', 'cluster', 'tags'
    ];
    
    const csvRows = [
      headers.join(','),
      ...pois.map(poi => [
        this.escapeCSV(poi.id),
        this.escapeCSV(poi.name),
        poi.lat.toString(),
        poi.lon.toString(),
        this.escapeCSV(poi.type),
        this.escapeCSV(poi.category),
        this.escapeCSV(poi.subcategory),
        poi.cluster?.toString() || '',
        this.escapeCSV(JSON.stringify(poi.tags))
      ].join(','))
    ];
    
    return csvRows.join('\n');
  }

  /**
   * Export regions as CSV
   */
  static exportRegionsAsCSV(regions: FunctionalRegion[]): string {
    if (regions.length === 0) return '';
    
    const headers = [
      'id', 'poiCount', 'area', 'density', 'dominantCategory',
      'centroidLat', 'centroidLon', 'poiIds'
    ];
    
    const csvRows = [
      headers.join(','),
      ...regions.map(region => [
        this.escapeCSV(region.id),
        region.pois.length.toString(),
        (region.properties.area || 0).toString(),
        (region.properties.density || 0).toString(),
        this.escapeCSV(region.properties.dominantCategory || ''),
        region.properties.centroid ? region.properties.centroid.coordinates[1].toString() : '',
        region.properties.centroid ? region.properties.centroid.coordinates[0].toString() : '',
        this.escapeCSV(region.pois.map(poi => poi.id).join(';'))
      ].join(','))
    ];
    
    return csvRows.join('\n');
  }

  /**
   * Export advanced statistics as CSV
   */
  static exportStatisticsAsCSV(statistics: AdvancedStatistics): string {
    const rows = [
      'Metric Category,Metric Name,Value,Description',
      
      // Spatial Metrics
          `Spatial Metrics,Nearest Neighbour Index,${statistics.spatialMetrics.nearestNeighborIndex.toFixed(4)},1.0 = random; <1.0 = clustered; >1.0 = dispersed`,
    `Spatial Metrics,Nearest Neighbour Z-Score,${statistics.spatialMetrics.nearestNeighborZScore.toFixed(4)},Statistical significance of spatial pattern`,
      `Spatial Metrics,Spatial Autocorrelation,${statistics.spatialMetrics.spatialAutocorrelation.toFixed(4)},Moran's I approximation for category clustering`,
      `Spatial Metrics,Dispersal Index,${statistics.spatialMetrics.dispersalIndex.toFixed(4)},Distribution uniformity measure`,
      
      // Region Metrics
      `Region Metrics,Average Compactness,${statistics.regionMetrics.averageCompactness.toFixed(4)},Isoperimetric quotient (1.0 = perfect circle)`,
      `Region Metrics,Region Size Variation,${statistics.regionMetrics.regionSizeVariation.toFixed(4)},Coefficient of variation for region areas`,
      `Region Metrics,Coverage Efficiency,${statistics.regionMetrics.coverageEfficiency.toFixed(4)},Proportion of total area covered by regions`,
      `Region Metrics,Boundary Complexity,${statistics.regionMetrics.boundaryComplexity.toFixed(4)},Average perimeter to area ratio`,
      
      // Clustering Quality
      `Clustering Quality,Silhouette Score,${statistics.clusteringQuality.silhouetteScore.toFixed(4)},Quality of clustering (-1 to 1; higher is better)`,
      `Clustering Quality,Intra-Cluster Distance,${statistics.clusteringQuality.intraClusterDistance.toFixed(4)},Average distance within clusters (km)`,
      `Clustering Quality,Inter-Cluster Distance,${statistics.clusteringQuality.interClusterDistance.toFixed(4)},Average distance between clusters (km)`,
      `Clustering Quality,Clustering Efficiency,${statistics.clusteringQuality.clusteringEfficiency.toFixed(4)},Ratio of inter to intra distances`,
      
      // Distribution Analysis
      `Distribution,POIs per Region (Mean),${statistics.distributionAnalysis.poisPerRegion.mean.toFixed(2)},Average number of POIs in each region`,
      `Distribution,POIs per Region (Median),${statistics.distributionAnalysis.poisPerRegion.median.toFixed(2)},Median number of POIs in each region`,
      `Distribution,POIs per Region (Std Dev),${statistics.distributionAnalysis.poisPerRegion.standardDeviation.toFixed(2)},Standard deviation of POI distribution`,
      `Distribution,POIs per Region (Min),${statistics.distributionAnalysis.poisPerRegion.min},Minimum POIs in any region`,
      `Distribution,POIs per Region (Max),${statistics.distributionAnalysis.poisPerRegion.max},Maximum POIs in any region`,
      `Distribution,Average Region Area,${statistics.distributionAnalysis.regionAreas.mean.toFixed(4)},Mean region area (km²)`,
      `Distribution,Total Coverage,${statistics.distributionAnalysis.regionAreas.totalCoverage.toFixed(4)},Total area covered by all regions (km²)`,
      `Distribution,Average Density,${statistics.distributionAnalysis.densityMetrics.averageDensity.toFixed(4)},Mean POI density (POIs/km²)`,
      `Distribution,Density Variation,${statistics.distributionAnalysis.densityMetrics.densityVariation.toFixed(4)},Coefficient of variation for density`,
      `Distribution,Hotspot Count,${statistics.distributionAnalysis.densityMetrics.hotspotCount},Regions with density > 1.5x average`,
      
      // Category Analysis
      `Category Analysis,Category Mixing,${statistics.categoryAnalysis.categoryMixing.toFixed(4)},Shannon diversity index for categories`,
      `Category Analysis,Spatial Segregation,${statistics.categoryAnalysis.spatialSegregation.toFixed(4)},Spatial separation of categories`,
      `Category Analysis,Dominant Categories,${statistics.categoryAnalysis.dominantCategories.length},Number of different dominant categories`
    ];
    
    return rows.join('\n');
  }

  /**
   * Export dominant categories breakdown as CSV
   */
  static exportCategoriesAsCSV(statistics: AdvancedStatistics): string {
    const headers = ['Category', 'Region Count', 'Percentage', 'Rank'];
    
    const csvRows = [
      headers.join(','),
      ...statistics.categoryAnalysis.dominantCategories.map((cat, index) => [
        this.escapeCSV(cat.category),
        cat.regionCount.toString(),
        cat.percentage.toFixed(2),
        (index + 1).toString()
      ].join(','))
    ];
    
    return csvRows.join('\n');
  }

  /**
   * Download data as file
   */
  static downloadAsFile(content: string, filename: string, mimeType: string = 'text/plain'): void {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    URL.revokeObjectURL(url);
  }

  /**
   * Generate timestamped filename
   */
  static generateFilename(prefix: string, extension: string): string {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
    return `${prefix}_${timestamp}.${extension}`;
  }

  /**
   * Export all data as a ZIP file (simplified - creates multiple downloads)
   */
  static exportAllData(
    pois: POI[], 
    regions: FunctionalRegion[], 
    statistics: AdvancedStatistics
  ): void {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
    
    // Download POIs as CSV
    if (pois.length > 0) {
      const poisCSV = this.exportPOIsAsCSV(pois);
      this.downloadAsFile(poisCSV, `placecrafter_pois_${timestamp}.csv`, 'text/csv');
    }
    
    // Download Regions as CSV
    if (regions.length > 0) {
      const regionsCSV = this.exportRegionsAsCSV(regions);
      this.downloadAsFile(regionsCSV, `placecrafter_regions_${timestamp}.csv`, 'text/csv');
      
      // Download Regions as GeoJSON
      const regionsGeoJSON = this.exportRegionsAsGeoJSON(regions);
      this.downloadAsFile(regionsGeoJSON, `placecrafter_regions_${timestamp}.geojson`, 'application/geo+json');
    }
    
    // Download POIs as GeoJSON
    if (pois.length > 0) {
      const poisGeoJSON = this.exportPOIsAsGeoJSON(pois);
      this.downloadAsFile(poisGeoJSON, `placecrafter_pois_${timestamp}.geojson`, 'application/geo+json');
    }
    
    // Download Statistics
    const statisticsCSV = this.exportStatisticsAsCSV(statistics);
    this.downloadAsFile(statisticsCSV, `placecrafter_statistics_${timestamp}.csv`, 'text/csv');
    
    // Download Categories
    const categoriesCSV = this.exportCategoriesAsCSV(statistics);
    this.downloadAsFile(categoriesCSV, `placecrafter_categories_${timestamp}.csv`, 'text/csv');
  }

  /**
   * Escape CSV values
   */
  private static escapeCSV(value: string): string {
    if (!value) return '';
    
    // Escape quotes and wrap in quotes if contains comma, quote, or newline
    if (value.includes(',') || value.includes('"') || value.includes('\n')) {
      return `"${value.replace(/"/g, '""')}"`;
    }
    
    return value;
  }
} 