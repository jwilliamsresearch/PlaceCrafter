import axios from 'axios';
import type { POI, OverpassResponse, OverpassElement, MapBounds } from '../types';
import { getOverpassQueries, getCategoryBySubcategory } from './POICategories';

export class OverpassService {
  private readonly baseUrl = 'https://overpass-api.de/api/interpreter';
  private readonly timeout = 30000; // 30 seconds

  /**
   * Fetch POIs from the Overpass API within the given bounds
   */
  async fetchPOIs(
    bounds: MapBounds, 
    poiSubcategories: string[]
  ): Promise<POI[]> {
    const bbox: [number, number, number, number] = [bounds.south, bounds.west, bounds.north, bounds.east];
    
    const query = this.buildOverpassQuery(bbox, poiSubcategories);
    
    try {
      const response = await axios.post<OverpassResponse>(
        this.baseUrl,
        query,
        {
          headers: {
            'Content-Type': 'text/plain',
          },
          timeout: this.timeout,
        }
      );

      return this.transformToPOIs(response.data.elements);
    } catch (error) {
      if (axios.isAxiosError(error)) {
        if (error.code === 'ECONNABORTED') {
          throw new Error('Request timeout - try a smaller area or fewer POI types');
        }
        if (error.response?.status === 429) {
          throw new Error('Rate limit exceeded - please wait and try again');
        }
        if (error.response && error.response.status >= 500) {
          throw new Error('Overpass API server error - please try again later');
        }
      }
      throw new Error('Failed to fetch POI data from Overpass API');
    }
  }

  /**
   * Build Overpass QL query for fetching POIs based on subcategories
   */
  private buildOverpassQuery(
    bbox: [number, number, number, number], 
    poiSubcategories: string[]
  ): string {
    const [south, west, north, east] = bbox;
    const bboxStr = `${south},${west},${north},${east}`;
    
    // Build query parts for different POI subcategories
    const queryParts: string[] = [];
    
    poiSubcategories.forEach(subcategory => {
      const queries = getOverpassQueries(subcategory);
      queries.forEach(query => {
        queryParts.push(`node[${query}](${bboxStr});`);
      });
    });

    // If no specific subcategories, fall back to legacy types
    if (queryParts.length === 0) {
      queryParts.push(`
        node["amenity"~"^(restaurant|cafe|fast_food)$"](${bboxStr});
        node["shop"](${bboxStr});
        node["tourism"](${bboxStr});
      `);
    }

    const query = `
      [out:json][timeout:25];
      (
        ${queryParts.join('\n        ')}
      );
      out centre meta;
    `;

    return query;
  }

  /**
   * Transform Overpass elements to POI objects
   */
  private transformToPOIs(elements: OverpassElement[]): POI[] {
    const pois: POI[] = [];

    elements.forEach(element => {
      if (element.type === 'node' && element.lat && element.lon) {
        const poi = this.elementToPOI(element);
        if (poi) {
          pois.push(poi);
        }
      }
    });

    return pois;
  }

  /**
   * Convert an Overpass element to a POI
   */
  private elementToPOI(element: OverpassElement): POI | null {
    if (!element.lat || !element.lon || !element.tags) {
      return null;
    }

    const tags = element.tags;
    
    // Determine POI type and category based on tags
    const name = tags.name || tags['name:en'] || tags['alt_name'] || `POI ${element.id}`;
    const { type, category, subcategory } = this.categorizeElement(tags);

    return {
      id: `osm-${element.type}-${element.id}`,
      lat: element.lat,
      lon: element.lon,
      type,
      category,
      subcategory,
      name,
      tags,
    };
  }

