import type {
  CertificateId,
  GarageBayId,
  SceneId,
  SiteId,
  VehicleId,
} from "../types/game";
import type { Iso96AmbientKey } from "../types/iso96";

export interface SiteDefinition {
  id: SiteId;
  moduleNumber: number;
  title: string;
  shortTitle: string;
  subtitle: string;
  ambient: Iso96AmbientKey;
  helpModule: number;
  certificateId: CertificateId;
  totalStages: number;
  defaultVehicle: VehicleId;
  availableVehicles: VehicleId[];
  accentColor: string;
  unlockableDecorations: string[];
  description: string;
}

export interface SceneDefinition {
  id: SceneId;
  moduleNumber: number;
  title: string;
  ambient: Iso96AmbientKey | null;
  devPath1996: string;
}

export interface GarageBayDefinition {
  id: GarageBayId;
  moduleNumber: number;
  interiorModuleNumber: number;
  helpModule: number;
  title: string;
  ambient: Iso96AmbientKey;
  defaultPaintHex: string;
  parts: Array<{ id: string; label: string }>;
}

export interface HelpBoardCard {
  heading: string;
  body: string;
}

export interface HelpBoardDefinition {
  moduleNumber: number;
  siteTitle: string;
  returnScene: SceneId;
  cards: [HelpBoardCard, HelpBoardCard, HelpBoardCard, HelpBoardCard];
}

export interface CityDecorationDefinition {
  id: string;
  label: string;
  category: "park" | "castle" | "skyscraper" | "universal";
  colorHex: string;
  scale: number;
}

export interface CertificateDefinition {
  id: CertificateId;
  moduleNumber: number;
  rankTitle: string;
  emblem: "boulder" | "snowman" | "highway_sign" | "park_sign" | "stone_shield" | "marble_plaque" | "wrench" | "golden_trophy";
  dedicationTemplate: string;
  subtitle: string;
  returnModule: number;
  returnScene: SceneId;
  siteId: SiteId | null;
  accentHex: string;
}

export const ALL_SITE_IDS: SiteId[] = [
  "quarry",
  "avalanche",
  "desert",
  "city_park",
  "city_castle",
  "city_skyscraper",
  "garage",
];

