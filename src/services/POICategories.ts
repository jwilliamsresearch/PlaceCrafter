import * as d3 from 'd3-scale-chromatic';
import type { POICategory } from '../types';

export interface CategoryColor {
  name: string;
  hex: string;
  rgb: [number, number, number];
}

export interface ColorScheme {
  name: string;
  type: 'qualitative' | 'sequential' | 'diverging';
  colors: CategoryColor[];
  maxColors: number;
}

// Helper function to convert hex to RGB
const hexToRgb = (hex: string): [number, number, number] => {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? [
    parseInt(result[1], 16),
    parseInt(result[2], 16),
    parseInt(result[3], 16)
  ] : [0, 0, 0];
};

// Helper function to get optimal text colour for readability
export const getOptimalTextColor = (backgroundColor: string): string => {
  const [r, g, b] = hexToRgb(backgroundColor);
  // Calculate relative luminance using the formula from WCAG
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  // Return white for dark backgrounds, black for light backgrounds
  return luminance > 0.5 ? '#000000' : '#ffffff';
};

export class POICategoryManager {
  private static readonly COLORBREWER_SCHEMES: ColorScheme[] = [
    {
      name: 'Set1',
      type: 'qualitative',
      colors: d3.schemeSet1.map((color, i) => ({
        name: `Set1-${i + 1}`,
        hex: color,
        rgb: hexToRgb(color)
      })),
      maxColors: 9
    },
    {
      name: 'Set2',
      type: 'qualitative', 
      colors: d3.schemeSet2.map((color, i) => ({
        name: `Set2-${i + 1}`,
        hex: color,
        rgb: hexToRgb(color)
      })),
      maxColors: 8
    },
    {
      name: 'Set3',
      type: 'qualitative',
      colors: d3.schemeSet3.map((color, i) => ({
        name: `Set3-${i + 1}`,
        hex: color,
        rgb: hexToRgb(color)
      })),
      maxColors: 12
    },
    {
      name: 'Paired',
      type: 'qualitative',
      colors: d3.schemePaired.map((color, i) => ({
        name: `Paired-${i + 1}`,
        hex: color,
        rgb: hexToRgb(color)
      })),
      maxColors: 12
    },
    {
      name: 'Dark2',
      type: 'qualitative',
      colors: d3.schemeDark2.map((color, i) => ({
        name: `Dark2-${i + 1}`,
        hex: color,
        rgb: hexToRgb(color)
      })),
      maxColors: 8
    },
    {
      name: 'Accent',
      type: 'qualitative',
      colors: d3.schemeAccent.map((color, i) => ({
        name: `Accent-${i + 1}`,
        hex: color,
        rgb: hexToRgb(color)
      })),
      maxColors: 8
    },
    {
      name: 'Pastel1',
      type: 'qualitative',
      colors: d3.schemePastel1.map((color, i) => ({
        name: `Pastel1-${i + 1}`,
        hex: color,
        rgb: hexToRgb(color)
      })),
      maxColors: 9
    },
    {
      name: 'Pastel2',
      type: 'qualitative',
      colors: d3.schemePastel2.map((color, i) => ({
        name: `Pastel2-${i + 1}`,
        hex: color,
        rgb: hexToRgb(color)
      })),
      maxColors: 8
    },
    {
      name: 'Category10',
      type: 'qualitative',
      colors: d3.schemeCategory10.map((color, i) => ({
        name: `Category10-${i + 1}`,
        hex: color,
        rgb: hexToRgb(color)
      })),
      maxColors: 10
    }
  ];

  /**
   * Get available color schemes
   */
  static getColorSchemes(): ColorScheme[] {
    return this.COLORBREWER_SCHEMES;
  }

  /**
   * Get colors from a specific scheme
   */
  static getSchemeColors(schemeName: string, count: number = 8): string[] {
    const scheme = this.COLORBREWER_SCHEMES.find(s => s.name === schemeName);
    if (!scheme) return this.getSchemeColors('Set1', count);
    
    const maxCount = Math.min(count, scheme.maxColors);
    return scheme.colors.slice(0, maxCount).map(c => c.hex);
  }

  /**
   * Generate optimal color scheme for categories
   */
  static generateOptimalColors(categoryCount: number, schemeName: string = 'Set1'): string[] {
    if (categoryCount <= 12) {
      return this.getSchemeColors(schemeName, categoryCount);
    }
    
    // For more categories, strategically combine multiple high-contrast schemes
    const highContrastSchemes = [
      'Set1',      // 9 colors - high contrast primary
      'Dark2',     // 8 colors - dark, high contrast  
      'Set2',      // 8 colors - medium contrast
      'Paired',    // 12 colors - paired high contrast
      'Set3',      // 12 colors - light but distinct
      'Accent',    // 8 colors - accent colors
      'Category10' // 10 colors - D3 standard
    ];
    
    const colors: string[] = [];
    
    // First, get the best colors from each scheme
    highContrastSchemes.forEach(scheme => {
      const schemeColors = this.getSchemeColors(scheme, Math.min(12, this.COLORBREWER_SCHEMES.find(s => s.name === scheme)?.maxColors || 8));
      colors.push(...schemeColors);
      if (colors.length >= categoryCount) return;
    });
    
    // If we still need more colors, generate additional ones
    if (colors.length < categoryCount) {
      const additionalColors = [
        '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FECA57', '#FF9FF3', '#54A0FF', '#5F27CD',
        '#00D2D3', '#FF9F43', '#EE5A24', '#009432', '#0652DD', '#9C88FF', '#FFC312', '#C4E538',
        '#12CBC4', '#FDA7DF', '#ED4C67', '#F79F1F', '#A3CB38', '#1289A7', '#D980FA', '#B33771',
        '#3742FA', '#2F3542', '#FF5722', '#795548', '#607D8B', '#E91E63'
      ];
      colors.push(...additionalColors.slice(0, categoryCount - colors.length));
    }
    
    return colors.slice(0, categoryCount);
  }

  /**
   * Apply color scheme to categories
   */
  static applyColorScheme(categories: POICategory[], schemeName: string): POICategory[] {
    const colors = this.generateOptimalColors(categories.length, schemeName);
    
    return categories.map((category, index) => ({
      ...category,
      color: colors[index % colors.length]
    }));
  }
}