  /**
   * Categorize an element based on its OSM tags using the official POI categories
   */
  private categorizeElement(tags: Record<string, string>): {
    type: string;
    category: string;
    subcategory: string;
  } {
    // Map OSM tags to subcategory names from POICategories
    const subcategoryMappings: Record<string, string> = {
      // Amenity mappings
      'amenity=restaurant': 'restaurant',
      'amenity=fast_food': 'fast_food',
      'amenity=cafe': 'cafe',
      'amenity=pub': 'pub',
      'amenity=bar': 'bar',
      'amenity=food_court': 'food_court',
      'amenity=biergarten': 'biergarten',
      'amenity=school': 'school',
      'amenity=university': 'university',
      'amenity=college': 'college',
      'amenity=kindergarten': 'kindergarten',
      'amenity=library': 'library',
      'amenity=parking': 'parking',
      'amenity=fuel': 'fuel',
      'amenity=charging_station': 'charging_station',
      'amenity=taxi': 'taxi',
      'amenity=bank': 'bank',
      'amenity=atm': 'atm',
      'amenity=hospital': 'hospital',
      'amenity=clinic': 'clinic',
      'amenity=pharmacy': 'pharmacy',
      'amenity=dentist': 'dentist',
      'amenity=veterinary': 'veterinary',
      'amenity=theatre': 'theatre',
      'amenity=cinema': 'cinema',
      'amenity=arts_centre': 'arts_centre',
      'amenity=nightclub': 'nightclub',
      'amenity=police': 'police',
      'amenity=fire_station': 'fire_station',
      'amenity=post_office': 'post_office',
      'amenity=townhall': 'townhall',
      'amenity=courthouse': 'courthouse',
      'amenity=place_of_worship': 'place_of_worship',
      'amenity=toilets': 'toilets',

      // Shop mappings
      'shop=supermarket': 'supermarket',
      'shop=convenience': 'convenience',
      'shop=bakery': 'bakery',
      'shop=butcher': 'butcher',
      'shop=greengrocer': 'greengrocer',
      'shop=alcohol': 'alcohol',
      'shop=department_store': 'department_store',
      'shop=mall': 'mall',
      'shop=general': 'general',
      'shop=clothes': 'clothes',
      'shop=shoes': 'shoes',
      'shop=jewelry': 'jewelry',
      'shop=bags': 'bags',
      'shop=beauty': 'beauty',
      'shop=hairdresser': 'hairdresser',
      'shop=optician': 'optician',
      'shop=electronics': 'electronics',
      'shop=computer': 'computer',
      'shop=mobile_phone': 'mobile_phone',
      'shop=books': 'books',
      'shop=gift': 'gift',
      'shop=florist': 'florist',
      'shop=hardware': 'hardware',

      // Tourism mappings
      'tourism=hotel': 'hotel',
      'tourism=hostel': 'hostel',
      'tourism=guest_house': 'guest_house',
      'tourism=motel': 'motel',
      'tourism=camp_site': 'camp_site',
      'tourism=attraction': 'attraction',
      'tourism=museum': 'museum',
      'tourism=gallery': 'gallery',
      'tourism=viewpoint': 'viewpoint',
      'tourism=theme_park': 'theme_park',
      'tourism=zoo': 'zoo',
      'tourism=aquarium': 'aquarium',

      // Leisure mappings
      'leisure=park': 'park',
      'leisure=garden': 'garden',
      'leisure=playground': 'playground',
      'leisure=sports_centre': 'sports_centre',
      'leisure=fitness_centre': 'fitness_centre',
      'leisure=swimming_pool': 'swimming_pool',
      'leisure=stadium': 'stadium',
      'leisure=golf_course': 'golf_course',
      'leisure=marina': 'marina',
      'leisure=beach_resort': 'beach_resort',

      // Office mappings
      'office=yes': 'office_general',
      'office=government': 'government',
      'office=lawyer': 'lawyer',
      'office=insurance': 'insurance',
      'office=estate_agent': 'estate_agent',
      'office=company': 'company',
      'office=consulting': 'consulting',

      // Healthcare mappings
      'healthcare=doctor': 'doctor',
      'healthcare=dentist': 'dentist_healthcare',
      'healthcare=physiotherapist': 'physiotherapist',
      'healthcare=psychotherapist': 'psychotherapist',
      'healthcare=alternative': 'alternative',
      'healthcare=laboratory': 'laboratory',

      // Building mappings
      'building=residential': 'residential',
      'building=commercial': 'commercial',
      'building=retail': 'retail',
      'building=industrial': 'industrial',
      'building=hotel': 'hotel_building',
      'building=hospital': 'hospital_building',
      'building=school': 'school_building',

      // Historic mappings
      'historic=monument': 'monument',
      'historic=memorial': 'memorial',
      'historic=castle': 'castle',
      'historic=ruins': 'ruins',
      'historic=archaeological_site': 'archaeological_site',
      'historic=building': 'building_historic',

      // Natural mappings
      'natural=water': 'water',
      'natural=forest': 'forest',
      'natural=wood': 'wood',
      'natural=grassland': 'grassland',
      'natural=wetland': 'wetland',
      'natural=beach': 'beach',
      'natural=peak': 'peak',
      'natural=volcano': 'volcano',

      // Other mappings...
      'highway=bus_stop': 'bus_stop',
      'highway=traffic_signals': 'traffic_signals',
      'highway=crossing': 'crossing',
      'highway=speed_camera': 'speed_camera',
      'railway=station': 'station',
      'railway=halt': 'halt',
      'railway=subway_entrance': 'subway_entrance',
      'aeroway=aerodrome': 'aerodrome',
      'aeroway=helipad': 'helipad',
      'aeroway=terminal': 'terminal',
      'waterway=river': 'river',
      'waterway=stream': 'stream',
      'waterway=canal': 'canal',
      'waterway=dock': 'dock',
      'power=plant': 'plant',
      'power=substation': 'substation',
      'power=generator': 'generator',
      'man_made=bridge': 'bridge',
      'man_made=tower': 'tower',
      'man_made=chimney': 'chimney',
      'man_made=lighthouse': 'lighthouse',
      'man_made=water_tower': 'water_tower',
    };

    // Try to find a matching subcategory
    for (const [tagPattern, subcategory] of Object.entries(subcategoryMappings)) {
      const [key, value] = tagPattern.split('=');
      if (tags[key] === value) {
        // Find the parent category for this subcategory
        const parentCategory = getCategoryBySubcategory(subcategory);
        if (parentCategory) {
          return {
            type: value,
            category: parentCategory.name,
            subcategory: subcategory
          };
        }
      }
    }

    // Fallback: try to categorize by main OSM tag
    if (tags.amenity) {
      return { type: tags.amenity, category: 'amenity', subcategory: 'unknown' };
    }
    if (tags.shop) {
      return { type: tags.shop, category: 'shop', subcategory: 'unknown' };
    }
    if (tags.tourism) {
      return { type: tags.tourism, category: 'tourism', subcategory: 'unknown' };
    }
    if (tags.leisure) {
      return { type: tags.leisure, category: 'leisure', subcategory: 'unknown' };
    }
    if (tags.office) {
      return { type: tags.office, category: 'office', subcategory: 'unknown' };
    }
    if (tags.healthcare) {
      return { type: tags.healthcare, category: 'healthcare', subcategory: 'unknown' };
    }
    if (tags.building) {
      return { type: tags.building, category: 'building', subcategory: 'unknown' };
    }
    if (tags.historic) {
      return { type: tags.historic, category: 'historic', subcategory: 'unknown' };
    }
    if (tags.natural) {
      return { type: tags.natural, category: 'natural', subcategory: 'unknown' };
    }

    // Final fallback for truly unknown POIs
    const firstTag = Object.keys(tags)[0] || 'unknown';
    return { type: firstTag, category: 'unknown', subcategory: 'unknown' };
  }

  /**
   * Get sample POIs for testing (when Overpass API is unavailable)
   */
  async getSamplePOIs(bounds: MapBounds): Promise<POI[]> {
    const centerLat = (bounds.north + bounds.south) / 2;
    const centerLon = (bounds.east + bounds.west) / 2;
    
    return [
      {
        id: 'sample-1',
        name: 'Sample Restaurant',
        lat: centerLat + 0.001,
        lon: centerLon + 0.001,
        type: 'restaurant',
        category: 'amenity',
        subcategory: 'restaurant',
        tags: { amenity: 'restaurant', cuisine: 'italian' }
      },
      {
        id: 'sample-2',
        name: 'Sample Shop',
        lat: centerLat - 0.001,
        lon: centerLon + 0.001,
        type: 'supermarket',
        category: 'shop',
        subcategory: 'supermarket',
        tags: { shop: 'supermarket' }
      },
      {
        id: 'sample-3',
        name: 'Sample Museum',
        lat: centerLat + 0.001,
        lon: centerLon - 0.001,
        type: 'museum',
        category: 'tourism',
        subcategory: 'museum',
        tags: { tourism: 'museum' }
      }
    ];
  }
} 