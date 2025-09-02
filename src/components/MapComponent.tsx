import React, { useEffect, useRef, useState, useCallback } from 'react';
import { MapContainer, TileLayer, Marker, Popup, GeoJSON, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet.heat';
import { Box, Paper, Typography } from '@mui/material';
import type { POI, FunctionalRegion, AnalysisConfig, VisualizationOptions, MapBounds } from '../types';
import { VisualizationService } from '../services/VisualizationService';
import { getCategoryColor } from '../services/POICategories';

// Fix Leaflet default icons
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import markerRetina from 'leaflet/dist/images/marker-icon-2x.png';

// Extend Leaflet types for heatmap
declare module 'leaflet' {
  function heatLayer(latlngs: [number, number, number][], options?: HeatMapOptions): L.Layer;
  interface HeatMapOptions {
    radius?: number;
    blur?: number;
    maxZoom?: number;
    gradient?: Record<number, string>;
  }
}

delete (L.Icon.Default.prototype as L.Icon & { _getIconUrl?: unknown })._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerRetina,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

interface MapComponentProps {
  pois: POI[];
  regions: FunctionalRegion[];
  onBoundsChange: (bounds: MapBounds) => void;
  config: AnalysisConfig;
  visualizationOptions: VisualizationOptions;
}

// Custom icons for different POI types using the OSM color system
const createPOIIcon = (poi: POI): L.DivIcon => {
  // Get the color from POICategories
  const color = getCategoryColor(poi.category);
  
  // If POI has a cluster assignment, use cluster color instead
  const clusterColor = poi.cluster !== undefined ? `hsl(${(poi.cluster * 137.5) % 360}, 70%, 50%)` : color;

  return L.divIcon({
    html: `
      <div style="
        background-color: ${clusterColor};
        width: 12px;
        height: 12px;
        border-radius: 50%;
        border: 2px solid white;
        box-shadow: 0 1px 3px rgba(0,0,0,0.3);
      "></div>
    `,
    className: 'poi-marker',
    iconSize: [12, 12],
    iconAnchor: [6, 6],
  });
};

// Visualization layers manager component
const VisualizationLayers: React.FC<{
  regions: FunctionalRegion[];
  config: AnalysisConfig;
  visualizationOptions: VisualizationOptions;
}> = ({ regions, config, visualizationOptions }) => {
  const map = useMap();
  const visualizationLayersRef = useRef<{ [key: string]: L.Layer }>({});

  // Get current map bounds for visualization constraints
  const getCurrentMapBounds = useCallback((): MapBounds => {
    const bounds = map.getBounds();
    return {
      north: bounds.getNorth(),
      south: bounds.getSouth(),
      east: bounds.getEast(),
      west: bounds.getWest(),
    };
  }, [map]);

  const clearVisualizationLayers = useCallback(() => {
    Object.values(visualizationLayersRef.current).forEach(layer => {
      if (map.hasLayer(layer)) {
        map.removeLayer(layer);
      }
    });
    visualizationLayersRef.current = {};
  }, [map]);

  const addRegionHeatmapLayer = useCallback(() => {
    if (!visualizationOptions.showHeatmap || regions.length === 0) return;

    const heatmapData = VisualizationService.generateRegionHeatmapData(regions);
    const heatPoints: [number, number, number][] = heatmapData.map(point => [
      point.lat, 
      point.lng, 
      point.alt * visualizationOptions.heatmapOpacity
    ]);

    const heatLayer = (L as { heatLayer: (points: [number, number, number][], options: Record<string, unknown>) => L.Layer }).heatLayer(heatPoints, {
      radius: 40,
      blur: 25,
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
    });

    visualizationLayersRef.current['heatmap'] = heatLayer;
    map.addLayer(heatLayer);
  }, [map, regions, visualizationOptions.showHeatmap, visualizationOptions.heatmapOpacity]);

  const addRegionSprayLayer = useCallback(() => {
    if (!visualizationOptions.showSprayEffect || regions.length === 0) return;

    const sprayPoints = VisualizationService.generateRegionSprayPoints(
      regions, 
      config.sprayDensity || 1.0
    );

    const sprayLayer = L.layerGroup();
    
    sprayPoints.forEach(point => {
      const circle = L.circleMarker([point.y, point.x], {
        radius: point.size,
        fillColor: point.color,
        fillOpacity: point.intensity * visualizationOptions.sprayOpacity,
        stroke: false
      });
      sprayLayer.addLayer(circle);
    });

    visualizationLayersRef.current['spray'] = sprayLayer;
    map.addLayer(sprayLayer);
  }, [map, regions, config.sprayDensity, visualizationOptions.showSprayEffect, visualizationOptions.sprayOpacity]);

  const addRegionDensityGridLayer = useCallback(() => {
    if (!visualizationOptions.showDensityGrid || regions.length === 0) return;

    // Use current map bounds to constrain density grid
    const mapBounds = getCurrentMapBounds();
    const densityResult = VisualizationService.generateRegionDensityGrid(
      regions, 
      mapBounds, // Use actual map bounds instead of null
      20
    );

    const gridLayer = L.layerGroup();
    const { grid, bounds } = densityResult;
    const latStep = (bounds.north - bounds.south) / grid.length;
    const lonStep = (bounds.east - bounds.west) / grid[0].length;

    for (let i = 0; i < grid.length; i++) {
      for (let j = 0; j < grid[i].length; j++) {
        const influence = grid[i][j];
        if (influence > 0) {
          const opacity = Math.min(influence / densityResult.maxDensity, 1) * visualizationOptions.hexbinOpacity;
          const lat = bounds.south + (i + 0.5) * latStep;
          const lon = bounds.west + (j + 0.5) * lonStep;
          
          const rectangle = L.rectangle(
            [[lat - latStep/2, lon - lonStep/2], [lat + latStep/2, lon + lonStep/2]],
            {
              fillColor: '#6A5ACD',
              fillOpacity: opacity,
              color: '#6A5ACD',
              weight: 1,
              opacity: opacity * 0.8
            }
          );
          
          rectangle.bindPopup(`Region Influence: ${influence.toFixed(2)}`);
          gridLayer.addLayer(rectangle);
        }
      }
    }

    visualizationLayersRef.current['densityGrid'] = gridLayer;
    map.addLayer(gridLayer);
  }, [map, regions, visualizationOptions.showDensityGrid, visualizationOptions.hexbinOpacity, getCurrentMapBounds]);

  const addRegionContourLayer = useCallback(() => {
    if (!visualizationOptions.showContours || regions.length === 0) return;

    // Use current map bounds to constrain contours
    const mapBounds = getCurrentMapBounds();
    const contours = VisualizationService.generateRegionInfluenceContours(
      regions, 
      mapBounds, // Use actual map bounds instead of null
      4
    );

    const contourLayer = L.layerGroup();
    
    contours.forEach((contour, levelIndex) => {
      const color = `hsl(${240 + levelIndex * 30}, 70%, 50%)`;
      
      contour.points.forEach(point => {
        const circle = L.circle([point.lat, point.lon], {
          radius: 30,
          fillColor: color,
          fillOpacity: visualizationOptions.contourOpacity * 0.3,
          color: color,
          weight: 2,
          opacity: visualizationOptions.contourOpacity
        });
        
        circle.bindPopup(`Contour Level: ${contour.level}<br/>Region Influence Zone`);
        contourLayer.addLayer(circle);
      });
    });

    visualizationLayersRef.current['contour'] = contourLayer;
    map.addLayer(contourLayer);
  }, [map, regions, visualizationOptions.showContours, visualizationOptions.contourOpacity, getCurrentMapBounds]);

  const addRegionQualityLayer = useCallback(() => {
    if (!visualizationOptions.showHexbins || regions.length === 0) return;

    const qualityIndicators = VisualizationService.generateRegionQualityIndicators(regions);

    const qualityLayer = L.layerGroup();
    
    qualityIndicators.forEach(indicator => {
      const circle = L.circle([indicator.lat, indicator.lon], {
        radius: indicator.size * 5,
        fillColor: indicator.color,
        fillOpacity: 0.6 * visualizationOptions.hexbinOpacity,
        color: indicator.color,
        weight: 2,
        opacity: 0.8 * visualizationOptions.hexbinOpacity
      });
      
      circle.bindPopup(`
        <strong>Region Quality</strong><br/>
        Quality Score: ${(indicator.quality * 100).toFixed(0)}%<br/>
        Size: ${indicator.size.toFixed(1)}
      `);
      
      qualityLayer.addLayer(circle);
    });

    visualizationLayersRef.current['quality'] = qualityLayer;
    map.addLayer(qualityLayer);
  }, [map, regions, visualizationOptions.showHexbins, visualizationOptions.hexbinOpacity]);

  const addVoronoiLayer = useCallback(() => {
    if (!visualizationOptions.showVoronoi || regions.length === 0) return;

    // Use current map bounds to constrain Voronoi diagram
    const mapBounds = getCurrentMapBounds();
    const voronoiCells = VisualizationService.generateVoronoiDiagram(
      regions,
      mapBounds,
      visualizationOptions.voronoiMode
    );

    const voronoiLayer = L.layerGroup();
    
    voronoiCells.forEach(cell => {
      // Convert polygon coordinates to Leaflet format
      const coordinates = cell.polygon.map(coord => [coord[1], coord[0]] as [number, number]);
      
      const polygon = L.polygon(coordinates, {
        fillColor: cell.color,
        fillOpacity: visualizationOptions.voronoiOpacity * 0.3,
        color: cell.color,
        weight: 2,
        opacity: visualizationOptions.voronoiOpacity,
        dashArray: '5, 5' // Dashed border to distinguish from regions
      });
      
      polygon.bindPopup(`
        <strong>Voronoi Cell</strong><br/>
        Region: ${cell.regionId}<br/>
        POIs in Region: ${cell.poiCount}<br/>
        Mode: ${visualizationOptions.voronoiMode}<br/>
                        Centre: ${cell.centroid.lat.toFixed(4)}, ${cell.centroid.lon.toFixed(4)}
      `);
      
      voronoiLayer.addLayer(polygon);
    });

    visualizationLayersRef.current['voronoi'] = voronoiLayer;
    map.addLayer(voronoiLayer);
  }, [map, regions, visualizationOptions.showVoronoi, visualizationOptions.voronoiMode, visualizationOptions.voronoiOpacity, getCurrentMapBounds]);

  // Update visualizations when options change
  useEffect(() => {
    clearVisualizationLayers();
    
    if (regions.length > 0) {
      addRegionHeatmapLayer();
      addRegionSprayLayer();
      addRegionDensityGridLayer();
      addRegionContourLayer();
      addRegionQualityLayer();
      addVoronoiLayer();
    }
  }, [
    clearVisualizationLayers, 
    addRegionHeatmapLayer, 
    addRegionSprayLayer, 
    addRegionDensityGridLayer, 
    addRegionContourLayer, 
    addRegionQualityLayer, 
    addVoronoiLayer,
    regions,
    // Include visualization options to update when settings change
    visualizationOptions.showHeatmap,
    visualizationOptions.showSprayEffect,
    visualizationOptions.showContours,
    visualizationOptions.showDensityGrid,
    visualizationOptions.showHexbins,
    visualizationOptions.showVoronoi,
    visualizationOptions.voronoiMode,
    visualizationOptions.heatmapOpacity,
    visualizationOptions.sprayOpacity,
    visualizationOptions.contourOpacity,
    visualizationOptions.hexbinOpacity,
    visualizationOptions.voronoiOpacity,
    // Include lastUpdate to force updates when needed
    visualizationOptions.lastUpdate
  ]);

  return null;
};

// Component to handle map events
const MapEventHandler: React.FC<{ onBoundsChange: (bounds: MapBounds) => void }> = ({ onBoundsChange }) => {
  const map = useMap();

  useMapEvents({
    moveend: () => {
      const bounds = map.getBounds();
      onBoundsChange({
        north: bounds.getNorth(),
        south: bounds.getSouth(),
        east: bounds.getEast(),
        west: bounds.getWest(),
      });
    },
    zoomend: () => {
      const bounds = map.getBounds();
      onBoundsChange({
        north: bounds.getNorth(),
        south: bounds.getSouth(),
        east: bounds.getEast(),
        west: bounds.getWest(),
      });
    },
  });

  return null;
};

// Region style function
const getRegionStyle = (_region: FunctionalRegion, index: number) => {
  const colors = [
    '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7',
    '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9'
  ];
  
  const baseColor = colors[index % colors.length];
  
  return {
    fillColor: baseColor,
    weight: 2,
    opacity: 0.8,
    color: baseColor,
    fillOpacity: 0.3,
  };
};

const MapComponent: React.FC<MapComponentProps> = ({ 
  pois, 
  regions, 
  onBoundsChange, 
  config, 
  visualizationOptions
}) => {
  const mapRef = useRef<L.Map | null>(null);

  // Initial map center (London as default)
  const [mapCenter] = useState<[number, number]>([51.505, -0.09]);
  const [mapZoom] = useState(13);

  const handleBoundsChange = useCallback((bounds: MapBounds) => {
    onBoundsChange(bounds);
  }, [onBoundsChange]);

  useEffect(() => {
    // Fit map to show all POIs when they're loaded
    if (mapRef.current && pois.length > 0) {
      const group = new L.FeatureGroup();
      
      pois.forEach(poi => {
        group.addLayer(L.marker([poi.lat, poi.lon]));
      });

      if (group.getBounds().isValid()) {
        mapRef.current.fitBounds(group.getBounds(), { padding: [20, 20] });
      }
    }
  }, [pois]);

  const renderPOIMarkers = () => {
    if (!visualizationOptions.showPOIs) return null;

    return pois.map((poi) => (
      <Marker
        key={poi.id}
        position={[poi.lat, poi.lon]}
        icon={createPOIIcon(poi)}
        opacity={visualizationOptions.poiOpacity}
      >
        <Popup>
          <div>
            <strong>{poi.name}</strong>
            <br />
            Type: {poi.type}
            <br />
            Category: {poi.category}
            <br />
            Subcategory: {poi.subcategory}
            {poi.cluster !== undefined && (
              <>
                <br />
                Cluster: {poi.cluster}
              </>
            )}
            {poi.tags.amenity && (
              <>
                <br />
                Amenity: {poi.tags.amenity}
              </>
            )}
            {poi.tags.shop && (
              <>
                <br />
                Shop: {poi.tags.shop}
              </>
            )}
            {poi.tags.tourism && (
              <>
                <br />
                Tourism: {poi.tags.tourism}
              </>
            )}
            <br />
            <small>
              Coordinates: {poi.lat.toFixed(6)}, {poi.lon.toFixed(6)}
            </small>
          </div>
        </Popup>
      </Marker>
    ));
  };

  const renderRegions = () => {
    if (!visualizationOptions.showRegions || regions.length === 0) return null;

    return regions.map((region, index) => (
      <GeoJSON
        key={region.id}
        data={region.geometry}
        style={() => ({
          ...getRegionStyle(region, index),
          fillOpacity: visualizationOptions.regionOpacity * 0.5,
        })}
        onEachFeature={(_feature, layer) => {
          layer.on({
            mouseover: (e) => {
              const layer = e.target;
              layer.setStyle({
                weight: 3,
                opacity: 1,
                fillOpacity: visualizationOptions.regionOpacity * 0.7,
              });
            },
            mouseout: (e) => {
              const layer = e.target;
              layer.setStyle({
                weight: 2,
                opacity: 0.8,
                fillOpacity: visualizationOptions.regionOpacity * 0.3,
              });
            },
          });

          layer.bindPopup(`
            <div>
              <strong>Functional Region ${index + 1}</strong><br/>
              POIs: ${region.pois.length}<br/>
              ${region.properties.dominantCategory ? `Dominant Category: ${region.properties.dominantCategory}<br/>` : ''}
              ${region.properties.density ? `Density: ${region.properties.density.toFixed(2)} POIs/km²<br/>` : ''}
              ${region.properties.area ? `Area: ${region.properties.area.toFixed(2)} km²<br/>` : ''}
            </div>
          `);
        }}
      />
    ));
  };

  const renderCentroids = () => {
    if (!visualizationOptions.showCentroids || regions.length === 0) return null;

    return regions.map((region, index) => {
      if (!region.properties.centroid) return null;
      
      const [lon, lat] = region.properties.centroid.coordinates;
      return (
        <Marker
          key={`centroid-${region.id}`}
          position={[lat, lon]}
          icon={L.divIcon({
            html: `
              <div style="
                background-color: #ff4444;
                width: 8px;
                height: 8px;
                border-radius: 50%;
                border: 2px solid white;
                box-shadow: 0 1px 3px rgba(0,0,0,0.5);
              "></div>
            `,
            className: 'centroid-marker',
            iconSize: [8, 8],
            iconAnchor: [4, 4],
          })}
        >
          <Popup>
            <div>
                              <strong>Region Centre {index + 1}</strong>
              <br />
              Coordinates: {lat.toFixed(6)}, {lon.toFixed(6)}
            </div>
          </Popup>
        </Marker>
      );
    });
  };

  return (
    <Box sx={{ position: 'relative', height: '100%', width: '100%' }}>
      <MapContainer
        center={mapCenter}
        zoom={mapZoom}
        style={{ height: '100%', width: '100%' }}
        ref={mapRef}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        
        <MapEventHandler onBoundsChange={handleBoundsChange} />
        
        {/* Render base layers */}
        {renderRegions()}
        {renderPOIMarkers()}
        {renderCentroids()}
        
        {/* Render advanced visualizations */}
        <VisualizationLayers 
          regions={regions}
          config={config}
          visualizationOptions={visualizationOptions}
        />
      </MapContainer>

      {/* Legend */}
      {pois.length > 0 && (
        <Paper
          sx={{
            position: 'absolute',
            bottom: 16,
            left: 16,
            zIndex: 1000,
            p: 2,
            maxWidth: 300,
          }}
        >
          <Typography variant="subtitle2" gutterBottom>
            Legend
          </Typography>
          
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {Array.from(new Set(pois.map(poi => poi.category))).map(category => {
              const color = getCategoryColor(category);
              
              return (
                <Box key={category} sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                  <Box
                    sx={{
                      width: 12,
                      height: 12,
                      borderRadius: '50%',
                      bgcolor: color,
                      border: '1px solid white',
                    }}
                  />
                  <Typography variant="caption">
                    {category.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}
                  </Typography>
                </Box>
              );
            })}
          </Box>
          
          {regions.length > 0 && (
            <Box sx={{ mt: 1, pt: 1, borderTop: '1px solid #e0e0e0' }}>
              <Typography variant="caption" display="block">
                {regions.length} functional regions identified
              </Typography>
              <Typography variant="caption" display="block">
                {pois.length} POIs analyzed
              </Typography>
            </Box>
          )}
        </Paper>
      )}
    </Box>
  );
};

export default MapComponent; 