import React, { useState, useCallback, useEffect } from 'react';
import {
  ThemeProvider,
  createTheme,
  CssBaseline,
  AppBar,
  Toolbar,
  Typography,
  Box,
  Drawer,
  Paper,
  Slider,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Button,
  Chip,
  Stack,
  Alert,
  CircularProgress,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Switch,
  FormControlLabel,
  TextField,
  Grid,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Tabs,
  Tab,
  Divider,
  List,
  ListItem,
  ListItemText,
} from '@mui/material';
import {
  Settings as SettingsIcon,
  Analytics as AnalyticsIcon,
  LocationOn as LocationIcon,
  ExpandMore,
  PlayArrow,
  AutoMode,
  Clear,
  Category,
  Tune,
  Timeline,
  Palette,
  ColorLens,
  Download,
  Assessment,
  DatasetOutlined,
  TrendingUp,
  Insights,
  Science,
  School,
  CheckCircle,
} from '@mui/icons-material';
import 'leaflet/dist/leaflet.css';
import MapComponent from './components/MapComponent';
import { OverpassService } from './services/OverpassService';
import { RegionAnalyzer } from './services/RegionAnalyzer';
import { StatisticsService, type AdvancedStatistics } from './services/StatisticsService';
import { ExportService } from './services/ExportService';
import { 
  POI_CATEGORIES, 
  POICategoryManager, 
  updateGlobalColorScheme, 
  getCurrentColorScheme,
  getOptimalTextColor
} from './services/POICategories';
import type { POI, FunctionalRegion, AnalysisConfig, VisualizationOptions, MapBounds } from './types';