// Define fallback colors for all 29 categories to ensure proper color coverage
const fallbackColors = [
  '#e41a1c', '#377eb8', '#4daf4a', '#984ea3', '#ff7f00', '#ffff33', '#a65628', '#f781bf',
  '#999999', '#1f77b4', '#ff7f0e', '#2ca02c', '#d62728', '#9467bd', '#8c564b', '#e377c2',
  '#7f7f7f', '#bcbd22', '#17becf', '#aec7e8', '#ffbb78', '#98df8a', '#ff9896', '#c5b0d5',
  '#c49c94', '#f7b6d3', '#c7c7c7', '#dbdb8d', '#757575'
];

// Comprehensive OSM Categories based on official OpenStreetMap Map Features
// Reference: https://wiki.openstreetmap.org/wiki/Map_features
const defaultColors = POICategoryManager.generateOptimalColors(29, 'Set1');

// Verify we have 29 distinct colors
console.log(`Generated ${defaultColors.length} colors for ${29} categories:`, defaultColors);

// Test: Log first few colors explicitly
console.log('First 10 generated colors:');
for (let i = 0; i < Math.min(10, defaultColors.length); i++) {
  console.log(`  ${i}: ${defaultColors[i]}`);
}

console.log('First 10 fallback colors:');
for (let i = 0; i < Math.min(10, fallbackColors.length); i++) {
  console.log(`  ${i}: ${fallbackColors[i]}`);
}