export const SITE_CATALOG: Record<SiteId, SiteDefinition> = {
  quarry: {
    id: "quarry",
    moduleNumber: 1,
    title: "Tonka Quarry",
    shortTitle: "Quarry",
    subtitle: "Haul ore, blast the rock wall & uncover the Gold Vein",
    ambient: "AMBNT1",
    helpModule: 51,
    certificateId: "quarry_master",
    totalStages: 4,
    defaultVehicle: "front_loader",
    availableVehicles: ["front_loader", "dump_truck", "excavator"],
    accentColor: "#d97706",
    unlockableDecorations: ["tonka_statue", "traffic_cones"],
    description:
      "Scoop red and black ore piles with the Front Loader, dump into the crusher hopper, and excavate the rock wall to reveal the Gold Vein and Bat Cave.",
  },
  avalanche: {
    id: "avalanche",
    moduleNumber: 2,
    title: "Mount Tonka Avalanche",
    shortTitle: "Mount Tonka",
    subtitle: "Clear snowdrifts & winch stranded vehicles to safety",
    ambient: "AMBNT2",
    helpModule: 52,
    certificateId: "mount_tonka_rescue",
    totalStages: 4,
    defaultVehicle: "bulldozer",
    availableVehicles: ["bulldozer", "tow_truck", "front_loader"],
    accentColor: "#38bdf8",
    unlockableDecorations: ["snow_beacon", "pine_tree"],
    description:
      "Plow deep alpine snowdrifts with the Bulldozer, winch stranded cars with the Tow Truck, and reopen the mountain pass.",
  },
  desert: {
    id: "desert",
    moduleNumber: 3,
    title: "Desert Highway",
    shortTitle: "Desert Road",
    subtitle: "Excavate canyon rock, grade, pave & roll the new highway",
    ambient: "AMBNT3",
    helpModule: 53,
    certificateId: "master_road_builder",
    totalStages: 4,
    defaultVehicle: "excavator",
    availableVehicles: ["excavator", "road_grader", "paver", "roller"],
    accentColor: "#f59e0b",
    unlockableDecorations: ["highway_sign", "street_lamp"],
    description:
      "Break through the desert canyon tunnel with the Excavator, then grade, pave asphalt, and compact the highway with the Roller.",
  },
  city_park: {
    id: "city_park",
    moduleNumber: 4,
    title: "Tonka City Park",
    shortTitle: "City Park",
    subtitle: "Dig the pond, pour walkways & hoist park landmarks",
    ambient: "AMBNT4",
    helpModule: 54,
    certificateId: "city_park_dedication",
    totalStages: 4,
    defaultVehicle: "excavator",
    availableVehicles: [
      "excavator",
      "cement_truck",
      "mobile_crane",
      "dump_truck",
    ],
    accentColor: "#22c55e",
    unlockableDecorations: ["park_fountain", "oak_tree", "park_bench", "flower_bed"],
    description:
      "Beautify Tonka City by excavating the park pond, pouring concrete paths, and hoisting the gazebo and fountain into place.",
  },
  city_castle: {
    id: "city_castle",
    moduleNumber: 5,
    title: "Tonka City Castle",
    shortTitle: "City Castle",
    subtitle: "Set stone foundations & crane-lift battlements",
    ambient: "AMBNT5",
    helpModule: 55,
    certificateId: "master_stonemason",
    totalStages: 4,
    defaultVehicle: "mobile_crane",
    availableVehicles: [
      "excavator",
      "cement_truck",
      "mobile_crane",
      "front_loader",
    ],
    accentColor: "#a855f7",
    unlockableDecorations: ["castle_banner", "stone_lion", "flagpole"],
    description:
      "Prepare the courtyard foundation, pour mortar, and hoist massive stone towers and battlements with the Mobile Crane.",
  },
  city_skyscraper: {
    id: "city_skyscraper",
    moduleNumber: 6,
    title: "Tonka City Skyscraper",
    shortTitle: "Hi-Rise",
    subtitle: "Pour deep footings & hoist steel high-rise tiers",
    ambient: "AMBNT6",
    helpModule: 56,
    certificateId: "construction_engineer",
    totalStages: 4,
    defaultVehicle: "mobile_crane",
    availableVehicles: [
      "excavator",
      "cement_truck",
      "mobile_crane",
      "dump_truck",
    ],
    accentColor: "#3b82f6",
    unlockableDecorations: [
      "observation_deck",
      "helipad_beacon",
      "street_lamp",
    ],
    description:
      "Excavate the downtown foundation, pour reinforced concrete, and crane-lift steel skyscraper floors to top out the skyline.",
  },
  garage: {
    id: "garage",
    moduleNumber: 12,
    title: "Tonka Service Garage",
    shortTitle: "Garage",
    subtitle: "Attach parts, tighten bolts, spray paint, wash & test cab",
    ambient: "AMBNT12",
    helpModule: 57,
    certificateId: "master_tonka_mechanic",
    totalStages: 4,
    defaultVehicle: "bulldozer",
    availableVehicles: ["bulldozer", "road_grader", "front_loader"],
    accentColor: "#ef4444",
    unlockableDecorations: ["tonka_statue"],
    description:
      "Service the Monster Truck, Dozer, and Grader: mount 4 heavy-duty parts, torque bolts with the wrench, custom spray paint, foam wash, and hop into Cab View.",
  },
};