const theme = createTheme({
  palette: {
    mode: 'light',
    primary: {
      main: '#000000',
      light: '#333333',
      dark: '#000000',
      contrastText: '#ffffff',
    },
    secondary: {
      main: '#666666',
      light: '#999999', 
      dark: '#333333',
      contrastText: '#ffffff',
    },
    background: {
      default: '#ffffff',
      paper: '#fafafa',
    },
    text: {
      primary: '#000000',
      secondary: '#666666',
    },
    grey: {
      50: '#fafafa',
      100: '#f5f5f5',
      200: '#eeeeee',
      300: '#e0e0e0',
      400: '#bdbdbd',
      500: '#9e9e9e',
      600: '#757575',
      700: '#616161',
      800: '#424242',
      900: '#212121',
    },
  },
  typography: {
    fontFamily: '"Inter", "Roboto", "Helvetica Neue", "Arial", sans-serif',
    h4: {
      fontWeight: 600,
      color: '#000000',
    },
    h5: {
      fontWeight: 500,
      color: '#000000',
    },
    h6: {
      fontWeight: 500,
      color: '#000000',
    },
    subtitle1: {
      fontWeight: 400,
      color: '#666666',
    },
    body1: {
      color: '#000000',
    },
    body2: {
      color: '#333333',
    },
    caption: {
      color: '#666666',
    },
  },
  components: {
    MuiAppBar: {
      styleOverrides: {
        root: {
          backgroundColor: '#000000',
          color: '#ffffff',
          boxShadow: '0 1px 3px rgba(0,0,0,0.12)',
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundColor: '#ffffff',
          border: '1px solid #e0e0e0',
          boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        contained: {
          backgroundColor: '#000000',
          color: '#ffffff',
          boxShadow: 'none',
          '&:hover': {
            backgroundColor: '#333333',
            boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
          },
        },
        outlined: {
          borderColor: '#000000',
          color: '#000000',
          '&:hover': {
            backgroundColor: '#f5f5f5',
            borderColor: '#000000',
          },
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          backgroundColor: '#f5f5f5',
          color: '#000000',
          border: '1px solid #e0e0e0',
        },
        filled: {
          backgroundColor: '#000000',
          color: '#ffffff',
        },
      },
    },
    MuiAccordion: {
      styleOverrides: {
        root: {
          border: '1px solid #e0e0e0',
          '&:before': {
            display: 'none',
          },
          '&.Mui-expanded': {
            margin: '0',
          },
        },
      },
    },
    MuiSlider: {
      styleOverrides: {
        root: {
          color: '#000000',
        },
      },
    },
  },
});

const drawerWidth = 400;

function App() {
  const [allPois, setAllPois] = useState<POI[]>([]); // Store all fetched POIs
  const [filteredPois, setFilteredPois] = useState<POI[]>([]); // Currently visible POIs
  const [regions, setRegions] = useState<FunctionalRegion[]>([]);
  const [loading, setLoading] = useState(false);
  const [poisLoaded, setPoisLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mapBounds, setMapBounds] = useState<MapBounds | null>(null);
  const [dataBounds, setDataBounds] = useState<MapBounds | null>(null); // Bounds where data was loaded
  const [currentTabIndex, setCurrentTabIndex] = useState(0);
  const [welcomeDialog, setWelcomeDialog] = useState(true); // Show welcome on first load
  const [currentColorScheme, setCurrentColorScheme] = useState(getCurrentColorScheme());
  const [categories, setCategories] = useState(POI_CATEGORIES);
  const [advancedStatistics, setAdvancedStatistics] = useState<AdvancedStatistics | null>(null);
  const [screenshotMode, setScreenshotMode] = useState(false);
  
  const [config, setConfig] = useState<AnalysisConfig>({
    clusteringMethod: 'kmeans',
    numberOfClusters: 5,
    densityRadius: 500,
    minPoisPerRegion: 10,
    poiTypes: [], // Start empty
    poiCategories: [], // Start empty - user must select
    poiSubcategories: [], // Start empty - user must select
    kernelBandwidth: 1000,
    enableKernelDensity: true,
    enableClustering: true,
    enableConvexHull: true,
    enableVoronoi: false,
    sprayDensity: 1.0,
    clearDataOnReanalysis: false, // No longer needed with live updates
  });

  const [visualizationOptions, setVisualizationOptions] = useState<VisualizationOptions>({
    showPOIs: true,
    showRegions: true,
    showCentroids: true,
    showHeatmap: false,
    showSprayEffect: false,
    showContours: false,
    showHexbins: false,
    showDensityGrid: false,
    showVoronoi: false,
    voronoiMode: 'centroids',
    regionOpacity: 0.7,
    poiOpacity: 0.8,
    heatmapOpacity: 0.6,
    sprayOpacity: 0.5,
    contourOpacity: 0.6,
    hexbinOpacity: 0.7,
    voronoiOpacity: 0.6,
  });

  const overpassService = new OverpassService();
  const regionAnalyzer = new RegionAnalyzer();

  const handleMapBoundsChange = useCallback((bounds: MapBounds) => {
    setMapBounds(bounds);
  }, []);

  const clearAllData = useCallback(() => {
    setAllPois([]);
    setFilteredPois([]);
    setRegions([]);
    setPoisLoaded(false);
    setDataBounds(null); // Clear data bounds when clearing data
    setError(null);
  }, []);

  // Load ALL POIs for the current map area
  const loadAllPOIs = async () => {
    if (!mapBounds) return;

    setLoading(true);
    setError(null);
    
    try {
      // Store the bounds where data is being loaded
      setDataBounds(mapBounds);
      
      // Fetch ALL subcategories from ALL categories (comprehensive coverage)
      const allSubcategories = POI_CATEGORIES.flatMap(cat => 
        cat.subcategories.map(sub => sub.name)
      );
      
      console.log(`Loading POIs for ${allSubcategories.length} subcategories:`, allSubcategories);
      
      const fetchedPois = await overpassService.fetchPOIs(mapBounds, allSubcategories);
      setAllPois(fetchedPois);
      setPoisLoaded(true);
      
      console.log(`Loaded ${fetchedPois.length} total POIs`);
      
      // Apply current filters to the newly loaded data
      filterPOIs(fetchedPois, config);
      
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch POIs');
    } finally {
      setLoading(false);
    }
  };

  // Filter POIs based on current selection (LIVE)
  const filterPOIs = useCallback((pois: POI[], currentConfig: AnalysisConfig) => {
    console.log(`\n=== FILTER POIs START ===`);
    console.log(`Input: ${pois.length} POIs`);
    console.log('Selected categories:', currentConfig.poiCategories);
    console.log('Selected subcategories:', currentConfig.poiSubcategories);
    
    // IMMEDIATE VISUAL CLEARING - Clear everything first for instant feedback
    setFilteredPois([]);
    setRegions([]);
    
    // Debug: Log first few POIs to see their structure
    if (pois.length > 0) {
      console.log('Sample POIs:');
      pois.slice(0, 3).forEach((poi, i) => {
        console.log(`  ${i + 1}. ID: ${poi.id}, Category: "${poi.category}", Subcategory: "${poi.subcategory}", Name: "${poi.name}"`);
      });
    }
    
    // If no categories or subcategories are selected, show nothing
    if (currentConfig.poiCategories.length === 0 && currentConfig.poiSubcategories.length === 0) {
      console.log('No categories or subcategories selected, showing 0 POIs');
      console.log(`=== FILTER POIs END ===\n`);
      return;
    }
    
    let filtered = pois;
    
    // Filter by categories if any are selected
    if (currentConfig.poiCategories.length > 0) {
      const beforeCategoryFilter = filtered.length;
      filtered = filtered.filter(poi => {
        const included = currentConfig.poiCategories.includes(poi.category);
        return included;
      });
      console.log(`After category filtering: ${filtered.length} POIs (removed ${beforeCategoryFilter - filtered.length})`);
    }
    
    // Filter by subcategories if any are selected (in addition to category filtering)
    if (currentConfig.poiSubcategories.length > 0) {
      const beforeSubcategoryFilter = filtered.length;
      filtered = filtered.filter(poi => {
        const subcategoryMatch = currentConfig.poiSubcategories.includes(poi.subcategory);
        return subcategoryMatch;
      });
      console.log(`After subcategory filtering: ${filtered.length} POIs (removed ${beforeSubcategoryFilter - filtered.length})`);
    }
    
    console.log(`Final filtered POIs: ${filtered.length}`);
    
    // Debug: Show breakdown by category
    const categoryBreakdown: Record<string, number> = {};
    filtered.forEach(poi => {
      categoryBreakdown[poi.category] = (categoryBreakdown[poi.category] || 0) + 1;
    });
    console.log('Category breakdown:', categoryBreakdown);
    
    console.log(`Setting filteredPois state to ${filtered.length} POIs`);
    setFilteredPois(filtered);
    console.log(`=== FILTER POIs END ===\n`);
  }, []);

  // Analyse regions in real-time (LIVE)
  const analyseRegionsLive = useCallback(async (pois: POI[], currentConfig: AnalysisConfig) => {
    console.log(`analyseRegionsLive called with ${pois.length} POIs`);
    console.log('Config for analysis:', { 
      clustering: currentConfig.enableClustering, 
      method: currentConfig.clusteringMethod, 
      clusters: currentConfig.numberOfClusters,
      minPoisPerRegion: currentConfig.minPoisPerRegion 
    });
    
    try {
      // IMMEDIATE VISUAL CLEARING - Clear all regions and force visualisation update
      setRegions([]);
      // Force immediate visualisation clearing by updating timestamp
      setVisualizationOptions(prev => ({ 
        ...prev, 
        lastUpdate: Date.now() 
      } as VisualizationOptions));
      
      const analysedRegions = await regionAnalyzer.analyzeRegions(pois, currentConfig);
      console.log(`Region analysis complete: ${analysedRegions.length} regions generated`);
      analysedRegions.forEach((region, index) => {
        console.log(`  Region ${index + 1}: ${region.pois.length} POIs, category: ${region.properties.dominantCategory}`);
      });
      setRegions(analysedRegions);
    } catch (err) {
      console.error('Failed to analyse regions:', err);
      setRegions([]);
    }
  }, []);

  // Trigger region analysis when filtered POIs change
  useEffect(() => {
    if (filteredPois.length > 0) {
      console.log(`useEffect: Triggering region analysis with ${filteredPois.length} filtered POIs`);
      // Create a snapshot of the current config to avoid stale closure issues
      const currentConfig = {
        clusteringMethod: config.clusteringMethod,
        numberOfClusters: config.numberOfClusters,
        densityRadius: config.densityRadius,
        minPoisPerRegion: config.minPoisPerRegion,
        enableKernelDensity: config.enableKernelDensity,
        enableClustering: config.enableClustering,
        enableConvexHull: config.enableConvexHull,
        kernelBandwidth: config.kernelBandwidth,
        poiTypes: config.poiTypes,
        poiCategories: config.poiCategories,
        poiSubcategories: config.poiSubcategories,
        enableVoronoi: config.enableVoronoi,
        sprayDensity: config.sprayDensity,
        clearDataOnReanalysis: config.clearDataOnReanalysis
      };
      analyseRegionsLive(filteredPois, currentConfig);
    } else {
      // Clear regions immediately when no POIs to analyse
      console.log(`useEffect: No POIs to analyse, clearing regions`);
      setRegions([]);
    }
  }, [
    filteredPois, // Use the full array, not just length
    // Include ALL analysis-affecting config properties
    config.enableClustering, 
    config.clusteringMethod, 
    config.numberOfClusters, 
    config.minPoisPerRegion,
    config.enableKernelDensity,
    config.enableConvexHull,
    config.enableVoronoi,
    config.densityRadius,
    config.kernelBandwidth,
    config.sprayDensity,
    // Include category selection as these affect the analysis
    config.poiCategories,
    config.poiSubcategories,
    // Removed regions.length dependency to avoid preventing clearing
    analyseRegionsLive
  ]);

  // Force visualisation update when regions change
  useEffect(() => {
    if (regions.length > 0) {
      console.log(`Regions updated: ${regions.length} regions available for visualisation`);
      // Force a re-render of visualisations by updating their timestamp
      setVisualizationOptions(prev => ({ 
        ...prev, 
        // Add a timestamp to force re-render without changing actual options
        lastUpdate: Date.now() 
      } as VisualizationOptions));
      
      // Compute advanced statistics when regions are available
      if (filteredPois.length > 0) {
        const stats = StatisticsService.generateAdvancedStatistics(
          filteredPois, 
          regions, 
          mapBounds || undefined
        );
        setAdvancedStatistics(stats);
      }
    } else {
      setAdvancedStatistics(null);
    }
  }, [regions, filteredPois, mapBounds]);

  // Update config and trigger live updates
  const handleConfigChange = useCallback(<K extends keyof AnalysisConfig>(key: K, value: AnalysisConfig[K]) => {
    const newConfig = { ...config, [key]: value };
    setConfig(newConfig);
    
    console.log(`Config changed: ${key}`, value);
    
    // If POIs are loaded, immediately filter and analyze
    if (poisLoaded && allPois.length > 0) {
      console.log('Triggering live filter update');
      filterPOIs(allPois, newConfig);
    } else {
      console.log('POIs not loaded yet, skipping filter');
    }
  }, [config, poisLoaded, allPois, filterPOIs]);

  const handleVisualizationChange = <K extends keyof VisualizationOptions>(key: K, value: VisualizationOptions[K]) => {
    console.log(`Visualisation setting changed: ${key}`, value);
    setVisualizationOptions(prev => ({ ...prev, [key]: value }));
  };

  // Handle color scheme changes (should not affect data, only colors)
  const handleColorSchemeChange = useCallback((schemeName: string) => {
    console.log('Changing color scheme to:', schemeName);
    setCurrentColorScheme(schemeName);
    updateGlobalColorScheme(schemeName);
    setCategories([...POI_CATEGORIES]); // Force re-render with new colors
    
    // No need to reload data, just update the display
  }, []);

  // Handle category selection changes
  const handleCategoryToggle = useCallback((categoryName: string) => {
    const isSelected = config.poiCategories.includes(categoryName);
    const category = categories.find(cat => cat.name === categoryName);
    
    if (!category) return;
    
    const newCategories = isSelected
      ? config.poiCategories.filter(c => c !== categoryName)
      : [...config.poiCategories, categoryName];
    
    // When selecting a category, also select all its subcategories
    // When deselecting a category, also deselect all its subcategories
    const categorySubcategories = category.subcategories.map(sub => sub.name);
    const newSubcategories = isSelected
      ? config.poiSubcategories.filter(sub => !categorySubcategories.includes(sub))
      : [...new Set([...config.poiSubcategories, ...categorySubcategories])]; // Use Set to avoid duplicates
    
    console.log('Category toggle:', categoryName, 'New selection:', newCategories);
    console.log('Auto-selecting subcategories:', categorySubcategories);
    console.log('New subcategory selection:', newSubcategories);
    
    // Create new config
    const newConfig = {
      ...config,
      poiCategories: newCategories,
      poiSubcategories: newSubcategories
    };
    
    // Update config state
    setConfig(newConfig);
    
    // Trigger live filtering with the new config
    if (poisLoaded && allPois.length > 0) {
      console.log('Triggering live filter update with auto-selected subcategories');
      filterPOIs(allPois, newConfig);
    }
  }, [config, categories, poisLoaded, allPois, filterPOIs]);

  // Handle subcategory selection changes  
  const handleSubcategoryToggle = useCallback((subcategoryName: string, isChecked: boolean) => {
    const newSubcategories = isChecked
      ? [...config.poiSubcategories, subcategoryName]
      : config.poiSubcategories.filter(s => s !== subcategoryName);
    
    // Find which category this subcategory belongs to
    const parentCategory = categories.find(cat => 
      cat.subcategories.some(sub => sub.name === subcategoryName)
    );
    
    let newCategories = [...config.poiCategories];
    
    if (parentCategory) {
      const allCategorySubcategories = parentCategory.subcategories.map(sub => sub.name);
      const selectedCategorySubcategories = newSubcategories.filter(sub => 
        allCategorySubcategories.includes(sub)
      );
      
      // If selecting a subcategory and category is not selected, select the category
      if (isChecked && !config.poiCategories.includes(parentCategory.name)) {
        newCategories = [...config.poiCategories, parentCategory.name];
        console.log('Auto-selecting parent category:', parentCategory.name);
      }
      // If deselecting and no subcategories remain for this category, deselect the category
      else if (!isChecked && selectedCategorySubcategories.length === 0) {
        newCategories = config.poiCategories.filter(c => c !== parentCategory.name);
        console.log('Auto-deselecting parent category:', parentCategory.name);
      }
    }
    
    console.log('Subcategory toggle:', subcategoryName, 'New selection:', newSubcategories);
    console.log('Updated categories:', newCategories);
    
    // Create new config
    const newConfig = {
      ...config,
      poiCategories: newCategories,
      poiSubcategories: newSubcategories
    };
    
    // Update config state
    setConfig(newConfig);
    
    // Trigger live filtering with the new config
    if (poisLoaded && allPois.length > 0) {
      console.log('Triggering live filter update from subcategory change');
      filterPOIs(allPois, newConfig);
    }
  }, [config, categories, poisLoaded, allPois, filterPOIs]);

  // Keyboard shortcut for screenshot mode (Ctrl+Shift+S)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.shiftKey && event.key === 'S') {
        event.preventDefault();
        setScreenshotMode(prev => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const renderControlsTab = () => (
    <Stack spacing={2}>
      <Paper sx={{ p: 2 }}>
        <Typography variant="h6" gutterBottom>
          <PlayArrow sx={{ mr: 1, verticalAlign: 'middle' }} />
          Data Loading
        </Typography>
        
        <Stack spacing={2}>
          <Button
            variant="contained"
            onClick={loadAllPOIs}
            disabled={loading || !mapBounds}
            startIcon={loading ? <CircularProgress size={20} /> : <PlayArrow />}
            fullWidth
          >
            {loading ? 'Loading All POIs...' : 'Load All POIs in Area'}
          </Button>
          
          {poisLoaded && (
            <Alert severity="success">
              {allPois.length} POIs loaded. Showing {filteredPois.length} filtered POIs with {regions.length} regions.
            </Alert>
          )}
          
          <Button
            variant="outlined"
            onClick={clearAllData}
            startIcon={<Clear />}
            fullWidth
            color="warning"
          >
            Clear All Data
          </Button>
        </Stack>
      </Paper>
      <Paper sx={{ p: 2 }}>
        <Typography variant="h6" gutterBottom>
          Screenshot Mode
        </Typography>
        
        <FormControlLabel
          control={
            <Switch
              checked={screenshotMode}
              onChange={(e) => setScreenshotMode(e.target.checked)}
            />
          }
          label="Hide UI for screenshots"
        />
      </Paper>
    </Stack>
  );

  const renderPOISelectionTab = () => (
    <Stack spacing={2}>
      {/* Color Scheme Selection */}
      <Paper sx={{ p: 2 }}>
        <Typography variant="h6" gutterBottom>
          <ColorLens sx={{ mr: 1, verticalAlign: 'middle' }} />
          Color Schemes (Colorbrewer)
        </Typography>
        
        <FormControl fullWidth size="small" sx={{ mb: 2 }}>
          <InputLabel>Color Scheme</InputLabel>
          <Select
            value={currentColorScheme}
            onChange={(e) => handleColorSchemeChange(e.target.value)}
            label="Color Scheme"
          >
            {POICategoryManager.getColorSchemes().map((scheme) => (
              <MenuItem key={scheme.name} value={scheme.name}>
                <Box display="flex" alignItems="center" gap={1}>
                  <Box display="flex" gap={0.5}>
                    {scheme.colors.slice(0, 5).map((color, i) => (
                      <Box
                        key={i}
                        sx={{
                          width: 12,
                          height: 12,
                          backgroundColor: color.hex,
                          borderRadius: 0.5
                        }}
                      />
                    ))}
                  </Box>
                  <Typography>{scheme.name} ({scheme.type})</Typography>
                </Box>
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        
        <Typography variant="body2" color="text.secondary">
          Professional categorical colour schemes for OSM feature visualisation
        </Typography>
      </Paper>

      {/* Category Selection */}
      <Paper sx={{ p: 2 }}>
        <Typography variant="h6" gutterBottom>
          <Category sx={{ mr: 1, verticalAlign: 'middle' }} />
          OSM Categories ({categories.length} total)
        </Typography>
        
        {/* Quick Selection Buttons */}
        <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
          <Button
            size="small"
            variant="outlined"
            onClick={() => {
              const allCategories = categories.map(cat => cat.name);
              const allSubcategories = categories.flatMap(cat => 
                cat.subcategories.map(sub => sub.name)
              );
              setConfig(prev => ({
                ...prev,
                poiCategories: allCategories,
                poiSubcategories: allSubcategories
              }));
              if (poisLoaded && allPois.length > 0) {
                const newConfig = {
                  ...config,
                  poiCategories: allCategories,
                  poiSubcategories: allSubcategories
                };
                filterPOIs(allPois, newConfig);
              }
            }}
            disabled={config.poiCategories.length === categories.length}
          >
            Select All OSM
          </Button>
          <Button
            size="small"
            variant="outlined"
            color="warning"
            onClick={() => {
              setConfig(prev => ({
                ...prev,
                poiCategories: [],
                poiSubcategories: []
              }));
              if (poisLoaded && allPois.length > 0) {
                const newConfig = {
                  ...config,
                  poiCategories: [],
                  poiSubcategories: []
                };
                filterPOIs(allPois, newConfig);
              }
            }}
            disabled={config.poiCategories.length === 0}
          >
            Clear All
          </Button>
        </Stack>
        
        <Grid container spacing={1} sx={{ mb: 2 }}>
          {categories.map((category) => (
            <Grid item xs={6} key={category.name}>
              <Chip
                label={category.label}
                variant={config.poiCategories.includes(category.name) ? "filled" : "outlined"}
                color={config.poiCategories.includes(category.name) ? "primary" : "default"}
                onClick={() => handleCategoryToggle(category.name)}
                sx={{ 
                  width: '100%',
                  backgroundColor: config.poiCategories.includes(category.name) ? category.color : undefined,
                  color: config.poiCategories.includes(category.name) ? getOptimalTextColor(category.color) : undefined,
                  border: config.poiCategories.includes(category.name) ? `1px solid ${category.color}` : undefined,
                  '& .MuiChip-label': {
                    color: config.poiCategories.includes(category.name) ? getOptimalTextColor(category.color) : undefined,
                    fontWeight: config.poiCategories.includes(category.name) ? 'bold' : 'normal'
                  },
                  '&:hover': {
                    backgroundColor: category.color,
                    color: getOptimalTextColor(category.color),
                    '& .MuiChip-label': {
                      color: getOptimalTextColor(category.color)
                    },
                    opacity: 0.9,
                  }
                }}
                size="small"
              />
            </Grid>
          ))}
        </Grid>
        
        {poisLoaded && (
          <Alert severity="info" sx={{ mt: 1 }}>
            {config.poiCategories.length} OSM categories selected ({POI_CATEGORIES.reduce((sum, cat) => sum + cat.subcategories.length, 0)} total subcategories available).
          </Alert>
        )}
      </Paper>

      {/* Subcategory Selection */}
      <Paper sx={{ p: 2 }}>
        <Typography variant="h6" gutterBottom>
          OSM Subcategories ({POI_CATEGORIES.reduce((sum, cat) => sum + cat.subcategories.length, 0)} total)
        </Typography>
        
        {config.poiCategories.length === 0 && (
          <Alert severity="info">
            Select categories above to see their subcategories
          </Alert>
        )}
        
        {categories.filter(cat => config.poiCategories.includes(cat.name)).map((category) => (
          <Accordion key={category.name} defaultExpanded>
            <AccordionSummary expandIcon={<ExpandMore />}>
              <Box display="flex" alignItems="center" gap={1}>
                <Box
                  sx={{
                    width: 16,
                    height: 16,
                    backgroundColor: category.color,
                    borderRadius: 1
                  }}
                />
                <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
                  {category.label}
                </Typography>
                <Chip 
                  label={`${category.subcategories.filter(sub => config.poiSubcategories.includes(sub.name)).length}/${category.subcategories.length}`}
                  size="small" 
                  variant="outlined" 
                />
              </Box>
            </AccordionSummary>
            <AccordionDetails>
              <Stack spacing={1}>
                {category.subcategories.map((subcategory) => (
                  <FormControlLabel
                    key={subcategory.name}
                    control={
                      <Switch
                        checked={config.poiSubcategories.includes(subcategory.name)}
                        onChange={(e) => handleSubcategoryToggle(subcategory.name, e.target.checked)}
                        size="small"
                      />
                    }
                    label={
                      <Box>
                        <Typography variant="body2" fontWeight="medium">
                          {subcategory.label}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {subcategory.examples.slice(0, 3).join(', ')}
                        </Typography>
                        <Typography variant="caption" color="primary" display="block">
                          {subcategory.overpassQueries.join(', ')}
                        </Typography>
                      </Box>
                    }
                  />
                ))}
              </Stack>
            </AccordionDetails>
          </Accordion>
        ))}
        
        {poisLoaded && config.poiSubcategories.length > 0 && (
          <Alert severity="success" sx={{ mt: 2 }}>
            {config.poiSubcategories.length} subcategories selected. 
            Showing {filteredPois.length} POIs from {allPois.length} total.
          </Alert>
        )}
      </Paper>
    </Stack>
  );

  const renderAnalysisTab = () => (
    <Stack spacing={2}>
      <Paper sx={{ p: 2 }}>
        <Typography variant="h6" gutterBottom>
          <Tune sx={{ mr: 1, verticalAlign: 'middle' }} />
          Clustering Settings
        </Typography>

        <Stack spacing={2}>
          <FormControl fullWidth size="small">
            <InputLabel>Clustering Method</InputLabel>
            <Select
              value={config.clusteringMethod}
              label="Clustering Method"
              onChange={(e) => handleConfigChange('clusteringMethod', e.target.value as AnalysisConfig['clusteringMethod'])}
            >
              <MenuItem value="kmeans">K-Means (Even Distribution)</MenuItem>
              <MenuItem value="dbscan">DBSCAN (Density-Based)</MenuItem>
              <MenuItem value="hierarchical">Hierarchical (Multi-Level)</MenuItem>
            </Select>
          </FormControl>

          <Box>
            <Typography gutterBottom>
              Number of Clusters: {config.numberOfClusters}
            </Typography>
            <Slider
              value={config.numberOfClusters}
              onChange={(_, value) => handleConfigChange('numberOfClusters', value as number)}
              min={2}
              max={20}
              step={1}
              marks
              valueLabelDisplay="auto"
            />
          </Box>

          <Box>
            <Typography gutterBottom>
              Density Radius: {config.densityRadius}m
            </Typography>
            <Slider
              value={config.densityRadius}
              onChange={(_, value) => handleConfigChange('densityRadius', value as number)}
              min={100}
              max={2000}
              step={100}
              valueLabelDisplay="auto"
            />
          </Box>

          <TextField
            label="Min POIs per Region"
            type="number"
            value={config.minPoisPerRegion}
            onChange={(e) => handleConfigChange('minPoisPerRegion', parseInt(e.target.value))}
            size="small"
            fullWidth
          />
        </Stack>
      </Paper>

      <Paper sx={{ p: 2 }}>
        <Typography variant="h6" gutterBottom>
          Analysis Options
        </Typography>
        
        <Stack spacing={1}>
          <FormControlLabel
            control={
              <Switch
                checked={config.enableKernelDensity}
                onChange={(e) => handleConfigChange('enableKernelDensity', e.target.checked)}
              />
            }
            label="Kernel Density Estimation"
          />
          
          <FormControlLabel
            control={
              <Switch
                checked={config.enableClustering}
                onChange={(e) => handleConfigChange('enableClustering', e.target.checked)}
              />
            }
            label="POI Clustering"
          />
          
          <FormControlLabel
            control={
              <Switch
                checked={config.enableConvexHull}
                onChange={(e) => handleConfigChange('enableConvexHull', e.target.checked)}
              />
            }
            label="Convex Hull Regions"
          />
        </Stack>
      </Paper>
    </Stack>
  );

  const renderVisualizationTab = () => (
    <Stack spacing={2}>
      {/* Advanced Visualizations */}
      <Paper sx={{ p: 2 }}>
                  <Typography variant="h6" gutterBottom>
            <Palette sx={{ mr: 1, verticalAlign: 'middle' }} />
            Advanced Visualisations
          </Typography>
          
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Post-processing visualisation layers applied to functional regions
          </Typography>
        
        <Stack spacing={2}>
          <FormControlLabel
            control={
              <Switch
                checked={visualizationOptions.showHeatmap}
                onChange={(e) => handleVisualizationChange('showHeatmap', e.target.checked)}
              />
            }
            label={
              <Box>
                <Typography variant="body2" fontWeight="medium">Region Density Heatmap</Typography>
                <Typography variant="caption" color="text.secondary">
                  Heat intensity based on POI density and region strength
                </Typography>
              </Box>
            }
          />
          
          <FormControlLabel
            control={
              <Switch
                checked={visualizationOptions.showSprayEffect}
                onChange={(e) => handleVisualizationChange('showSprayEffect', e.target.checked)}
              />
            }
            label={
              <Box>
                <Typography variant="body2" fontWeight="medium">Region Influence Spray</Typography>
                <Typography variant="caption" color="text.secondary">
                  Artistic point clouds filling actual region areas
                </Typography>
              </Box>
            }
          />
          
          <FormControlLabel
            control={
              <Switch
                checked={visualizationOptions.showVoronoi}
                onChange={(e) => handleVisualizationChange('showVoronoi', e.target.checked)}
              />
            }
            label={
              <Box>
                <Typography variant="body2" fontWeight="medium">Voronoi Diagrams</Typography>
                <Typography variant="caption" color="text.secondary">
                  Spatial influence zones around points
                </Typography>
              </Box>
            }
          />
          
          {visualizationOptions.showVoronoi && (
            <Box sx={{ ml: 4, p: 1, bgcolor: 'action.hover', borderRadius: 1 }}>
              <FormControl size="small" fullWidth>
                <InputLabel>Voronoi Mode</InputLabel>
                <Select
                  value={visualizationOptions.voronoiMode}
                  label="Voronoi Mode"
                  onChange={(e) => handleVisualizationChange('voronoiMode', e.target.value as 'centroids' | 'pois')}
                >
                  <MenuItem value="centroids">Region Centroids</MenuItem>
                  <MenuItem value="pois">Individual POIs</MenuItem>
                </Select>
              </FormControl>
              <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                Choose seed points for Voronoi cell generation
              </Typography>
            </Box>
          )}
          
          <FormControlLabel
            control={
              <Switch
                checked={visualizationOptions.showContours}
                onChange={(e) => handleVisualizationChange('showContours', e.target.checked)}
              />
            }
            label={
              <Box>
                <Typography variant="body2" fontWeight="medium">Region Influence Contours</Typography>
                <Typography variant="caption" color="text.secondary">
                  Multi-level contour lines showing influence boundaries
                </Typography>
              </Box>
            }
          />
          
          <FormControlLabel
            control={
              <Switch
                checked={visualizationOptions.showDensityGrid}
                onChange={(e) => handleVisualizationChange('showDensityGrid', e.target.checked)}
              />
            }
            label={
              <Box>
                <Typography variant="body2" fontWeight="medium">Region Influence Grid</Typography>
                <Typography variant="caption" color="text.secondary">
                  Statistical grid showing spatial influence patterns
                </Typography>
              </Box>
            }
          />

          <FormControlLabel
            control={
              <Switch
                checked={visualizationOptions.showHexbins}
                onChange={(e) => handleVisualizationChange('showHexbins', e.target.checked)}
              />
            }
            label={
              <Box>
                <Typography variant="body2" fontWeight="medium">Region Quality Indicators</Typography>
                <Typography variant="caption" color="text.secondary">
                  Colour-coded confidence metrics for each region
                </Typography>
              </Box>
            }
          />
        </Stack>
      </Paper>

      {/* Base Layer Visibility */}
      <Paper sx={{ p: 2 }}>
        <Typography variant="h6" gutterBottom>
          Base Layer Visibility
        </Typography>
        
        <Stack spacing={1}>
          <FormControlLabel
            control={
              <Switch
                checked={visualizationOptions.showPOIs}
                onChange={(e) => handleVisualizationChange('showPOIs', e.target.checked)}
              />
            }
            label="Points of Interest (POIs)"
          />
          
          <FormControlLabel
            control={
              <Switch
                checked={visualizationOptions.showRegions}
                onChange={(e) => handleVisualizationChange('showRegions', e.target.checked)}
              />
            }
            label="Functional Regions"
          />
          
          <FormControlLabel
            control={
              <Switch
                checked={visualizationOptions.showCentroids}
                onChange={(e) => handleVisualizationChange('showCentroids', e.target.checked)}
              />
            }
            label="Region Centers"
          />
        </Stack>
      </Paper>

      {/* Opacity Controls */}
      <Paper sx={{ p: 2 }}>
        <Typography variant="h6" gutterBottom>
          Transparency Controls
        </Typography>
        
        <Stack spacing={2}>
          <Box>
            <Typography variant="body2">POI Opacity: {Math.round(visualizationOptions.poiOpacity * 100)}%</Typography>
            <Slider
              value={visualizationOptions.poiOpacity}
              onChange={(_, value) => handleVisualizationChange('poiOpacity', value as number)}
              min={0.1}
              max={1}
              step={0.1}
              valueLabelDisplay="auto"
              valueLabelFormat={(value) => `${Math.round(value * 100)}%`}
              disabled={!visualizationOptions.showPOIs}
            />
          </Box>
          
          <Box>
            <Typography variant="body2">Region Opacity: {Math.round(visualizationOptions.regionOpacity * 100)}%</Typography>
            <Slider
              value={visualizationOptions.regionOpacity}
              onChange={(_, value) => handleVisualizationChange('regionOpacity', value as number)}
              min={0.1}
              max={1}
              step={0.1}
              valueLabelDisplay="auto"
              valueLabelFormat={(value) => `${Math.round(value * 100)}%`}
              disabled={!visualizationOptions.showRegions}
            />
          </Box>

          <Box>
            <Typography variant="body2">Heatmap Opacity: {Math.round(visualizationOptions.heatmapOpacity * 100)}%</Typography>
            <Slider
              value={visualizationOptions.heatmapOpacity}
              onChange={(_, value) => handleVisualizationChange('heatmapOpacity', value as number)}
              min={0.1}
              max={1}
              step={0.1}
              valueLabelDisplay="auto"
              valueLabelFormat={(value) => `${Math.round(value * 100)}%`}
              disabled={!visualizationOptions.showHeatmap}
            />
          </Box>

          <Box>
            <Typography variant="body2">Spray Opacity: {Math.round(visualizationOptions.sprayOpacity * 100)}%</Typography>
            <Slider
              value={visualizationOptions.sprayOpacity}
              onChange={(_, value) => handleVisualizationChange('sprayOpacity', value as number)}
              min={0.1}
              max={1}
              step={0.1}
              valueLabelDisplay="auto"
              valueLabelFormat={(value) => `${Math.round(value * 100)}%`}
              disabled={!visualizationOptions.showSprayEffect}
            />
          </Box>

          <Box>
            <Typography variant="body2">Voronoi Opacity: {Math.round(visualizationOptions.voronoiOpacity * 100)}%</Typography>
            <Slider
              value={visualizationOptions.voronoiOpacity}
              onChange={(_, value) => handleVisualizationChange('voronoiOpacity', value as number)}
              min={0.1}
              max={1}
              step={0.1}
              valueLabelDisplay="auto"
              valueLabelFormat={(value) => `${Math.round(value * 100)}%`}
              disabled={!visualizationOptions.showVoronoi}
            />
          </Box>

          <Box>
            <Typography variant="body2">Contour Opacity: {Math.round(visualizationOptions.contourOpacity * 100)}%</Typography>
            <Slider
              value={visualizationOptions.contourOpacity}
              onChange={(_, value) => handleVisualizationChange('contourOpacity', value as number)}
              min={0.1}
              max={1}
              step={0.1}
              valueLabelDisplay="auto"
              valueLabelFormat={(value) => `${Math.round(value * 100)}%`}
              disabled={!visualizationOptions.showContours}
            />
          </Box>

          <Box>
            <Typography variant="body2">Grid Opacity: {Math.round(visualizationOptions.hexbinOpacity * 100)}%</Typography>
            <Slider
              value={visualizationOptions.hexbinOpacity}
              onChange={(_, value) => handleVisualizationChange('hexbinOpacity', value as number)}
              min={0.1}
              max={1}
              step={0.1}
              valueLabelDisplay="auto"
              valueLabelFormat={(value) => `${Math.round(value * 100)}%`}
              disabled={!visualizationOptions.showDensityGrid && !visualizationOptions.showHexbins}
            />
          </Box>
        </Stack>
      </Paper>
    </Stack>
  );

  const renderStatsTab = () => (
    <Stack spacing={2}>
      {/* Export Controls */}
      <Paper sx={{ p: 2 }}>
        <Typography variant="h6" gutterBottom>
          <Download sx={{ mr: 1, verticalAlign: 'middle' }} />
          Data Export
        </Typography>
        
        <Grid container spacing={1}>
          <Grid item xs={6}>
            <Button
              variant="outlined"
              onClick={() => {
                if (filteredPois.length > 0) {
                  const csv = ExportService.exportPOIsAsCSV(filteredPois);
                  ExportService.downloadAsFile(csv, ExportService.generateFilename('pois', 'csv'), 'text/csv');
                }
              }}
              disabled={filteredPois.length === 0}
              size="small"
              fullWidth
            >
              POIs CSV
            </Button>
          </Grid>
          <Grid item xs={6}>
            <Button
              variant="outlined"
              onClick={() => {
                if (filteredPois.length > 0) {
                  const geojson = ExportService.exportPOIsAsGeoJSON(filteredPois);
                  ExportService.downloadAsFile(geojson, ExportService.generateFilename('pois', 'geojson'), 'application/geo+json');
                }
              }}
              disabled={filteredPois.length === 0}
              size="small"
              fullWidth
            >
              POIs GeoJSON
            </Button>
          </Grid>
          <Grid item xs={6}>
            <Button
              variant="outlined"
              onClick={() => {
                if (regions.length > 0) {
                  const csv = ExportService.exportRegionsAsCSV(regions);
                  ExportService.downloadAsFile(csv, ExportService.generateFilename('regions', 'csv'), 'text/csv');
                }
              }}
              disabled={regions.length === 0}
              size="small"
              fullWidth
            >
              Regions CSV
            </Button>
          </Grid>
          <Grid item xs={6}>
            <Button
              variant="outlined"
              onClick={() => {
                if (regions.length > 0) {
                  const geojson = ExportService.exportRegionsAsGeoJSON(regions);
                  ExportService.downloadAsFile(geojson, ExportService.generateFilename('regions', 'geojson'), 'application/geo+json');
                }
              }}
              disabled={regions.length === 0}
              size="small"
              fullWidth
            >
              Regions GeoJSON
            </Button>
          </Grid>
          <Grid item xs={12}>
            <Button
              variant="contained"
              onClick={() => {
                if (advancedStatistics && filteredPois.length > 0 && regions.length > 0) {
                  ExportService.exportAllData(filteredPois, regions, advancedStatistics);
                }
              }}
              disabled={!advancedStatistics || filteredPois.length === 0 || regions.length === 0}
              size="small"
              fullWidth
            >
              Export All Data
            </Button>
          </Grid>
        </Grid>
      </Paper>

      {/* Data Loading Statistics */}
      <Paper sx={{ p: 2 }}>
        <Typography variant="h6" gutterBottom>
          <Timeline sx={{ mr: 1, verticalAlign: 'middle' }} />
          Data Statistics
        </Typography>
        
        <Grid container spacing={2}>
          <Grid item xs={6}>
            <Box textAlign="center">
              <Typography variant="h4" color="primary">
                {allPois.length}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Total POIs Loaded
              </Typography>
            </Box>
          </Grid>
          <Grid item xs={6}>
            <Box textAlign="center">
              <Typography variant="h4" color="secondary">
                {filteredPois.length}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Currently Visible
              </Typography>
            </Box>
          </Grid>
        </Grid>
        
        {poisLoaded && (
          <Box sx={{ mt: 2 }}>
            <Typography variant="body2" color="text.secondary">
              Coverage: {POI_CATEGORIES.length} categories, {POI_CATEGORIES.reduce((sum, cat) => sum + cat.subcategories.length, 0)} subcategories
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Based on OSM Map Features schema
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Filter efficiency: {allPois.length > 0 ? Math.round((filteredPois.length / allPois.length) * 100) : 0}% of data shown
            </Typography>
          </Box>
        )}
      </Paper>

      {/* Advanced Statistics */}
      {advancedStatistics && (
        <Paper sx={{ p: 2 }}>
          <Typography variant="h6" gutterBottom>
            <Assessment sx={{ mr: 1, verticalAlign: 'middle' }} />
            Advanced Statistical Analysis
          </Typography>
          
          <Accordion defaultExpanded>
            <AccordionSummary expandIcon={<ExpandMore />}>
              <Typography variant="subtitle2">Spatial Distribution Metrics</Typography>
            </AccordionSummary>
            <AccordionDetails>
              <Grid container spacing={2}>
                <Grid item xs={6}>
                  <Typography variant="body2">
                    <strong>Nearest Neighbour Index:</strong> {advancedStatistics.spatialMetrics.nearestNeighborIndex.toFixed(3)}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {advancedStatistics.spatialMetrics.nearestNeighborIndex < 1 ? 'Clustered' : 
                     advancedStatistics.spatialMetrics.nearestNeighborIndex > 1 ? 'Dispersed' : 'Random'} distribution
                  </Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="body2">
                    <strong>Spatial Autocorrelation:</strong> {advancedStatistics.spatialMetrics.spatialAutocorrelation.toFixed(3)}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Category spatial clustering
                  </Typography>
                </Grid>
              </Grid>
            </AccordionDetails>
          </Accordion>

          <Accordion>
            <AccordionSummary expandIcon={<ExpandMore />}>
              <Typography variant="subtitle2">Region Quality Metrics</Typography>
            </AccordionSummary>
            <AccordionDetails>
              <Grid container spacing={2}>
                <Grid item xs={6}>
                  <Typography variant="body2">
                    <strong>Average Compactness:</strong> {advancedStatistics.regionMetrics.averageCompactness.toFixed(3)}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Shape regularity (1.0 = perfect circle)
                  </Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="body2">
                    <strong>Coverage Efficiency:</strong> {(advancedStatistics.regionMetrics.coverageEfficiency * 100).toFixed(1)}%
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Area utilization
                  </Typography>
                </Grid>
              </Grid>
            </AccordionDetails>
          </Accordion>

          <Accordion>
            <AccordionSummary expandIcon={<ExpandMore />}>
              <Typography variant="subtitle2">Clustering Performance</Typography>
            </AccordionSummary>
            <AccordionDetails>
              <Grid container spacing={2}>
                <Grid item xs={6}>
                  <Typography variant="body2">
                    <strong>Silhouette Score:</strong> {advancedStatistics.clusteringQuality.silhouetteScore.toFixed(3)}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Clustering quality (-1 to 1, higher better)
                  </Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="body2">
                    <strong>Clustering Efficiency:</strong> {advancedStatistics.clusteringQuality.clusteringEfficiency.toFixed(2)}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Inter/intra distance ratio
                  </Typography>
                </Grid>
              </Grid>
            </AccordionDetails>
          </Accordion>

          <Accordion>
            <AccordionSummary expandIcon={<ExpandMore />}>
              <Typography variant="subtitle2">Distribution Analysis</Typography>
            </AccordionSummary>
            <AccordionDetails>
              <Grid container spacing={2}>
                <Grid item xs={4}>
                  <Typography variant="body2">
                    <strong>Avg POIs/Region:</strong> {advancedStatistics.distributionAnalysis.poisPerRegion.mean.toFixed(1)}
                  </Typography>
                </Grid>
                <Grid item xs={4}>
                  <Typography variant="body2">
                    <strong>Density Hotspots:</strong> {advancedStatistics.distributionAnalysis.densityMetrics.hotspotCount}
                  </Typography>
                </Grid>
                <Grid item xs={4}>
                  <Typography variant="body2">
                    <strong>Category Diversity:</strong> {advancedStatistics.categoryAnalysis.categoryMixing.toFixed(2)}
                  </Typography>
                </Grid>
              </Grid>
            </AccordionDetails>
          </Accordion>

          <Divider sx={{ my: 1 }} />
          
          <Stack direction="row" spacing={1}>
            <Button
              size="small"
              variant="outlined"
              onClick={() => {
                const csv = ExportService.exportStatisticsAsCSV(advancedStatistics);
                ExportService.downloadAsFile(csv, ExportService.generateFilename('statistics', 'csv'), 'text/csv');
              }}
            >
              Export Statistics
            </Button>
            <Button
              size="small"
              variant="outlined"
              onClick={() => {
                const csv = ExportService.exportCategoriesAsCSV(advancedStatistics);
                ExportService.downloadAsFile(csv, ExportService.generateFilename('categories', 'csv'), 'text/csv');
              }}
            >
              Export Categories
            </Button>
          </Stack>
        </Paper>
      )}

      {/* Category Breakdown */}
      {poisLoaded && (
        <Paper sx={{ p: 2 }}>
          <Typography variant="h6" gutterBottom>
            Category Breakdown
          </Typography>
          
          {config.poiCategories.length > 0 ? (
            <Stack spacing={1}>
              {config.poiCategories.map((categoryName) => {
                const category = categories.find(cat => cat.name === categoryName);
                const categoryPois = filteredPois.filter(poi => poi.category === categoryName);
                
                if (!category) return null;
                
                return (
                  <Box key={categoryName} display="flex" alignItems="center" justifyContent="space-between">
                    <Box display="flex" alignItems="center" gap={1}>
                      <Box
                        sx={{
                          width: 12,
                          height: 12,
                          backgroundColor: category.color,
                          borderRadius: 1
                        }}
                      />
                      <Typography variant="body2">
                        {category.label}
                      </Typography>
                    </Box>
                    <Chip 
                      label={categoryPois.length}
                      size="small"
                      variant="outlined"
                      sx={{ 
                        backgroundColor: category.color, 
                        color: getOptimalTextColor(category.color),
                        border: `1px solid ${category.color}`,
                        '& .MuiChip-label': {
                          color: getOptimalTextColor(category.color),
                          fontWeight: 'bold'
                        }
                      }}
                    />
                  </Box>
                );
              })}
            </Stack>
          ) : (
            <Typography variant="body2" color="text.secondary">
              Select categories to see breakdown
            </Typography>
          )}
        </Paper>
      )}

      {/* Region Statistics */}
      {regions.length > 0 && (
        <Paper sx={{ p: 2 }}>
          <Typography variant="h6" gutterBottom>
            Region Analysis Results
          </Typography>
          
          <Box sx={{ mb: 2 }}>
            <Typography variant="body2">
              <strong>{regions.length}</strong> functional regions identified
            </Typography>
            <Typography variant="body2">
              Average POIs per region: <strong>{Math.round(filteredPois.length / regions.length)}</strong>
            </Typography>
          </Box>
          
          {regions.slice(0, 5).map((region, index) => (
            <Accordion key={region.id}>
              <AccordionSummary expandIcon={<ExpandMore />}>
                <Typography variant="body2">
                  Region {index + 1} ({region.pois.length} POIs)
                </Typography>
              </AccordionSummary>
              <AccordionDetails>
                <Stack spacing={1}>
                  <Typography variant="caption">
                    Density: {region.properties.density?.toFixed(2)} POIs/km²
                  </Typography>
                  <Typography variant="caption">
                    Area: {region.properties.area?.toFixed(2)} km²
                  </Typography>
                  {region.properties.centroid && (
                                       <Typography variant="caption">
                     Centre: [{region.properties.centroid.coordinates[1].toFixed(4)}, {region.properties.centroid.coordinates[0].toFixed(4)}]
                   </Typography>
                  )}
                  {region.properties.dominantCategory && (
                    <Typography variant="caption">
                      Dominant Category: {region.properties.dominantCategory}
                    </Typography>
                  )}
                </Stack>
              </AccordionDetails>
            </Accordion>
          ))}
          
          {regions.length > 5 && (
            <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
              ... and {regions.length - 5} more regions
            </Typography>
          )}
        </Paper>
      )}

    </Stack>
  );

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Box sx={{ display: 'flex', height: '100vh' }}>
        {/* App Bar */}
        {!screenshotMode && (
          <AppBar
            position="fixed"
            sx={{ 
              zIndex: (theme) => theme.zIndex.drawer + 1,
              backgroundColor: '#000000',
              color: '#ffffff',
              boxShadow: '0 1px 3px rgba(0,0,0,0.12)',
            }}
          >
            <Toolbar>
              <img
                src="/logo.png"
                alt="PlaceCrafter Logo"
                style={{
                  height: '32px',
                  width: 'auto',
                  marginRight: '16px',
                }}
              />
              <Box sx={{ flexGrow: 1 }} />
              <Stack direction="row" spacing={1}>
                <Chip
                  label={`${filteredPois.length} POIs`}
                  sx={{ 
                    backgroundColor: 'rgba(255, 255, 255, 0.15)',
                    color: 'white',
                    border: '1px solid rgba(255, 255, 255, 0.3)',
                    fontWeight: 500,
                    '& .MuiChip-label': {
                      color: 'white',
                      fontWeight: 500
                    }
                  }}
                  size="small"
                />
                <Chip
                  label={`${regions.length} Regions`}
                  sx={{ 
                    backgroundColor: 'rgba(255, 255, 255, 0.15)',
                    color: 'white',
                    border: '1px solid rgba(255, 255, 255, 0.3)',
                    fontWeight: 500,
                    '& .MuiChip-label': {
                      color: 'white',
                      fontWeight: 500
                    }
                  }}
                  size="small"
                />
              </Stack>
            </Toolbar>
          </AppBar>
        )}

        {/* Side Panel */}
        {!screenshotMode && (
          <Drawer
            variant="permanent"
            sx={{
              width: drawerWidth,
              flexShrink: 0,
              [`& .MuiDrawer-paper`]: {
                width: drawerWidth,
                boxSizing: 'border-box',
                display: 'flex',
                flexDirection: 'column',
              },
            }}
          >
            {!screenshotMode && <Toolbar />}
            
            {/* Fixed Error Display */}
            {error && (
              <Box sx={{ p: 1, flexShrink: 0 }}>
                <Alert severity="error" sx={{ mb: 0 }} onClose={() => setError(null)}>
                  {error}
                </Alert>
              </Box>
            )}

            {/* Fixed Tabs at Top */}
            <Box sx={{ flexShrink: 0, borderBottom: '1px solid #e0e0e0', backgroundColor: '#ffffff' }}>
              <Tabs
                value={currentTabIndex}
                onChange={(_, newValue) => setCurrentTabIndex(newValue)}
                variant="fullWidth"
                sx={{ 
                  '& .MuiTab-root': {
                    minHeight: 48,
                    fontSize: '0.75rem',
                    padding: '6px 4px',
                    minWidth: 'auto',
                    flexDirection: 'column',
                    gap: 0.5
                  }
                }}
              >
                <Tab label="Controls" icon={<SettingsIcon fontSize="small" />} />
                <Tab label="POIs" icon={<LocationIcon fontSize="small" />} />
                <Tab label="Analysis" icon={<AnalyticsIcon fontSize="small" />} />
                <Tab label="Visual" icon={<Palette fontSize="small" />} />
                <Tab label="Stats" icon={<Timeline fontSize="small" />} />
              </Tabs>
            </Box>

            {/* Scrollable Tab Content */}
            <Box sx={{ overflow: 'auto', p: 1, flexGrow: 1 }}>
              {currentTabIndex === 0 && renderControlsTab()}
              {currentTabIndex === 1 && renderPOISelectionTab()}
              {currentTabIndex === 2 && renderAnalysisTab()}
              {currentTabIndex === 3 && renderVisualizationTab()}
              {currentTabIndex === 4 && renderStatsTab()}
            </Box>
          </Drawer>
        )}

        {/* Main Content */}
        <Box
          component="main"
          sx={{
            flexGrow: 1,
            bgcolor: 'background.default',
            overflow: 'hidden',
            height: '100vh',
            display: 'flex',
            flexDirection: 'column',
            marginLeft: screenshotMode ? 0 : undefined,
          }}
        >
          {!screenshotMode && <Toolbar />}
          <Box sx={{ flexGrow: 1, overflow: 'hidden' }}>
            <MapComponent
              pois={filteredPois}
              regions={regions}
              onBoundsChange={handleMapBoundsChange}
              config={config}
              visualizationOptions={visualizationOptions}
            />
          </Box>
        </Box>

        {/* Welcome Dialog */}
        <Dialog
          open={welcomeDialog}
          onClose={() => setWelcomeDialog(false)}
          maxWidth="lg"
          fullWidth
                      PaperProps={{
              sx: {
                backgroundColor: '#000000',
                border: '2px solid #000000',
                borderRadius: 2,
                minHeight: '500px',
                overflow: 'hidden',
              }
            }}
                  >
            <>
              <DialogTitle sx={{ 
                backgroundColor: '#000000', 
                color: '#ffffff',
                py: 4,
                textAlign: 'center',
                borderBottom: 'none'
              }}>
                <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
                  <img
                    src="/logo.png"
                    alt="PlaceCrafter Logo"
                    style={{
                      height: '80px',
                      width: 'auto',
                    }}
                  />
                  <Box>
                    <Typography variant="h3" component="div" sx={{ fontWeight: 700, color: '#ffffff', mb: 1 }}>
                      PlaceCrafter
                    </Typography>
                  </Box>
                </Box>
              </DialogTitle>
              
              <DialogContent sx={{ backgroundColor: '#000000', color: '#ffffff', textAlign: 'center', py: 4 }}>
                <Typography variant="body1" sx={{ color: '#cccccc', mb: 4, lineHeight: 1.8, maxWidth: '600px', mx: 'auto' }}>
                A web-based geospatial tool that identifies functional urban regions by clustering OpenStreetMap Points of Interest. It reveals how cities are actually used and experienced by people, rather than how they are administratively divided.
                </Typography>
              </DialogContent>
            </>


          
          <DialogActions sx={{ 
            p: 3, 
            backgroundColor: '#000000', 
            borderTop: 'none',
            justifyContent: 'center'
          }}>
            <Button 
              onClick={() => setWelcomeDialog(false)} 
              variant="contained"
              startIcon={<PlayArrow />}
              sx={{
                backgroundColor: '#ffffff',
                color: '#000000',
                '&:hover': {
                  backgroundColor: '#f0f0f0',
                }
              }}
            >
              Begin Research
            </Button>
          </DialogActions>
        </Dialog>
      </Box>
    </ThemeProvider>
  );
}

export default App;
