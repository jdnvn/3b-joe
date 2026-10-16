export type Tier = "must" | "good" | "caution" | "skip";

export type Hood = {
  name: string;
  lat: number;
  lng: number;
  tier: Tier;
  tag: string;
  blurb: string;
  history: string;
  dos: string[];
  heads_up?: string;
};

export const TIERS: Record<Tier, { label: string; color: string; note: string }> = {
  must: { label: "Unmissable", color: "#f4a259", note: "Build your days around these." },
  good: { label: "Worth a wander", color: "#7fb7be", note: "Great if you have the time." },
  caution: { label: "Go, but stay sharp", color: "#d98c8c", note: "Rewarding, with real street-level grit." },
  skip: { label: "Skip on foot", color: "#8a8794", note: "Little payoff for a first-time visitor." },
};

export const HOODS: Hood[] = [
  {
    name: "North Beach",
    lat: 37.8003, lng: -122.4097, tier: "must",
    tag: "Italian SF, cafés, Beat poetry",
    blurb: "The most walkable, most alive stretch of old San Francisco: espresso bars, sourdough, and hills that keep opening onto the bay.",
    history: "Italian immigrant quarter from the 1870s; in the 1950s it became the home of the Beat Generation — Ginsberg's 'Howl' was published from City Lights bookstore on Columbus in 1956, and the obscenity trial that followed helped rewrite American free-speech law.",
    dos: ["City Lights Books, then Vesuvio bar next door", "Coffee at Caffe Trieste or Mario's", "Climb Filbert Steps to Coit Tower for the 1934 WPA murals", "Washington Square at dusk"],
  },
  {
    name: "Chinatown",
    lat: 37.7941, lng: -122.4078, tier: "must",
    tag: "Oldest Chinatown in North America",
    blurb: "Dense, loud, and genuinely lived-in. Get off Grant Avenue and onto Stockton, where the neighborhood actually shops.",
    history: "Founded in the 1840s, levelled by the 1906 earthquake and fire, then deliberately rebuilt in a pagoda-topped 'Oriental' style to keep tourists — and to resist city plans to relocate the community to Hunters Point.",
    dos: ["Stockton Street markets in the morning", "Ross Alley and the fortune cookie factory", "Tin How Temple (1852), up three flights of stairs", "Dim sum, then walk downhill into North Beach"],
  },
  {
    name: "The Presidio",
    lat: 37.7989, lng: -122.4662, tier: "must",
    tag: "Forest, forts, and the bridge",
    blurb: "1,500 acres of cypress and eucalyptus with the best Golden Gate views in the city. The single most restorative half-day here.",
    history: "A Spanish military post from 1776, then Mexican, then a US Army base for 148 years until it became a national park in 1994. Its cemeteries and batteries trace every American war of the period.",
    dos: ["Battery Spencer or Crissy Field for the bridge", "Walk the Presidio Tunnel Tops", "Andy Goldsworthy's 'Spire' and 'Wood Line'", "Fort Point, under the bridge's south anchorage"],
  },
  {
    name: "Golden Gate Park & Inner Sunset",
    lat: 37.7694, lng: -122.4762, tier: "must",
    tag: "Museums, bison, botanical calm",
    blurb: "Bigger than Central Park and rarely crowded away from the museums. Pair it with Irving Street for cheap, excellent food.",
    history: "Laid out in 1870 on shifting sand dunes that engineers stabilized over decades; it hosted the 1894 Midwinter Fair, which left behind the Japanese Tea Garden and the de Young.",
    dos: ["de Young Museum tower (free observation floor)", "California Academy of Sciences", "Japanese Tea Garden early", "Rent a bike; the park is long"],
  },
  {
    name: "Mission District",
    lat: 37.7599, lng: -122.4148, tier: "must",
    tag: "Murals, taquerías, the city's sunniest fog gap",
    blurb: "The best eating in San Francisco and the best public art. Also the most visible inequality — brilliant blocks and rough blocks sit side by side.",
    history: "Built around Mission Dolores (1776), the oldest surviving building in the city. Irish and German, then Latin American from the 1940s; the murals of Balmy and Clarion Alleys grew out of 1970s Chicano political art.",
    dos: ["Balmy Alley + Clarion Alley murals", "Mission Dolores basilica and cemetery", "A burrito on 24th Street, not on Mission Street", "Dolores Park slope at sunset"],
    heads_up: "Stay west of Mission Street after dark; the 16th St and 24th St BART plazas draw open drug use.",
  },
  {
    name: "Alamo Square & NoPa",
    lat: 37.7764, lng: -122.4346, tier: "good",
    tag: "Painted Ladies, Victorian streets",
    blurb: "The postcard row, plus quiet blocks of intact Victorians and a solid restaurant strip on Divisadero.",
    history: "Spared by the 1906 fire, which stopped at Van Ness after the Army dynamited a firebreak — which is why the western half of the city still has wooden Victorians and the east does not.",
    dos: ["Steiner Street row from the park lawn", "Walk Fulton and Grove for less-famous Victorians", "Brunch on Divisadero"],
  },
  {
    name: "Haight-Ashbury",
    lat: 37.7699, lng: -122.4469, tier: "good",
    tag: "1967 mythology, record shops",
    blurb: "Touristy but genuinely historic, and it drops you straight into the east end of Golden Gate Park.",
    history: "Cheap Victorian rentals drew the counterculture here; the 1967 Summer of Love brought perhaps 100,000 young people to a few blocks, and the neighborhood has been trading on it ever since.",
    dos: ["Amoeba Music", "Grateful Dead house, 710 Ashbury", "Buena Vista Park for the view", "Continue into the park at Stanyan"],
    heads_up: "Aggressive panhandling on Haight between Masonic and Stanyan. Daylight only, and it thins out fast after dark.",
  },
  {
    name: "Russian Hill & Nob Hill",
    lat: 37.7955, lng: -122.4183, tier: "good",
    tag: "Cable cars, crooked street, grand hotels",
    blurb: "Steep, handsome, safe, and full of small views. The best casual walking in the city if your legs are willing.",
    history: "Nob Hill was the address of the railroad 'Big Four'; their mansions burned in 1906, leaving the Flood Mansion and the hotels built on the ruins. The cable car exists because horses could not manage these grades.",
    dos: ["Lombard's crooked block (walk it, don't drive)", "Grace Cathedral labyrinth", "Cable car up Powell, ride hanging off the side", "Macondray Lane"],
  },
  {
    name: "Ferry Building & Embarcadero",
    lat: 37.7955, lng: -122.3937, tier: "good",
    tag: "Waterfront market, bay walk",
    blurb: "A flat, breezy waterfront promenade with the city's best food hall at one end.",
    history: "The 1898 Ferry Building was the second-busiest transit terminal in the world before the bridges. A double-deck freeway hid it from 1959 until the 1989 Loma Prieta earthquake damaged it and the city chose to tear it down.",
    dos: ["Saturday farmers market", "Walk north to Pier 7 for the skyline", "Exploratorium at Pier 15"],
  },
  {
    name: "Fisherman's Wharf & Pier 39",
    lat: 37.8087, lng: -122.4098, tier: "skip",
    tag: "Tourist midway",
    blurb: "Souvenir shops and mediocre chowder. Two things there are worth your time; the rest is a trap.",
    history: "A genuine Italian fishing harbor into the mid-20th century, converted into an attraction as the fleet declined.",
    dos: ["The sea lions at Pier 39 K-Dock (free, genuinely great)", "Musée Mécanique", "Alcatraz ferries leave from Pier 33 — book weeks ahead"],
    heads_up: "Not dangerous, just a poor use of an afternoon. Pass through to catch the Alcatraz boat and keep moving.",
  },
  {
    name: "Tenderloin",
    lat: 37.7840, lng: -122.4139, tier: "skip",
    tag: "Avoid on foot",
    blurb: "The epicentre of the city's street drug and homelessness crisis. Sidewalks are frequently blocked, and the atmosphere is genuinely distressing.",
    history: "A theatre and jazz district in the 1920s — its stock of single-room-occupancy hotels later made it the city's housing of last resort.",
    dos: [],
    heads_up: "Do not walk it, especially east of Larkin between Market and Geary, and do not cut through it at night. If a map app routes you through here between Union Square and Civic Center, take a car instead.",
  },
  {
    name: "Mid-Market & Civic Center",
    lat: 37.7793, lng: -122.4172, tier: "skip",
    tag: "Hollowed out, uneasy",
    blurb: "Grand Beaux-Arts buildings surrounded by empty storefronts and open-air drug markets. The single biggest gap between what the guidebooks show and what you'll find.",
    history: "Rebuilt after 1906 as a City Beautiful civic complex; the 1915 world's fair announced the city's recovery from the same rooftops.",
    dos: ["City Hall's dome, by car or rideshare, in daylight only"],
    heads_up: "UN Plaza and the Market Street blocks from 5th to 9th are best avoided entirely on foot.",
  },
  {
    name: "SoMa (south of Market)",
    lat: 37.7810, lng: -122.4000, tier: "caution",
    tag: "Museums, ballpark, uneven blocks",
    blurb: "Worth entering for specific destinations rather than wandering. Block quality changes sharply street to street.",
    history: "Working-class 'South of the Slot' before 1906, then industry, then the dot-com and tech build-out that produced the Salesforce skyline.",
    dos: ["SFMOMA", "Yerba Buena Gardens", "A Giants game at Oracle Park", "Salesforce Park rooftop"],
    heads_up: "Go destination to destination. Sixth Street and the alleys off it are rough at any hour.",
  },
  {
    name: "Castro",
    lat: 37.7609, lng: -122.4350, tier: "good",
    tag: "LGBTQ+ history, hillside views",
    blurb: "Compact, friendly, and historically important, with the Twin Peaks climb right above it.",
    history: "A working-class Irish district that became the center of gay San Francisco in the 1970s; Harvey Milk ran his camera shop at 575 Castro and in 1977 became one of the first openly gay elected officials in the US.",
    dos: ["Castro Theatre (1922)", "GLBT Historical Society Museum", "Rainbow Honor Walk plaques", "Up to Corona Heights for the view"],
  },
  {
    name: "Twin Peaks",
    lat: 37.7544, lng: -122.4477, tier: "good",
    tag: "The whole city, at once",
    blurb: "The definitive panorama. Go on a clear evening; if fog is pouring over Sutro Tower, save it for another day.",
    history: "Called Los Pechos de la Choca by Spanish colonists; never developed, which is why the grid simply stops at the slope.",
    dos: ["Sunset from the north peak", "Rideshare up, walk down into the Castro"],
  },
  {
    name: "Lands End & Sutro Baths",
    lat: 37.7800, lng: -122.5057, tier: "must",
    tag: "Cliffs, shipwrecks, ruins",
    blurb: "The wildest edge of the city — cypress trail above the Pacific with the Golden Gate appearing through the trees.",
    history: "The concrete shells below are the Sutro Baths, an 1896 glass-roofed swimming palace holding 10,000 bathers; it burned in 1966 and was never rebuilt.",
    dos: ["Coastal Trail from Sutro Baths to Eagle's Point", "Labyrinth at Mile Rock Overlook", "Legion of Honor museum", "Ocean Beach afterwards"],
  },
  {
    name: "Bayview & Hunters Point",
    lat: 37.7300, lng: -122.3900, tier: "skip",
    tag: "No visitor reason to go",
    blurb: "Residential and industrial, far from everything, with the city's highest violent crime rates and almost nothing aimed at visitors.",
    history: "A shipyard community during WWII, later home to a Navy radiological lab; the site is still under federal environmental cleanup.",
    dos: [],
    heads_up: "Skip it. If you want an off-the-tourist-track neighborhood, go to the Richmond or Bernal Heights instead.",
  },
  {
    name: "Bernal Heights",
    lat: 37.7395, lng: -122.4160, tier: "good",
    tag: "Village feel, dog-walkers' summit",
    blurb: "Where locals actually live well: a grassy hill with a 360° view and a two-block main street below it.",
    history: "Survived 1906 largely intact — its wooden cottages sat on bedrock, and it took in refugees from the burning flatlands.",
    dos: ["Bernal Hill loop at golden hour", "Cortland Avenue for coffee and pastries"],
  },
  {
    name: "Inner Richmond",
    lat: 37.7808, lng: -122.4644, tier: "good",
    tag: "Best food value in the city",
    blurb: "Foggy, quiet, deeply un-touristy, and packed with Chinese, Burmese, and Russian restaurants. Steps from the park.",
    history: "Sand dunes and cemeteries until the 1900s — the city moved almost all of its dead to Colma, and the graveyards became blocks of houses.",
    dos: ["Clement Street, ten blocks of it", "Green Apple Books", "Cut south into Golden Gate Park"],
  },
];