export const SCENE_CATALOG: Record<SceneId, SceneDefinition> = {
  title: {
    id: "title",
    moduleNumber: 15,
    title: "Tonka Construction — Sign In",
    ambient: "AMBNT10",
    devPath1996: "SIGNIN\\BG\\201_01",
  },
  hub: {
    id: "hub",
    moduleNumber: 10,
    title: "Tonka Land — Main Map",
    ambient: "AMBNT10",
    devPath1996: "MAIN_MAP\\BG\\select00",
  },
  city_map: {
    id: "city_map",
    moduleNumber: 11,
    title: "Tonka City — Site Map",
    ambient: "AMBNT11",
    devPath1996: "CITY\\map\\citygrid",
  },
  quarry: {
    id: "quarry",
    moduleNumber: 1,
    title: SITE_CATALOG.quarry.title,
    ambient: "AMBNT1",
    devPath1996: "QUARRY\\BG\\103_01",
  },
  avalanche: {
    id: "avalanche",
    moduleNumber: 2,
    title: SITE_CATALOG.avalanche.title,
    ambient: "AMBNT2",
    devPath1996: "AVALANCH\\BG\\105_01",
  },
  desert: {
    id: "desert",
    moduleNumber: 3,
    title: SITE_CATALOG.desert.title,
    ambient: "AMBNT3",
    devPath1996: "DESERT\\BG\\106_01",
  },
  city_park: {
    id: "city_park",
    moduleNumber: 4,
    title: SITE_CATALOG.city_park.title,
    ambient: "AMBNT4",
    devPath1996: "CITY\\PARK\\BG\\109_01",
  },
  city_castle: {
    id: "city_castle",
    moduleNumber: 5,
    title: SITE_CATALOG.city_castle.title,
    ambient: "AMBNT5",
    devPath1996: "CITY\\CASTLE\\BG\\108_01",
  },
  city_skyscraper: {
    id: "city_skyscraper",
    moduleNumber: 6,
    title: SITE_CATALOG.city_skyscraper.title,
    ambient: "AMBNT6",
    devPath1996: "CITY\\HIRISE\\BG\\107_01",
  },
  garage: {
    id: "garage",
    moduleNumber: 12,
    title: SITE_CATALOG.garage.title,
    ambient: "AMBNT12",
    devPath1996: "GARAGE\\BG\\104_01",
  },
  time_card: {
    id: "time_card",
    moduleNumber: 13,
    title: "Tonka Time Card",
    ambient: "AMBNT13",
    devPath1996: "OPTIONS\\BG\\bg",
  },
  certificate: {
    id: "certificate",
    moduleNumber: 68,
    title: "Master Builder Certificate",
    ambient: "AMBNT14",
    devPath1996: "CERTIF\\master",
  },
};

export const GARAGE_BAYS: Record<GarageBayId, GarageBayDefinition> = {
  monster_truck: {
    id: "monster_truck",
    moduleNumber: 7,
    interiorModuleNumber: 71,
    helpModule: 57,
    title: "Monster Truck Bay",
    ambient: "AMBNT7",
    defaultPaintHex: "#facc15",
    parts: [
      { id: "oversize_tires", label: "Oversize Tread Tires" },
      { id: "roll_bar", label: "Steel Roll Bar" },
      { id: "amber_beacons", label: "Amber Roof Beacons" },
      { id: "chrome_exhaust", label: "Twin Chrome Stacks" },
    ],
  },
  dozer: {
    id: "dozer",
    moduleNumber: 8,
    interiorModuleNumber: 81,
    helpModule: 58,
    title: "Bulldozer Bay",
    ambient: "AMBNT8",
    defaultPaintHex: "#eab308",
    parts: [
      { id: "heavy_blade", label: "Reinforced Dozer Blade" },
      { id: "hydraulic_rams", label: "Twin Hydraulic Rams" },
      { id: "steel_tracks", label: "Heavy Steel Tracks" },
      { id: "cab_cage", label: "ROPS Safety Cage" },
    ],
  },
  grader: {
    id: "grader",
    moduleNumber: 9,
    interiorModuleNumber: 91,
    helpModule: 59,
    title: "Road Grader Bay",
    ambient: "AMBNT9",
    defaultPaintHex: "#f59e0b",
    parts: [
      { id: "moldboard_blade", label: "Center Moldboard Blade" },
      { id: "scarifier_teeth", label: "Front Scarifier Teeth" },
      { id: "tandem_axles", label: "Tandem Rear Axles" },
      { id: "work_lamps", label: "Night Work Lamps" },
    ],
  },
};

/**
 * Authentic 1996 Help Boards (modules 51..59).
 * Each board matches the 4-panel layout of the original yellow hazard-stripe help screens.
 */