export const COMPREHENSIVE_OSM_CATEGORIES: POICategory[] = [
  {
    name: 'amenity',
    label: 'Amenity',
    color: defaultColors[0] || fallbackColors[0],
    subcategories: [
      // Sustenance
      {
        name: 'restaurant',
        label: 'Restaurant',
        overpassQueries: ['amenity=restaurant'],
        examples: ['Restaurant', 'Fine dining', 'Family restaurant', 'Ethnic cuisine']
      },
      {
        name: 'fast_food',
        label: 'Fast Food',
        overpassQueries: ['amenity=fast_food'],
        examples: ['Fast food chain', 'Quick service restaurant', 'Drive-through']
      },
      {
        name: 'cafe',
        label: 'Cafe',
        overpassQueries: ['amenity=cafe'],
        examples: ['Coffee shop', 'Cafe', 'Tea house', 'Internet cafe']
      },
      {
        name: 'pub',
        label: 'Pub',
        overpassQueries: ['amenity=pub'],
        examples: ['Public house', 'Tavern', 'Gastropub']
      },
      {
        name: 'bar',
        label: 'Bar',
        overpassQueries: ['amenity=bar'],
        examples: ['Bar', 'Cocktail lounge', 'Wine bar', 'Sports bar']
      },
      {
        name: 'food_court',
        label: 'Food Court',
        overpassQueries: ['amenity=food_court'],
        examples: ['Food court', 'Food hall', 'Market food area']
      },
      {
        name: 'biergarten',
        label: 'Beer Garden',
        overpassQueries: ['amenity=biergarten'],
        examples: ['Beer garden', 'Outdoor drinking area']
      },
      // Education
      {
        name: 'school',
        label: 'School',
        overpassQueries: ['amenity=school'],
        examples: ['Primary school', 'Secondary school', 'High school']
      },
      {
        name: 'university',
        label: 'University',
        overpassQueries: ['amenity=university'],
        examples: ['University', 'Higher education institution']
      },
      {
        name: 'college',
        label: 'College',
        overpassQueries: ['amenity=college'],
        examples: ['College', 'Community college', 'Technical college']
      },
      {
        name: 'kindergarten',
        label: 'Kindergarten',
        overpassQueries: ['amenity=kindergarten'],
        examples: ['Kindergarten', 'Pre-school', 'Nursery']
      },
      {
        name: 'library',
        label: 'Library',
        overpassQueries: ['amenity=library'],
        examples: ['Public library', 'University library', 'Research library']
      },
      // Transportation
      {
        name: 'parking',
        label: 'Parking',
        overpassQueries: ['amenity=parking'],
        examples: ['Parking lot', 'Car park', 'Parking facility']
      },
      {
        name: 'fuel',
        label: 'Fuel Station',
        overpassQueries: ['amenity=fuel'],
        examples: ['Gas station', 'Petrol station', 'Fuel stop']
      },
      {
        name: 'charging_station',
        label: 'Charging Station',
        overpassQueries: ['amenity=charging_station'],
        examples: ['Electric vehicle charging', 'EV charging point']
      },
      {
        name: 'taxi',
        label: 'Taxi',
        overpassQueries: ['amenity=taxi'],
        examples: ['Taxi stand', 'Taxi rank', 'Cab station']
      },
      // Financial
      {
        name: 'bank',
        label: 'Bank',
        overpassQueries: ['amenity=bank'],
        examples: ['Bank branch', 'Commercial bank', 'Credit union']
      },
      {
        name: 'atm',
        label: 'ATM',
        overpassQueries: ['amenity=atm'],
        examples: ['ATM', 'Cash machine', 'Automated teller']
      },
      // Healthcare
      {
        name: 'hospital',
        label: 'Hospital',
        overpassQueries: ['amenity=hospital'],
        examples: ['Hospital', 'Medical centre', 'Emergency hospital']
      },
      {
        name: 'clinic',
        label: 'Clinic',
        overpassQueries: ['amenity=clinic'],
        examples: ['Medical clinic', 'Health centre', 'Walk-in clinic']
      },
      {
        name: 'pharmacy',
        label: 'Pharmacy',
        overpassQueries: ['amenity=pharmacy'],
        examples: ['Pharmacy', 'Drugstore', 'Chemist']
      },
      {
        name: 'dentist',
        label: 'Dentist',
        overpassQueries: ['amenity=dentist'],
        examples: ['Dental clinic', 'Dentist office', 'Orthodontist']
      },
      {
        name: 'veterinary',
        label: 'Veterinary',
        overpassQueries: ['amenity=veterinary'],
        examples: ['Veterinary clinic', 'Animal hospital', 'Pet clinic']
      },
      // Entertainment, Arts & Culture
      {
        name: 'theatre',
        label: 'Theatre',
        overpassQueries: ['amenity=theatre'],
        examples: ['Theatre', 'Theater', 'Playhouse', 'Drama theater']
      },
      {
        name: 'cinema',
        label: 'Cinema',
        overpassQueries: ['amenity=cinema'],
        examples: ['Movie theater', 'Cinema', 'Film theater']
      },
      {
        name: 'arts_centre',
        label: 'Arts Centre',
        overpassQueries: ['amenity=arts_centre'],
        examples: ['Arts centre', 'Cultural centre', 'Community arts']
      },
      {
        name: 'nightclub',
        label: 'Nightclub',
        overpassQueries: ['amenity=nightclub'],
        examples: ['Nightclub', 'Dance club', 'Disco']
      },
      // Public Service
      {
        name: 'police',
        label: 'Police',
        overpassQueries: ['amenity=police'],
        examples: ['Police station', 'Police post', 'Law enforcement']
      },
      {
        name: 'fire_station',
        label: 'Fire Station',
        overpassQueries: ['amenity=fire_station'],
        examples: ['Fire station', 'Fire department', 'Fire brigade']
      },
      {
        name: 'post_office',
        label: 'Post Office',
        overpassQueries: ['amenity=post_office'],
        examples: ['Post office', 'Mail centre', 'Postal service']
      },
      {
        name: 'townhall',
        label: 'Town Hall',
        overpassQueries: ['amenity=townhall'],
        examples: ['Town hall', 'City hall', 'Municipal building']
      },
      {
        name: 'courthouse',
        label: 'Courthouse',
        overpassQueries: ['amenity=courthouse'],
        examples: ['Courthouse', 'Court building', 'Judicial building']
      },
      // Others
      {
        name: 'place_of_worship',
        label: 'Place of Worship',
        overpassQueries: ['amenity=place_of_worship'],
        examples: ['Church', 'Mosque', 'Temple', 'Synagogue', 'Religious building']
      },
      {
        name: 'toilets',
        label: 'Toilets',
        overpassQueries: ['amenity=toilets'],
        examples: ['Public toilets', 'Restroom', 'WC']
      }
    ]
  },
  {
    name: 'shop',
    label: 'Shop',
    color: defaultColors[1] || fallbackColors[1],
    subcategories: [
      // Food, beverages
      {
        name: 'supermarket',
        label: 'Supermarket',
        overpassQueries: ['shop=supermarket'],
        examples: ['Supermarket', 'Grocery store', 'Hypermarket']
      },
      {
        name: 'convenience',
        label: 'Convenience Store',
        overpassQueries: ['shop=convenience'],
        examples: ['Convenience store', 'Corner shop', '24/7 store']
      },
      {
        name: 'bakery',
        label: 'Bakery',
        overpassQueries: ['shop=bakery'],
        examples: ['Bakery', 'Bread shop', 'Pastry shop']
      },
      {
        name: 'butcher',
        label: 'Butcher',
        overpassQueries: ['shop=butcher'],
        examples: ['Butcher shop', 'Meat market', 'Delicatessen']
      },
      {
        name: 'greengrocer',
        label: 'Greengrocer',
        overpassQueries: ['shop=greengrocer'],
        examples: ['Fruit and vegetable shop', 'Produce store']
      },
      {
        name: 'alcohol',
        label: 'Alcohol Shop',
        overpassQueries: ['shop=alcohol'],
        examples: ['Liquor store', 'Wine shop', 'Beer store']
      },
      // General store, department store, mall
      {
        name: 'department_store',
        label: 'Department Store',
        overpassQueries: ['shop=department_store'],
        examples: ['Department store', 'Multi-level retail']
      },
      {
        name: 'mall',
        label: 'Shopping Mall',
        overpassQueries: ['shop=mall'],
        examples: ['Shopping mall', 'Shopping centre', 'Retail complex']
      },
      {
        name: 'general',
        label: 'General Store',
        overpassQueries: ['shop=general'],
        examples: ['General store', 'Variety store', 'General merchandise']
      },
      // Clothing, shoes, accessories
      {
        name: 'clothes',
        label: 'Clothing Store',
        overpassQueries: ['shop=clothes'],
        examples: ['Clothing store', 'Fashion store', 'Apparel shop']
      },
      {
        name: 'shoes',
        label: 'Shoe Store',
        overpassQueries: ['shop=shoes'],
        examples: ['Shoe store', 'Footwear shop', 'Boot store']
      },
      {
        name: 'jewelry',
        label: 'Jewelry Store',
        overpassQueries: ['shop=jewelry'],
        examples: ['Jewelry store', 'Jeweler', 'Watch shop']
      },
      {
        name: 'bags',
        label: 'Bags & Luggage',
        overpassQueries: ['shop=bags'],
        examples: ['Bag shop', 'Luggage store', 'Handbag shop']
      },
      // Health and beauty
      {
        name: 'beauty',
        label: 'Beauty Shop',
        overpassQueries: ['shop=beauty'],
        examples: ['Beauty salon', 'Cosmetics shop', 'Beauty supply']
      },
      {
        name: 'hairdresser',
        label: 'Hairdresser',
        overpassQueries: ['shop=hairdresser'],
        examples: ['Hair salon', 'Barber shop', 'Hair stylist']
      },
      {
        name: 'optician',
        label: 'Optician',
        overpassQueries: ['shop=optician'],
        examples: ['Optician', 'Eye care centre', 'Glasses shop']
      },
      // Electronics
      {
        name: 'electronics',
        label: 'Electronics Store',
        overpassQueries: ['shop=electronics'],
        examples: ['Electronics store', 'Consumer electronics']
      },
      {
        name: 'computer',
        label: 'Computer Store',
        overpassQueries: ['shop=computer'],
        examples: ['Computer shop', 'IT equipment', 'Tech store']
      },
      {
        name: 'mobile_phone',
        label: 'Mobile Phone Store',
        overpassQueries: ['shop=mobile_phone'],
        examples: ['Mobile phone store', 'Cell phone shop', 'Smartphone store']
      },
      // Others
      {
        name: 'books',
        label: 'Bookstore',
        overpassQueries: ['shop=books'],
        examples: ['Bookstore', 'Book shop', 'Literary store']
      },
      {
        name: 'gift',
        label: 'Gift Shop',
        overpassQueries: ['shop=gift'],
        examples: ['Gift shop', 'Souvenir shop', 'Novelty store']
      },
      {
        name: 'florist',
        label: 'Florist',
        overpassQueries: ['shop=florist'],
        examples: ['Flower shop', 'Florist', 'Plant store']
      },
      {
        name: 'hardware',
        label: 'Hardware Store',
        overpassQueries: ['shop=hardware'],
        examples: ['Hardware store', 'Tool shop', 'Building supplies']
      }
    ]
  },
  {
    name: 'tourism',
    label: 'Tourism',
    color: defaultColors[2] || fallbackColors[2],
    subcategories: [
      {
        name: 'hotel',
        label: 'Hotel',
        overpassQueries: ['tourism=hotel'],
        examples: ['Hotel', 'Business hotel', 'Luxury hotel']
      },
      {
        name: 'hostel',
        label: 'Hostel',
        overpassQueries: ['tourism=hostel'],
        examples: ['Youth hostel', 'Backpacker hostel', 'Budget accommodation']
      },
      {
        name: 'guest_house',
        label: 'Guest House',
        overpassQueries: ['tourism=guest_house'],
        examples: ['Guest house', 'Bed and breakfast', 'Guesthouse']
      },
      {
        name: 'motel',
        label: 'Motel',
        overpassQueries: ['tourism=motel'],
        examples: ['Motel', 'Motor lodge', 'Roadside inn']
      },
      {
        name: 'camp_site',
        label: 'Camp Site',
        overpassQueries: ['tourism=camp_site'],
        examples: ['Campsite', 'Camping ground', 'RV park']
      },
      {
        name: 'attraction',
        label: 'Tourist Attraction',
        overpassQueries: ['tourism=attraction'],
        examples: ['Tourist attraction', 'Landmark', 'Point of interest']
      },
      {
        name: 'museum',
        label: 'Museum',
        overpassQueries: ['tourism=museum'],
        examples: ['Museum', 'History museum', 'Art museum']
      },
      {
        name: 'gallery',
        label: 'Gallery',
        overpassQueries: ['tourism=gallery'],
        examples: ['Art gallery', 'Exhibition space', 'Contemporary art']
      },
      {
        name: 'viewpoint',
        label: 'Viewpoint',
        overpassQueries: ['tourism=viewpoint'],
        examples: ['Scenic viewpoint', 'Lookout', 'Observation point']
      },
      {
        name: 'theme_park',
        label: 'Theme Park',
        overpassQueries: ['tourism=theme_park'],
        examples: ['Amusement park', 'Theme park', 'Family entertainment']
      },
      {
        name: 'zoo',
        label: 'Zoo',
        overpassQueries: ['tourism=zoo'],
        examples: ['Zoo', 'Wildlife park', 'Safari park']
      },
      {
        name: 'aquarium',
        label: 'Aquarium',
        overpassQueries: ['tourism=aquarium'],
        examples: ['Aquarium', 'Marine life centre', 'Sea life centre']
      }
    ]
  },
  {
    name: 'leisure',
    label: 'Leisure',
    color: defaultColors[3] || fallbackColors[3],
    subcategories: [
      {
        name: 'park',
        label: 'Park',
        overpassQueries: ['leisure=park'],
        examples: ['City park', 'Public park', 'Urban park']
      },
      {
        name: 'garden',
        label: 'Garden',
        overpassQueries: ['leisure=garden'],
        examples: ['Botanical garden', 'Public garden', 'Community garden']
      },
      {
        name: 'playground',
        label: 'Playground',
        overpassQueries: ['leisure=playground'],
        examples: ['Children playground', 'Play area', 'Kids zone']
      },
      {
        name: 'sports_centre',
        label: 'Sports Centre',
        overpassQueries: ['leisure=sports_centre'],
        examples: ['Sports centre', 'Athletic facility', 'Recreation centre']
      },
      {
        name: 'fitness_centre',
        label: 'Fitness Centre',
        overpassQueries: ['leisure=fitness_centre'],
        examples: ['Gym', 'Fitness centre', 'Health club']
      },
      {
        name: 'swimming_pool',
        label: 'Swimming Pool',
        overpassQueries: ['leisure=swimming_pool'],
        examples: ['Public pool', 'Swimming facility', 'Aquatic centre']
      },
      {
        name: 'stadium',
        label: 'Stadium',
        overpassQueries: ['leisure=stadium'],
        examples: ['Stadium', 'Sports arena', 'Athletic stadium']
      },
      {
        name: 'golf_course',
        label: 'Golf Course',
        overpassQueries: ['leisure=golf_course'],
        examples: ['Golf course', 'Golf club', 'Golf resort']
      },
      {
        name: 'marina',
        label: 'Marina',
        overpassQueries: ['leisure=marina'],
        examples: ['Marina', 'Boat harbor', 'Yacht club']
      },
      {
        name: 'beach_resort',
        label: 'Beach Resort',
        overpassQueries: ['leisure=beach_resort'],
        examples: ['Beach resort', 'Seaside resort', 'Coastal resort']
      }
    ]
  },
  {
    name: 'office',
    label: 'Office',
    color: defaultColors[4] || fallbackColors[4],
    subcategories: [
      {
        name: 'office_general',
        label: 'General Office',
        overpassQueries: ['office=yes'],
        examples: ['Business office', 'Corporate office', 'Professional office']
      },
      {
        name: 'government',
        label: 'Government Office',
        overpassQueries: ['office=government'],
        examples: ['Government office', 'Public administration', 'Civil service']
      },
      {
        name: 'lawyer',
        label: 'Law Office',
        overpassQueries: ['office=lawyer'],
        examples: ['Law firm', 'Legal office', 'Attorney office']
      },
      {
        name: 'insurance',
        label: 'Insurance Office',
        overpassQueries: ['office=insurance'],
        examples: ['Insurance office', 'Insurance broker', 'Insurance agency']
      },
      {
        name: 'estate_agent',
        label: 'Real Estate Office',
        overpassQueries: ['office=estate_agent'],
        examples: ['Real estate office', 'Property agency', 'Realtor']
      },
      {
        name: 'company',
        label: 'Company Office',
        overpassQueries: ['office=company'],
        examples: ['Company headquarters', 'Business office', 'Corporate office']
      },
      {
        name: 'consulting',
        label: 'Consulting Office',
        overpassQueries: ['office=consulting'],
        examples: ['Consulting firm', 'Advisory service', 'Professional consulting']
      }
    ]
  },
  {
    name: 'healthcare',
    label: 'Healthcare',
    color: defaultColors[5] || fallbackColors[5],
    subcategories: [
      {
        name: 'doctor',
        label: 'Doctor',
        overpassQueries: ['healthcare=doctor'],
        examples: ['Medical practice', 'General practitioner', 'Specialist doctor']
      },
      {
        name: 'dentist_healthcare',
        label: 'Dentist (Healthcare)',
        overpassQueries: ['healthcare=dentist'],
        examples: ['Dental practice', 'Orthodontist', 'Oral surgeon']
      },
      {
        name: 'physiotherapist',
        label: 'Physiotherapist',
        overpassQueries: ['healthcare=physiotherapist'],
        examples: ['Physical therapy', 'Physiotherapy clinic', 'Rehabilitation centre']
      },
      {
        name: 'psychotherapist',
        label: 'Psychotherapist',
        overpassQueries: ['healthcare=psychotherapist'],
        examples: ['Mental health clinic', 'Therapy centre', 'Counseling service']
      },
      {
        name: 'alternative',
        label: 'Alternative Medicine',
        overpassQueries: ['healthcare=alternative'],
        examples: ['Acupuncture', 'Homeopathy', 'Natural medicine']
      },
      {
        name: 'laboratory',
        label: 'Medical Laboratory',
        overpassQueries: ['healthcare=laboratory'],
        examples: ['Medical lab', 'Diagnostic centre', 'Testing facility']
      }
    ]
  },
  {
    name: 'building',
    label: 'Building',
    color: defaultColors[6] || fallbackColors[6],
    subcategories: [
      {
        name: 'residential',
        label: 'Residential Building',
        overpassQueries: ['building=residential'],
        examples: ['Apartment building', 'Residential complex', 'Housing']
      },
      {
        name: 'commercial',
        label: 'Commercial Building',
        overpassQueries: ['building=commercial'],
        examples: ['Office building', 'Business centre', 'Commercial complex']
      },
      {
        name: 'retail',
        label: 'Retail Building',
        overpassQueries: ['building=retail'],
        examples: ['Shopping centre', 'Retail building', 'Store building']
      },
      {
        name: 'industrial',
        label: 'Industrial Building',
        overpassQueries: ['building=industrial'],
        examples: ['Factory', 'Warehouse', 'Manufacturing facility']
      },
      {
        name: 'hotel_building',
        label: 'Hotel Building',
        overpassQueries: ['building=hotel'],
        examples: ['Hotel building', 'Resort building', 'Accommodation facility']
      },
      {
        name: 'hospital_building',
        label: 'Hospital Building',
        overpassQueries: ['building=hospital'],
        examples: ['Hospital building', 'Medical facility', 'Healthcare building']
      },
      {
        name: 'school_building',
        label: 'School Building',
        overpassQueries: ['building=school'],
        examples: ['School building', 'Educational facility', 'Academic building']
      }
    ]
  },
  {
    name: 'historic',
    label: 'Historic',
    color: defaultColors[7] || fallbackColors[7],
    subcategories: [
      {
        name: 'monument',
        label: 'Monument',
        overpassQueries: ['historic=monument'],
        examples: ['Monument', 'Memorial', 'Commemorative structure']
      },
      {
        name: 'memorial',
        label: 'Memorial',
        overpassQueries: ['historic=memorial'],
        examples: ['War memorial', 'Commemorative plaque', 'Memorial site']
      },
      {
        name: 'castle',
        label: 'Castle',
        overpassQueries: ['historic=castle'],
        examples: ['Castle', 'Fortress', 'Historic fortification']
      },
      {
        name: 'ruins',
        label: 'Ruins',
        overpassQueries: ['historic=ruins'],
        examples: ['Ancient ruins', 'Archaeological site', 'Historic remains']
      },
      {
        name: 'archaeological_site',
        label: 'Archaeological Site',
        overpassQueries: ['historic=archaeological_site'],
        examples: ['Archaeological excavation', 'Ancient settlement', 'Historic dig site']
      },
      {
        name: 'building_historic',
        label: 'Historic Building',
        overpassQueries: ['historic=building'],
        examples: ['Historic building', 'Heritage building', 'Listed building']
      }
    ]
  },
  {
    name: 'natural',
    label: 'Natural',
    color: defaultColors[8] || fallbackColors[8],
    subcategories: [
      {
        name: 'water',
        label: 'Water',
        overpassQueries: ['natural=water'],
        examples: ['Lake', 'Pond', 'Natural water body']
      },
      {
        name: 'forest',
        label: 'Forest',
        overpassQueries: ['natural=forest'],
        examples: ['Forest', 'Woodland', 'Natural forest area']
      },
      {
        name: 'wood',
        label: 'Wood',
        overpassQueries: ['natural=wood'],
        examples: ['Woods', 'Small forest', 'Tree area']
      },
      {
        name: 'grassland',
        label: 'Grassland',
        overpassQueries: ['natural=grassland'],
        examples: ['Natural grassland', 'Prairie', 'Meadow']
      },
      {
        name: 'wetland',
        label: 'Wetland',
        overpassQueries: ['natural=wetland'],
        examples: ['Wetland', 'Marsh', 'Swamp']
      },
      {
        name: 'beach',
        label: 'Beach',
        overpassQueries: ['natural=beach'],
        examples: ['Beach', 'Sandy shore', 'Coastline']
      },
      {
        name: 'peak',
        label: 'Peak',
        overpassQueries: ['natural=peak'],
        examples: ['Mountain peak', 'Summit', 'Hill top']
      },
      {
        name: 'volcano',
        label: 'Volcano',
        overpassQueries: ['natural=volcano'],
        examples: ['Volcano', 'Volcanic peak', 'Crater']
      }
    ]
  },
  {
    name: 'landuse',
    label: 'Land Use',
    color: defaultColors[9] || fallbackColors[9],
    subcategories: [
      {
        name: 'residential_landuse',
        label: 'Residential Area',
        overpassQueries: ['landuse=residential'],
        examples: ['Residential neighborhood', 'Housing area', 'Suburban area']
      },
      {
        name: 'commercial_landuse',
        label: 'Commercial Area',
        overpassQueries: ['landuse=commercial'],
        examples: ['Business district', 'Commercial zone', 'Shopping area']
      },
      {
        name: 'industrial_landuse',
        label: 'Industrial Area',
        overpassQueries: ['landuse=industrial'],
        examples: ['Industrial zone', 'Manufacturing area', 'Factory district']
      },
      {
        name: 'retail_landuse',
        label: 'Retail Area',
        overpassQueries: ['landuse=retail'],
        examples: ['Retail district', 'Shopping zone', 'Commercial retail']
      },
      {
        name: 'farmland',
        label: 'Farmland',
        overpassQueries: ['landuse=farmland'],
        examples: ['Agricultural land', 'Crop fields', 'Farming area']
      },
      {
        name: 'forest_landuse',
        label: 'Forest Area',
        overpassQueries: ['landuse=forest'],
        examples: ['Managed forest', 'Forestry area', 'Tree plantation']
      },
      {
        name: 'recreation_ground',
        label: 'Recreation Ground',
        overpassQueries: ['landuse=recreation_ground'],
        examples: ['Recreation area', 'Sports ground', 'Community recreation']
      }
    ]
  },
  {
    name: 'highway',
    label: 'Highway & Transportation',
    color: defaultColors[10] || fallbackColors[10],
    subcategories: [
      {
        name: 'bus_stop',
        label: 'Bus Stop',
        overpassQueries: ['highway=bus_stop'],
        examples: ['Bus stop', 'Public transport stop', 'Transit stop']
      },
      {
        name: 'traffic_signals',
        label: 'Traffic Signals',
        overpassQueries: ['highway=traffic_signals'],
        examples: ['Traffic lights', 'Signal intersection', 'Traffic control']
      },
      {
        name: 'crossing',
        label: 'Crossing',
        overpassQueries: ['highway=crossing'],
        examples: ['Pedestrian crossing', 'Crosswalk', 'Road crossing']
      },
      {
        name: 'speed_camera',
        label: 'Speed Camera',
        overpassQueries: ['highway=speed_camera'],
        examples: ['Speed camera', 'Traffic enforcement', 'Speed monitoring']
      }
    ]
  },
  {
    name: 'railway',
    label: 'Railway',
    color: defaultColors[11] || fallbackColors[11],
    subcategories: [
      {
        name: 'station',
        label: 'Railway Station',
        overpassQueries: ['railway=station'],
        examples: ['Train station', 'Railway station', 'Metro station']
      },
      {
        name: 'halt',
        label: 'Railway Halt',
        overpassQueries: ['railway=halt'],
        examples: ['Railway halt', 'Train stop', 'Minor station']
      },
      {
        name: 'subway_entrance',
        label: 'Subway Entrance',
        overpassQueries: ['railway=subway_entrance'],
        examples: ['Metro entrance', 'Underground entrance', 'Subway access']
      }
    ]
  },
  {
    name: 'aeroway',
    label: 'Aeroway',
    color: defaultColors[12] || fallbackColors[12],
    subcategories: [
      {
        name: 'aerodrome',
        label: 'Aerodrome',
        overpassQueries: ['aeroway=aerodrome'],
        examples: ['Airport', 'Airfield', 'Aviation facility']
      },
      {
        name: 'helipad',
        label: 'Helipad',
        overpassQueries: ['aeroway=helipad'],
        examples: ['Helicopter landing', 'Heliport', 'Helicopter pad']
      },
      {
        name: 'terminal',
        label: 'Airport Terminal',
        overpassQueries: ['aeroway=terminal'],
        examples: ['Airport terminal', 'Passenger terminal', 'Aviation terminal']
      }
    ]
  },
  {
    name: 'waterway',
    label: 'Waterway',
    color: defaultColors[13] || fallbackColors[13],
    subcategories: [
      {
        name: 'river',
        label: 'River',
        overpassQueries: ['waterway=river'],
        examples: ['River', 'Major waterway', 'Flowing water']
      },
      {
        name: 'stream',
        label: 'Stream',
        overpassQueries: ['waterway=stream'],
        examples: ['Stream', 'Creek', 'Small waterway']
      },
      {
        name: 'canal',
        label: 'Canal',
        overpassQueries: ['waterway=canal'],
        examples: ['Canal', 'Artificial waterway', 'Navigation channel']
      },
      {
        name: 'dock',
        label: 'Dock',
        overpassQueries: ['waterway=dock'],
        examples: ['Dock', 'Harbor', 'Port facility']
      }
    ]
  },
  {
    name: 'power',
    label: 'Power & Utilities',
    color: defaultColors[14] || fallbackColors[14],
    subcategories: [
      {
        name: 'plant',
        label: 'Power Plant',
        overpassQueries: ['power=plant'],
        examples: ['Power plant', 'Electricity generation', 'Energy facility']
      },
      {
        name: 'substation',
        label: 'Electrical Substation',
        overpassQueries: ['power=substation'],
        examples: ['Electrical substation', 'Power substation', 'Electricity distribution']
      },
      {
        name: 'generator',
        label: 'Generator',
        overpassQueries: ['power=generator'],
        examples: ['Power generator', 'Electricity generator', 'Energy source']
      }
    ]
  },
  {
    name: 'man_made',
    label: 'Man Made',
    color: defaultColors[15] || fallbackColors[15],
    subcategories: [
      {
        name: 'bridge',
        label: 'Bridge',
        overpassQueries: ['man_made=bridge'],
        examples: ['Bridge', 'Overpass', 'River crossing']
      },
      {
        name: 'tower',
        label: 'Tower',
        overpassQueries: ['man_made=tower'],
        examples: ['Tower', 'Observation tower', 'Communication tower']
      },
      {
        name: 'chimney',
        label: 'Chimney',
        overpassQueries: ['man_made=chimney'],
        examples: ['Industrial chimney', 'Smokestack', 'Factory chimney']
      },
      {
        name: 'lighthouse',
        label: 'Lighthouse',
        overpassQueries: ['man_made=lighthouse'],
        examples: ['Lighthouse', 'Navigation beacon', 'Coastal beacon']
      },
      {
        name: 'water_tower',
        label: 'Water Tower',
        overpassQueries: ['man_made=water_tower'],
        examples: ['Water tower', 'Water storage', 'Municipal water']
      }
    ]
  },
  {
    name: 'military',
    label: 'Military',
    color: defaultColors[16] || fallbackColors[16],
    subcategories: [
      {
        name: 'airfield',
        label: 'Military Airfield',
        overpassQueries: ['military=airfield'],
        examples: ['Military airbase', 'Air force base', 'Military aviation']
      },
      {
        name: 'barracks',
        label: 'Military Barracks',
        overpassQueries: ['military=barracks'],
        examples: ['Military barracks', 'Army base', 'Military housing']
      },
      {
        name: 'bunker',
        label: 'Military Bunker',
        overpassQueries: ['military=bunker'],
        examples: ['Military bunker', 'Defense structure', 'Fortification']
      }
    ]
  },
  {
    name: 'emergency',
    label: 'Emergency',
    color: defaultColors[17] || fallbackColors[17],
    subcategories: [
      {
        name: 'ambulance_station',
        label: 'Ambulance Station',
        overpassQueries: ['emergency=ambulance_station'],
        examples: ['Ambulance station', 'Emergency medical services', 'EMS station']
      },
      {
        name: 'fire_hydrant',
        label: 'Fire Hydrant',
        overpassQueries: ['emergency=fire_hydrant'],
        examples: ['Fire hydrant', 'Emergency water supply', 'Fire fighting']
      },
      {
        name: 'phone',
        label: 'Emergency Phone',
        overpassQueries: ['emergency=phone'],
        examples: ['Emergency phone', 'Emergency call box', 'SOS phone']
      },
      {
        name: 'assembly_point',
        label: 'Assembly Point',
        overpassQueries: ['emergency=assembly_point'],
        examples: ['Emergency assembly point', 'Evacuation point', 'Safety meeting point']
      }
    ]
  },
  {
    name: 'craft',
    label: 'Craft & Manufacturing',
    color: defaultColors[18] || fallbackColors[18],
    subcategories: [
      {
        name: 'brewery',
        label: 'Brewery',
        overpassQueries: ['craft=brewery'],
        examples: ['Brewery', 'Beer production', 'Craft brewery']
      },
      {
        name: 'winery',
        label: 'Winery',
        overpassQueries: ['craft=winery'],
        examples: ['Winery', 'Wine production', 'Vineyard facility']
      },
      {
        name: 'carpenter',
        label: 'Carpenter',
        overpassQueries: ['craft=carpenter'],
        examples: ['Carpentry workshop', 'Woodworking', 'Custom furniture']
      },
      {
        name: 'electrician',
        label: 'Electrician',
        overpassQueries: ['craft=electrician'],
        examples: ['Electrical services', 'Electrician workshop', 'Electrical contractor']
      },
      {
        name: 'plumber',
        label: 'Plumber',
        overpassQueries: ['craft=plumber'],
        examples: ['Plumbing services', 'Plumber workshop', 'Plumbing contractor']
      }
    ]
  },
  {
    name: 'place',
    label: 'Places',
    color: defaultColors[19] || fallbackColors[19],
    subcategories: [
      {
        name: 'city',
        label: 'City',
        overpassQueries: ['place=city'],
        examples: ['Major city', 'Metropolitan area', 'Urban centre']
      },
      {
        name: 'town',
        label: 'Town',
        overpassQueries: ['place=town'],
        examples: ['Town', 'Small city', 'Municipal area']
      },
      {
        name: 'village',
        label: 'Village',
        overpassQueries: ['place=village'],
        examples: ['Village', 'Rural community', 'Small settlement']
      },
      {
        name: 'hamlet',
        label: 'Hamlet',
        overpassQueries: ['place=hamlet'],
        examples: ['Hamlet', 'Very small village', 'Rural settlement']
      },
      {
        name: 'suburb',
        label: 'Suburb',
        overpassQueries: ['place=suburb'],
        examples: ['Suburb', 'Neighborhood', 'Residential district']
      },
      {
        name: 'neighbourhood',
        label: 'Neighbourhood',
        overpassQueries: ['place=neighbourhood'],
        examples: ['Neighborhood', 'Local area', 'Community district']
      }
    ]
  },
  {
    name: 'geological',
    label: 'Geological',
    color: defaultColors[20] || fallbackColors[20],
    subcategories: [
      {
        name: 'outcrop',
        label: 'Rock Outcrop',
        overpassQueries: ['geological=outcrop'],
        examples: ['Rock outcrop', 'Exposed rock', 'Geological formation']
      },
      {
        name: 'moraine',
        label: 'Moraine',
        overpassQueries: ['geological=moraine'],
        examples: ['Glacial moraine', 'Rock debris', 'Glacial deposit']
      }
    ]
  },
  {
    name: 'telecom',
    label: 'Telecommunications',
    color: defaultColors[21] || fallbackColors[21],
    subcategories: [
      {
        name: 'connection_point',
        label: 'Connection Point',
        overpassQueries: ['telecom=connection_point'],
        examples: ['Telecom connection', 'Network junction', 'Communication point']
      },
      {
        name: 'data_center',
        label: 'Data Center',
        overpassQueries: ['telecom=data_center'],
        examples: ['Data centre', 'Server facility', 'Cloud infrastructure']
      }
    ]
  },
  {
    name: 'aerialway',
    label: 'Aerialway',
    color: defaultColors[22] || fallbackColors[22],
    subcategories: [
      {
        name: 'cable_car',
        label: 'Cable Car',
        overpassQueries: ['aerialway=cable_car'],
        examples: ['Cable car', 'Aerial tramway', 'Gondola lift']
      },
      {
        name: 'chair_lift',
        label: 'Chair Lift',
        overpassQueries: ['aerialway=chair_lift'],
        examples: ['Chair lift', 'Ski lift', 'Mountain lift']
      },
      {
        name: 'goods',
        label: 'Goods Lift',
        overpassQueries: ['aerialway=goods'],
        examples: ['Goods lift', 'Cargo cable', 'Material transport']
      }
    ]
  },
  {
    name: 'public_transport',
    label: 'Public Transport',
    color: defaultColors[23] || fallbackColors[23],
    subcategories: [
      {
        name: 'platform',
        label: 'Platform',
        overpassQueries: ['public_transport=platform'],
        examples: ['Transit platform', 'Bus platform', 'Train platform']
      },
      {
        name: 'station_transport',
        label: 'Transport Station',
        overpassQueries: ['public_transport=station'],
        examples: ['Public transport station', 'Transit hub', 'Transport terminal']
      },
      {
        name: 'stop_position',
        label: 'Stop Position',
        overpassQueries: ['public_transport=stop_position'],
        examples: ['Vehicle stop position', 'Transit stop point']
      }
    ]
  },
  {
    name: 'route',
    label: 'Routes',
    color: defaultColors[24] || fallbackColors[24],
    subcategories: [
      {
        name: 'bus',
        label: 'Bus Route',
        overpassQueries: ['route=bus'],
        examples: ['Bus route', 'Public bus service', 'Transit route']
      },
      {
        name: 'train',
        label: 'Train Route',
        overpassQueries: ['route=train'],
        examples: ['Train route', 'Railway service', 'Rail line']
      },
      {
        name: 'hiking',
        label: 'Hiking Route',
        overpassQueries: ['route=hiking'],
        examples: ['Hiking trail', 'Walking route', 'Trekking path']
      },
      {
        name: 'bicycle',
        label: 'Bicycle Route',
        overpassQueries: ['route=bicycle'],
        examples: ['Bike route', 'Cycling path', 'Bicycle trail']
      }
    ]
  },
  {
    name: 'barrier',
    label: 'Barriers',
    color: defaultColors[25] || fallbackColors[25],
    subcategories: [
      {
        name: 'fence',
        label: 'Fence',
        overpassQueries: ['barrier=fence'],
        examples: ['Fence', 'Property boundary', 'Perimeter barrier']
      },
      {
        name: 'wall',
        label: 'Wall',
        overpassQueries: ['barrier=wall'],
        examples: ['Wall', 'Retaining wall', 'Boundary wall']
      },
      {
        name: 'gate',
        label: 'Gate',
        overpassQueries: ['barrier=gate'],
        examples: ['Gate', 'Access gate', 'Entry barrier']
      },
      {
        name: 'bollard',
        label: 'Bollard',
        overpassQueries: ['barrier=bollard'],
        examples: ['Bollard', 'Traffic post', 'Vehicle barrier']
      }
    ]
  },
  {
    name: 'boundary',
    label: 'Boundaries',
    color: defaultColors[26] || fallbackColors[26],
    subcategories: [
      {
        name: 'administrative',
        label: 'Administrative Boundary',
        overpassQueries: ['boundary=administrative'],
        examples: ['Administrative border', 'Political boundary', 'Territorial limit']
      },
      {
        name: 'national_park',
        label: 'National Park Boundary',
        overpassQueries: ['boundary=national_park'],
        examples: ['National park border', 'Protected area boundary']
      },
      {
        name: 'postal_code',
        label: 'Postal Code Boundary',
        overpassQueries: ['boundary=postal_code'],
        examples: ['ZIP code area', 'Postal district', 'Mail delivery area']
      }
    ]
  },
  {
    name: 'water',
    label: 'Water Features',
    color: defaultColors[27] || fallbackColors[27],
    subcategories: [
      {
        name: 'river_water',
        label: 'River',
        overpassQueries: ['water=river'],
        examples: ['River water', 'Flowing river', 'River channel']
      },
      {
        name: 'lake',
        label: 'Lake',
        overpassQueries: ['water=lake'],
        examples: ['Lake water', 'Natural lake', 'Freshwater lake']
      },
      {
        name: 'reservoir',
        label: 'Reservoir',
        overpassQueries: ['water=reservoir'],
        examples: ['Water reservoir', 'Artificial lake', 'Water storage']
      },
      {
        name: 'pond',
        label: 'Pond',
        overpassQueries: ['water=pond'],
        examples: ['Small pond', 'Garden pond', 'Water feature']
      }
    ]
  },
  {
    name: 'unknown',
    label: 'Unknown/Other',
    color: '#757575', // Grey color for unknown items
    subcategories: [
      {
        name: 'unknown',
        label: 'Unknown POI',
        overpassQueries: [], // No specific queries - catches unmapped POIs
        examples: ['Unclassified POI', 'Other features', 'Unmapped items']
      }
    ]
  }
];