export const ITINERARY = [
  {
    day: "Day 1",
    title: "The old city, on foot",
    line: "Chinatown → North Beach → Filbert Steps → Coit Tower → Ferry Building",
    note: "All downhill-ish and entirely walkable. Start by 9am at Stockton Street. Take a cable car back up Powell in the afternoon.",
  },
  {
    day: "Day 2",
    title: "The bridge and the western edge",
    line: "Presidio → Crissy Field → Fort Point → Lands End → Sutro Baths → Ocean Beach",
    note: "Rideshare between the Presidio and Lands End. Bring a windproof layer even in July — especially in July.",
  },
  {
    day: "Day 3",
    title: "Neighborhoods and food",
    line: "Mission murals → Dolores Park → Castro → Twin Peaks at sunset",
    note: "Eat on 24th Street. End on Twin Peaks only if the sky is clear; otherwise Bernal Hill.",
  },
];

export const RULES = [
  "Fog is a summer phenomenon. September and October are the warm, clear months.",
  "Never leave anything visible in a parked car, anywhere in the city. Smash-and-grab is the crime you're most likely to meet.",
  "Walking is safe in most of the city by day. The reliable exceptions are the Tenderloin, Mid-Market, Sixth Street, and the BART plazas at 16th and Civic Center.",
  "Check your map app's walking route against the map here — it will happily send you through the Tenderloin.",
  "Carry a jacket at all times; a sunny Mission afternoon becomes a 55°F windy evening downtown.",
  "Book Alcatraz weeks ahead; nothing else needs a reservation except dinner.",
  "Muni Metro and the buses beat driving. Cable cars are a ride, not transit.",
];