export const HELP_BOARDS: Record<number, HelpBoardDefinition> = {
  51: {
    moduleNumber: 51,
    siteTitle: "Tonka Quarry Help",
    returnScene: "quarry",
    cards: [
      {
        heading: "Drive & Steer",
        body: "Use WASD, Arrow Keys, or click/tap the ground to drive your Tonka truck around the quarry.",
      },
      {
        heading: "Scoop Ore Piles",
        body: "Line up the Front Loader with red or black ore piles and press SPACE (or WORK) to scoop a load.",
      },
      {
        heading: "Dump in Hopper",
        body: "Drive to the glowing crusher hopper and press SPACE to dump ore onto the animated conveyor.",
      },
      {
        heading: "Gold Vein & Bat Cave",
        body: "Switch to the Excavator to dig the marked rock wall and uncover the secret Gold Vein and Bat Cave!",
      },
    ],
  },
  52: {
    moduleNumber: 52,
    siteTitle: "Mount Tonka Avalanche Help",
    returnScene: "avalanche",
    cards: [
      {
        heading: "Plow Snowdrifts",
        body: "Drive the Bulldozer into deep snowdrifts blocking the mountain pass and press SPACE to push them clear.",
      },
      {
        heading: "Dispatch Tow Truck",
        body: "Switch to the Tow Truck in the bottom dock when you reach a stranded vehicle.",
      },
      {
        heading: "Winch to Safety",
        body: "Pull up beside the stranded car and press SPACE to lower the winch hook and tow it clear.",
      },
      {
        heading: "Reopen the Pass",
        body: "Clear all snowdrifts and rescue every stranded car to earn the Mount Tonka Rescue Team certificate!",
      },
    ],
  },
  53: {
    moduleNumber: 53,
    siteTitle: "Desert Highway Help",
    returnScene: "desert",
    cards: [
      {
        heading: "Dig Canyon Tunnel",
        body: "Use the Excavator to break through the canyon boulders blocking the desert road.",
      },
      {
        heading: "Grade the Roadbed",
        body: "Switch to the Road Grader and drive along the dirt path while holding SPACE to level the grade.",
      },
      {
        heading: "Pave Fresh Asphalt",
        body: "Bring in the Paver to lay smooth blacktop along the graded desert highway.",
      },
      {
        heading: "Compact with Roller",
        body: "Finish the highway with the heavy Steel Roller to earn your Master Road Builder certificate!",
      },
    ],
  },
  54: {
    moduleNumber: 54,
    siteTitle: "Tonka City Park Help",
    returnScene: "city_park",
    cards: [
      {
        heading: "Excavate the Pond",
        body: "Drive the Excavator to the marked park basin and press SPACE to dig out the pond.",
      },
      {
        heading: "Pour Walkways",
        body: "Switch to the Cement Truck to pour smooth concrete paths around the park.",
      },
      {
        heading: "Crane-Lift Landmarks",
        body: "Use the Mobile Crane to hoist the gazebo and fountain into the glowing snap rings.",
      },
      {
        heading: "Decorate Your Park",
        body: "Once complete, place unlockable trees, benches, and flowers anywhere in the park!",
      },
    ],
  },
  55: {
    moduleNumber: 55,
    siteTitle: "Tonka City Castle Help",
    returnScene: "city_castle",
    cards: [
      {
        heading: "Dig Moat & Footings",
        body: "Use the Excavator to clear the castle courtyard foundation.",
      },
      {
        heading: "Pour Stone Mortar",
        body: "Drive the Cement Truck to the footing markers and press SPACE to pour concrete.",
      },
      {
        heading: "Hoist Castle Towers",
        body: "Operate the Mobile Crane to lift heavy stone blocks and battlements into glowing snap rings.",
      },
      {
        heading: "Master Stonemason",
        body: "Complete all castle towers and place banners to earn the Master Stonemason shield!",
      },
    ],
  },
  56: {
    moduleNumber: 56,
    siteTitle: "Tonka City Skyscraper Help",
    returnScene: "city_skyscraper",
    cards: [
      {
        heading: "Deep Foundation",
        body: "Excavate the downtown lot and haul away rubble with the Dump Truck.",
      },
      {
        heading: "Pour Reinforced Base",
        body: "Use the Cement Truck to pour the skyscraper's reinforced concrete core.",
      },
      {
        heading: "Steel Beam Hoist",
        body: "Switch to the Mobile Crane and press SPACE to lift each steel floor tier into place.",
      },
      {
        heading: "Top Out the Skyline",
        body: "Install the spire and helipad beacon to become a Tonka Construction Engineer!",
      },
    ],
  },
  57: {
    moduleNumber: 57,
    siteTitle: "Garage — Monster Truck Bay Help",
    returnScene: "garage",
    cards: [
      {
        heading: "Attach 4 Parts",
        body: "Select each heavy-duty part from the rack to mount it onto the Monster Truck.",
      },
      {
        heading: "Torque with Wrench",
        body: "Press SPACE or click bolts with the Wrench tool to tighten every part with sparks!",
      },
      {
        heading: "Spray Paint & Wash",
        body: "Choose custom Tonka colors with the Spray Gun, then blast away mud with the Foam Wash.",
      },
      {
        heading: "Cab View Test",
        body: "Hop into First-Person Cab View to honk the air horn (H) and rev the engine!",
      },
    ],
  },
  58: {
    moduleNumber: 58,
    siteTitle: "Garage — Bulldozer Bay Help",
    returnScene: "garage",
    cards: [
      {
        heading: "Mount Dozer Gear",
        body: "Attach the reinforced blade, hydraulic rams, steel tracks, and ROPS safety cage.",
      },
      {
        heading: "Tighten Bolts",
        body: "Use the Wrench to secure each assembly until the bay status turns green.",
      },
      {
        heading: "Paint & Polish",
        body: "Apply fresh yellow-and-black Tonka paint and wash off quarry dust.",
      },
      {
        heading: "Cab Controls",
        body: "Switch to Cab View to test the levers, horn, and diesel throttle.",
      },
    ],
  },
  59: {
    moduleNumber: 59,
    siteTitle: "Garage — Road Grader Bay Help",
    returnScene: "garage",
    cards: [
      {
        heading: "Install Grader Parts",
        body: "Mount the center moldboard blade, scarifier teeth, tandem axles, and work lamps.",
      },
      {
        heading: "Wrench Check",
        body: "Tighten all 4 assemblies to earn your Master Tonka Mechanic rank.",
      },
      {
        heading: "Custom Finish",
        body: "Spray paint your favorite Tonka finish and rinse away desert dust.",
      },
      {
        heading: "Test Drive Ready",
        body: "Enter Cab View to rev the grader and sound the horn before heading back to the highway.",
      },
    ],
  },
};

