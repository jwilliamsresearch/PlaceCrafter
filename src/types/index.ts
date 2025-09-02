export interface POI {
  id: string;
  name: string;
  lat: number;
  lon: number;
  type: string;
  category: string;
  subcategory: string;
  tags: Record<string, string>;
  cluster?: number;
}

export interface Point {
  type: 'Point';
  coordinates: [number, number];
}

export interface Polygon {
  coordinates: number[][][];
  type: 'Polygon';
}

export interface FunctionalRegion {
  id: string;
  type: 'Feature';
  geometry: Polygon;
  properties: {
    centroid?: {
      type: 'Point';
      coordinates: [number, number];
    };
    area?: number;
    density?: number;
    poiCount: number;
    dominantCategory?: string;
  };
  pois: POI[];
}

export interface POICategory {
  name: string;
  label: string;
  color: string;
  subcategories: POISubcategory[];
}

export interface POISubcategory {
  name: string;
  label: string;
  overpassQueries: string[];
  examples: string[];
}

export interface AnalysisConfig {
  clusteringMethod: 'kmeans' | 'dbscan' | 'hierarchical';
  numberOfClusters: number;
  densityRadius: number;
  minPoisPerRegion: number;
  poiTypes: string[];
  poiCategories: string[];
  poiSubcategories: string[];
  kernelBandwidth: number;
  enableKernelDensity: boolean;
  enableClustering: boolean;
  enableConvexHull: boolean;
  enableVoronoi: boolean;
  sprayDensity: number;
  clearDataOnReanalysis: boolean;
}

export interface VisualizationOptions {
  showPOIs: boolean;
  showRegions: boolean;
  showCentroids: boolean;
  showHeatmap: boolean;
  showSprayEffect: boolean;
  showContours: boolean;
  showHexbins: boolean;
  showDensityGrid: boolean;
  showVoronoi: boolean;
  voronoiMode: 'centroids' | 'pois';
  regionOpacity: number;
  poiOpacity: number;
  heatmapOpacity: number;
  sprayOpacity: number;
  contourOpacity: number;
  hexbinOpacity: number;
  voronoiOpacity: number;
  lastUpdate?: number;
}

export interface ClusterResult {
  clusters: POI[][];
  centroids: Point[];
  labels?: number[];
}

export interface DensityResult {
  grid: number[][];
  bounds: {
    north: number;
    south: number;
    east: number;
    west: number;
  };
  cellSize: number;
  maxDensity: number;
  contours?: ContourLevel[];
}

export interface OverpassQuery {
  query: string;
  timeout: number;
}

export interface OverpassResponse {
  elements: OverpassElement[];
}

export interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  tags?: Record<string, string>;
}

export interface MapBounds {
  north: number;
  south: number;
  east: number;
  west: number;
}

export interface RegionVisualizationOptions {
  fillColor: string;
  strokeColor: string;
  fillOpacity: number;
  strokeOpacity: number;
  strokeWidth: number;
}

export interface SprayPoint {
  x: number;
  y: number;
  intensity: number;
  color: string;
  size: number;
}

export interface HeatmapPoint {
  lat: number;
  lng: number;
  alt: number;
}

export interface ContourLevel {
  level: number;
  color: string;
  coordinates: number[][][];
}

export interface HexbinData {
  x: number;
  y: number;
  count: number;
  pois: POI[];
} 