// Apply current color scheme (can be changed dynamically)
let currentColorScheme = 'Set1';
export let POI_CATEGORIES = POICategoryManager.applyColorScheme(COMPREHENSIVE_OSM_CATEGORIES, currentColorScheme);

// Debug: Log the categories and their colors
console.log('POI Categories with colors:');
POI_CATEGORIES.forEach((cat, index) => {
  console.log(`${index + 1}. ${cat.name} (${cat.label}): ${cat.color}`);
});

/**
 * Update the global color scheme
 */
export const updateGlobalColorScheme = (schemeName: string): void => {
  currentColorScheme = schemeName;
  POI_CATEGORIES = POICategoryManager.applyColorScheme(COMPREHENSIVE_OSM_CATEGORIES, schemeName);
  
  // Debug: Log updated colors
  console.log(`Updated color scheme to: ${schemeName}`);
  POI_CATEGORIES.forEach((cat, index) => {
    console.log(`${index + 1}. ${cat.name} (${cat.label}): ${cat.color}`);
  });
};

/**
 * Get current color scheme name
 */
export const getCurrentColorScheme = (): string => {
  return currentColorScheme;
};

// Utility functions
export const getCategories = (): string[] => {
  return POI_CATEGORIES.map(cat => cat.name);
};

export const getSubcategories = (categoryName?: string): string[] => {
  if (!categoryName) {
    return POI_CATEGORIES.flatMap(cat => 
      cat.subcategories.map(sub => sub.name)
    );
  }
  
  const category = POI_CATEGORIES.find(cat => cat.name === categoryName);
  return category ? category.subcategories.map(sub => sub.name) : [];
};

export const getCategoryColor = (categoryName: string): string => {
  const category = POI_CATEGORIES.find(cat => cat.name === categoryName);
  const color = category ? category.color : '#757575';
  console.log(`getCategoryColor - Requested: "${categoryName}", Found: ${!!category}, Color: ${color}`);
  return color;
};

export const getOverpassQueries = (subcategoryName: string): string[] => {
  for (const category of POI_CATEGORIES) {
    const subcategory = category.subcategories.find(sub => sub.name === subcategoryName);
    if (subcategory) {
      return subcategory.overpassQueries;
    }
  }
  return [];
};

export const getCategoryBySubcategory = (subcategoryName: string): POICategory | undefined => {
  return POI_CATEGORIES.find(cat => 
    cat.subcategories.some(sub => sub.name === subcategoryName)
  );
}; 