export const CITY_DECORATIONS: CityDecorationDefinition[] = [
  {
    id: "park_fountain",
    label: "Stone Fountain",
    category: "park",
    colorHex: "#38bdf8",
    scale: 1.2,
  },
  {
    id: "oak_tree",
    label: "Oak Tree",
    category: "park",
    colorHex: "#16a34a",
    scale: 1.0,
  },
  {
    id: "park_bench",
    label: "Park Bench",
    category: "park",
    colorHex: "#92400e",
    scale: 0.85,
  },
  {
    id: "flower_bed",
    label: "Flower Bed",
    category: "park",
    colorHex: "#ec4899",
    scale: 0.9,
  },
  {
    id: "castle_banner",
    label: "Royal Banner",
    category: "castle",
    colorHex: "#dc2626",
    scale: 1.1,
  },
  {
    id: "stone_lion",
    label: "Stone Lion",
    category: "castle",
    colorHex: "#9ca3af",
    scale: 1.0,
  },
  {
    id: "flagpole",
    label: "Tonka Flagpole",
    category: "castle",
    colorHex: "#facc15",
    scale: 1.3,
  },
  {
    id: "observation_deck",
    label: "Skyline Deck",
    category: "skyscraper",
    colorHex: "#60a5fa",
    scale: 1.15,
  },
  {
    id: "helipad_beacon",
    label: "Helipad Beacon",
    category: "skyscraper",
    colorHex: "#f59e0b",
    scale: 1.0,
  },
  {
    id: "street_lamp",
    label: "Street Lamp",
    category: "universal",
    colorHex: "#fde047",
    scale: 1.0,
  },
  {
    id: "tonka_statue",
    label: "Golden Dump Truck Statue",
    category: "universal",
    colorHex: "#fbbf24",
    scale: 1.25,
  },
  {
    id: "traffic_cones",
    label: "Safety Cone Cluster",
    category: "universal",
    colorHex: "#f97316",
    scale: 0.8,
  },
  {
    id: "snow_beacon",
    label: "Alpine Rescue Beacon",
    category: "universal",
    colorHex: "#0ea5e9",
    scale: 1.0,
  },
  {
    id: "pine_tree",
    label: "Alpine Pine",
    category: "universal",
    colorHex: "#15803d",
    scale: 1.1,
  },
  {
    id: "highway_sign",
    label: "Route 96 Sign",
    category: "universal",
    colorHex: "#16a34a",
    scale: 1.0,
  },
];

/**
 * All 8 authentic 1996 Tonka Construction certificate dedications (modules 61..68).
 */
export const CERTIFICATES: Record<CertificateId, CertificateDefinition> = {
  quarry_master: {
    id: "quarry_master",
    moduleNumber: 61,
    rankTitle: "QUARRY MASTER",
    emblem: "boulder",
    dedicationTemplate: "We dedicate this boulder to {name}",
    subtitle: "For outstanding ore hauling and excavation at Tonka Quarry.",
    returnModule: 1,
    returnScene: "quarry",
    siteId: "quarry",
    accentHex: "#d97706",
  },
  mount_tonka_rescue: {
    id: "mount_tonka_rescue",
    moduleNumber: 62,
    rankTitle: "MOUNT TONKA RESCUE TEAM",
    emblem: "snowman",
    dedicationTemplate: "{name} is an honorary member of the",
    subtitle: "For clearing the avalanche and rescuing stranded travelers.",
    returnModule: 2,
    returnScene: "avalanche",
    siteId: "avalanche",
    accentHex: "#0284c7",
  },
  master_road_builder: {
    id: "master_road_builder",
    moduleNumber: 63,
    rankTitle: "Master Road Builder",
    emblem: "highway_sign",
    dedicationTemplate: "This Highway is dedicated to {name}",
    subtitle: "For grading, paving, and compacting the Desert Highway.",
    returnModule: 3,
    returnScene: "desert",
    siteId: "desert",
    accentHex: "#15803d",
  },
  city_park_dedication: {
    id: "city_park_dedication",
    moduleNumber: 64,
    rankTitle: "TONKA CITY PARK PATRON",
    emblem: "park_sign",
    dedicationTemplate:
      "The people of TonkaCity hereby dedicate this park to {name} for help and assistance in beautifying this community.",
    subtitle: "Official Tonka City Park Dedication.",
    returnModule: 4,
    returnScene: "city_park",
    siteId: "city_park",
    accentHex: "#16a34a",
  },
  master_stonemason: {
    id: "master_stonemason",
    moduleNumber: 65,
    rankTitle: "MASTER STONEMASON",
    emblem: "stone_shield",
    dedicationTemplate: "We hereby honor {name} with the rank of",
    subtitle: "For constructing the battlements and towers of Tonka Castle.",
    returnModule: 5,
    returnScene: "city_castle",
    siteId: "city_castle",
    accentHex: "#7e22ce",
  },
  construction_engineer: {
    id: "construction_engineer",
    moduleNumber: 66,
    rankTitle: "CONSTRUCTION ENGINEER",
    emblem: "marble_plaque",
    dedicationTemplate: "THIS BUILDING IS DEDICATED TO {name}",
    subtitle: "For topping out the Tonka City Skyscraper.",
    returnModule: 6,
    returnScene: "city_skyscraper",
    siteId: "city_skyscraper",
    accentHex: "#1d4ed8",
  },
  master_tonka_mechanic: {
    id: "master_tonka_mechanic",
    moduleNumber: 67,
    rankTitle: "MASTER TONKA MECHANIC",
    emblem: "wrench",
    dedicationTemplate: "We Hereby Certify that {name} has earned the rank",
    subtitle: "For expert assembly, tuning, and care in the Tonka Garage.",
    returnModule: 12,
    returnScene: "garage",
    siteId: "garage",
    accentHex: "#dc2626",
  },
  master_builder: {
    id: "master_builder",
    moduleNumber: 68,
    rankTitle: "MASTER BUILDER",
    emblem: "golden_trophy",
    dedicationTemplate:
      "Awarded to {name} for completing every Tonka Construction site!",
    subtitle: "Grand Finale Golden Trophy — Tonka Construction 1996.",
    returnModule: 10,
    returnScene: "hub",
    siteId: null,
    accentHex: "#eab308",
  },
};

export const ALL_CERTIFICATE_IDS: CertificateId[] = [
  "quarry_master",
  "mount_tonka_rescue",
  "master_road_builder",
  "city_park_dedication",
  "master_stonemason",
  "construction_engineer",
  "master_tonka_mechanic",
  "master_builder",
];

export function formatCertificateDedication(
  certId: CertificateId,
  playerName: string
): string {
  const safeName = playerName.trim() || "BUILDER";
  return CERTIFICATES[certId].dedicationTemplate.replace("{name}", safeName);
}

export function getCertificateForSite(siteId: SiteId): CertificateDefinition {
  const certId = SITE_CATALOG[siteId].certificateId;
  return CERTIFICATES[certId];
}

export function getHelpBoardForScene(
  sceneId: SceneId,
  garageBay: GarageBayId = "monster_truck"
): HelpBoardDefinition {
  if (sceneId === "garage") {
    return HELP_BOARDS[GARAGE_BAYS[garageBay].helpModule] ?? HELP_BOARDS[57]!;
  }
  if (sceneId in SITE_CATALOG) {
    const site = SITE_CATALOG[sceneId as SiteId];
    return HELP_BOARDS[site.helpModule] ?? HELP_BOARDS[51]!;
  }
  return HELP_BOARDS[51]!;
}
