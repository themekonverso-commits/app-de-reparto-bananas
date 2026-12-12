/**
 * Qué elementos de OpenStreetMap cuentan como «lugar» para el buscador (negocios, edificios,
 * centros públicos, barrios…) y cómo se llama cada tipo. Lo usa `scripts/build-places.ts`.
 * Sin imports, para que Node pueda ejecutarlo tal cual.
 */

export interface PlaceCategory {
  label: string;
  /** Cuanto más concreto el tipo, más peso: entre dos elementos iguales se queda el de más peso. */
  weight: number;
}

const AMENITY: Record<string, string> = {
  restaurant: "Restaurante",
  bar: "Bar",
  pub: "Bar",
  cafe: "Cafetería",
  fast_food: "Comida rápida",
  food_court: "Zona de restaurantes",
  ice_cream: "Heladería",
  biergarten: "Bar",
  nightclub: "Discoteca",
  pharmacy: "Farmacia",
  hospital: "Hospital",
  clinic: "Clínica",
  doctors: "Centro médico",
  dentist: "Dentista",
  veterinary: "Veterinario",
  nursing_home: "Residencia",
  social_facility: "Centro social",
  bank: "Banco",
  bureau_de_change: "Casa de cambio",
  post_office: "Correos",
  post_depot: "Centro de paquetería",
  parcel_locker: "Punto de paquetería",
  school: "Colegio",
  kindergarten: "Guardería",
  childcare: "Guardería",
  college: "Centro de estudios",
  university: "Universidad",
  language_school: "Academia",
  music_school: "Escuela de música",
  driving_school: "Autoescuela",
  prep_school: "Academia",
  training: "Centro de formación",
  library: "Biblioteca",
  police: "Policía",
  fire_station: "Bomberos",
  townhall: "Ayuntamiento",
  courthouse: "Juzgado",
  public_building: "Edificio público",
  community_centre: "Centro cívico",
  arts_centre: "Centro cultural",
  conference_centre: "Palacio de congresos",
  events_venue: "Sala de eventos",
  exhibition_centre: "Recinto ferial",
  theatre: "Teatro",
  cinema: "Cine",
  casino: "Casino",
  place_of_worship: "Iglesia",
  monastery: "Convento",
  marketplace: "Mercado",
  fuel: "Gasolinera",
  car_wash: "Lavado de coches",
  car_rental: "Alquiler de coches",
  vehicle_inspection: "ITV",
  parking: "Aparcamiento",
  bus_station: "Estación de autobuses",
  ferry_terminal: "Terminal de barcos",
  prison: "Centro penitenciario",
  embassy: "Consulado",
  crematorium: "Tanatorio",
  funeral_hall: "Tanatorio",
  animal_shelter: "Protectora de animales",
  coworking_space: "Coworking",
  internet_cafe: "Locutorio",
  studio: "Estudio",
  dojo: "Gimnasio",
  gym: "Gimnasio",
  spa: "Spa",
  recycling: "Punto limpio",
};

const SHOP: Record<string, string> = {
  supermarket: "Supermercado",
  convenience: "Tienda de alimentación",
  greengrocer: "Frutería",
  butcher: "Carnicería",
  seafood: "Pescadería",
  bakery: "Panadería",
  pastry: "Pastelería",
  confectionery: "Tienda de golosinas",
  deli: "Charcutería",
  alcohol: "Bodega",
  wine: "Bodega",
  beverages: "Tienda de bebidas",
  health_food: "Herbolario",
  herbalist: "Herbolario",
  frozen_food: "Congelados",
  optician: "Óptica",
  hearing_aids: "Centro auditivo",
  medical_supply: "Ortopedia",
  chemist: "Droguería",
  cosmetics: "Perfumería",
  perfumery: "Perfumería",
  beauty: "Centro de estética",
  hairdresser: "Peluquería",
  massage: "Centro de masajes",
  tattoo: "Estudio de tatuajes",
  clothes: "Tienda de ropa",
  shoes: "Zapatería",
  bag: "Tienda de bolsos",
  jewelry: "Joyería",
  watches: "Relojería",
  fabric: "Tienda de telas",
  tailor: "Sastrería",
  sewing: "Mercería",
  baby_goods: "Tienda de bebés",
  toys: "Juguetería",
  sports: "Tienda de deportes",
  bicycle: "Tienda de bicicletas",
  outdoor: "Tienda de deportes",
  books: "Librería",
  stationery: "Papelería",
  newsagent: "Quiosco",
  kiosk: "Quiosco",
  lottery: "Lotería",
  tobacco: "Estanco",
  e_cigarette: "Tienda de vapeo",
  gift: "Tienda de regalos",
  variety_store: "Bazar",
  department_store: "Grandes almacenes",
  mall: "Centro comercial",
  wholesale: "Mayorista",
  electronics: "Tienda de electrónica",
  computer: "Tienda de informática",
  mobile_phone: "Tienda de móviles",
  hifi: "Tienda de sonido",
  appliance: "Electrodomésticos",
  furniture: "Tienda de muebles",
  kitchen: "Tienda de cocinas",
  bed: "Colchonería",
  interior_decoration: "Decoración",
  houseware: "Menaje del hogar",
  curtain: "Tienda de cortinas",
  lighting: "Tienda de iluminación",
  doityourself: "Bricolaje",
  hardware: "Ferretería",
  paint: "Tienda de pinturas",
  trade: "Almacén de materiales",
  building_materials: "Materiales de construcción",
  bathroom_furnishing: "Tienda de baños",
  tiles: "Tienda de azulejos",
  garden_centre: "Vivero",
  florist: "Floristería",
  pet: "Tienda de animales",
  pet_grooming: "Peluquería canina",
  agrarian: "Tienda agrícola",
  car: "Concesionario",
  car_repair: "Taller de coches",
  car_parts: "Recambios",
  tyres: "Neumáticos",
  motorcycle: "Tienda de motos",
  motorcycle_repair: "Taller de motos",
  laundry: "Lavandería",
  dry_cleaning: "Tintorería",
  copyshop: "Copistería",
  photo: "Tienda de fotografía",
  travel_agency: "Agencia de viajes",
  funeral_directors: "Funeraria",
  pawnbroker: "Compraventa",
  second_hand: "Segunda mano",
  charity: "Tienda solidaria",
  art: "Galería de arte",
  frame: "Tienda de marcos",
  music: "Tienda de música",
  musical_instrument: "Instrumentos musicales",
  games: "Tienda de juegos",
  video_games: "Tienda de videojuegos",
  party: "Artículos de fiesta",
  erotic: "Sex shop",
  storage_rental: "Trasteros",
  locksmith: "Cerrajería",
  ticket: "Venta de entradas",
  bookmaker: "Casa de apuestas",
  estate_agent: "Inmobiliaria",
  religion: "Artículos religiosos",
  cheese: "Quesería",
  coffee: "Tienda de café",
  tea: "Tienda de té",
  chocolate: "Chocolatería",
  nuts: "Frutos secos",
  spices: "Tienda de especias",
  farm: "Productos de la huerta",
};

const OFFICE: Record<string, string> = {
  government: "Oficina pública",
  administrative: "Oficina pública",
  lawyer: "Abogados",
  notary: "Notaría",
  accountant: "Asesoría",
  tax_advisor: "Asesoría",
  financial: "Asesoría",
  insurance: "Seguros",
  estate_agent: "Inmobiliaria",
  employment_agency: "Oficina de empleo",
  company: "Empresa",
  it: "Empresa",
  telecommunication: "Empresa",
  architect: "Estudio de arquitectura",
  association: "Asociación",
  ngo: "Asociación",
  political_party: "Sede de partido",
  union: "Sindicato",
  educational_institution: "Centro educativo",
  courier: "Mensajería",
  logistics: "Empresa de transporte",
  newspaper: "Periódico",
  travel_agent: "Agencia de viajes",
  coworking: "Coworking",
  diplomatic: "Consulado",
  physician: "Centro médico",
  therapist: "Consulta",
};

const TOURISM: Record<string, string> = {
  hotel: "Hotel",
  hostel: "Hostal",
  guest_house: "Hostal",
  motel: "Hotel",
  apartment: "Apartamentos turísticos",
  camp_site: "Camping",
  museum: "Museo",
  gallery: "Galería de arte",
  attraction: "Lugar de interés",
  theme_park: "Parque de atracciones",
  zoo: "Zoológico",
  aquarium: "Acuario",
};

const LEISURE: Record<string, string> = {
  sports_centre: "Centro deportivo",
  fitness_centre: "Gimnasio",
  sports_hall: "Pabellón deportivo",
  stadium: "Estadio",
  swimming_pool: "Piscina",
  water_park: "Parque acuático",
  park: "Parque",
  garden: "Jardín",
  playground: "Parque infantil",
  golf_course: "Campo de golf",
  marina: "Puerto deportivo",
  dance: "Escuela de baile",
  bowling_alley: "Bolera",
  amusement_arcade: "Salón de juegos",
  adult_gaming_centre: "Salón de juegos",
  horse_riding: "Centro hípico",
  track: "Pista deportiva",
  pitch: "Pista deportiva",
};

const PLACE: Record<string, string> = {
  suburb: "Barrio",
  quarter: "Barrio",
  neighbourhood: "Barrio",
  hamlet: "Aldea",
  isolated_dwelling: "Finca",
  farm: "Finca",
};

const BUILDING: Record<string, string> = {
  church: "Iglesia",
  chapel: "Capilla",
  cathedral: "Catedral",
  mosque: "Mezquita",
  hospital: "Hospital",
  school: "Colegio",
  university: "Universidad",
  college: "Centro de estudios",
  kindergarten: "Guardería",
  hotel: "Hotel",
  office: "Edificio de oficinas",
  commercial: "Edificio comercial",
  retail: "Edificio comercial",
  supermarket: "Supermercado",
  industrial: "Nave industrial",
  warehouse: "Nave industrial",
  train_station: "Estación",
  transportation: "Estación",
  stadium: "Estadio",
  sports_hall: "Pabellón deportivo",
  civic: "Edificio público",
  government: "Edificio público",
  public: "Edificio público",
  dormitory: "Residencia",
};

const CRAFT: Record<string, string> = {
  optician: "Óptica",
  carpenter: "Carpintería",
  electrician: "Electricista",
  plumber: "Fontanería",
  shoemaker: "Zapatero",
  tailor: "Sastrería",
  dressmaker: "Modista",
  key_cutter: "Cerrajería",
  locksmith: "Cerrajería",
  jeweller: "Joyería",
  watchmaker: "Relojería",
  photographer: "Fotógrafo",
  bakery: "Panadería",
  confectionery: "Pastelería",
  winery: "Bodega",
  brewery: "Cervecería",
  metal_construction: "Carpintería metálica",
  glaziery: "Cristalería",
  upholsterer: "Tapicería",
  printer: "Imprenta",
  hvac: "Climatización",
  painter: "Pintor",
  gardener: "Jardinería",
  caterer: "Catering",
  dental_technician: "Laboratorio dental",
};

const RELIGION: Record<string, string> = { muslim: "Mezquita", jewish: "Sinagoga", buddhist: "Templo", hindu: "Templo" };

/** Tipo de lugar según las etiquetas de OpenStreetMap, o null si no interesa para una ruta de reparto. */
export function categoryOf(tags: Map<string, string>): PlaceCategory | null {
  const shop = tags.get("shop");
  if (shop && shop !== "no" && shop !== "vacant") return { label: SHOP[shop] ?? "Tienda", weight: 5 };

  const amenity = tags.get("amenity");
  if (amenity && amenity in AMENITY) {
    if (amenity === "place_of_worship") return { label: RELIGION[tags.get("religion") ?? ""] ?? "Iglesia", weight: 5 };
    // Aparcamientos y puntos limpios: solo los que tienen nombre propio de verdad (el nombre ya se exige fuera).
    return { label: AMENITY[amenity], weight: amenity === "parking" ? 3 : 5 };
  }

  const healthcare = tags.get("healthcare");
  if (healthcare && healthcare !== "no") return { label: healthcare === "pharmacy" ? "Farmacia" : healthcare === "dentist" ? "Dentista" : "Centro sanitario", weight: 5 };

  const tourism = tags.get("tourism");
  if (tourism && tourism in TOURISM) return { label: TOURISM[tourism], weight: 5 };

  const office = tags.get("office");
  if (office && office !== "no" && office !== "vacant") return { label: OFFICE[office] ?? "Oficina", weight: 5 };

  const craft = tags.get("craft");
  if (craft && craft !== "no") return { label: CRAFT[craft] ?? "Taller", weight: 5 };

  const leisure = tags.get("leisure");
  if (leisure && leisure in LEISURE) return { label: LEISURE[leisure], weight: leisure === "pitch" || leisure === "track" ? 3 : 4 };

  const railway = tags.get("railway");
  if (railway === "station" || railway === "halt") return { label: tags.get("station") === "subway" ? "Estación de metro" : "Estación de tren", weight: 5 };
  if (railway === "tram_stop") return { label: "Parada de tranvía", weight: 4 };
  if (tags.get("aeroway") === "aerodrome") return { label: "Aeropuerto", weight: 5 };

  const historic = tags.get("historic");
  if (historic && ["monument", "castle", "palace", "church", "monastery", "building", "city_gate", "tower", "archaeological_site", "manor", "fort"].includes(historic))
    return { label: "Monumento", weight: 3 };

  const landuse = tags.get("landuse");
  if (landuse === "industrial") return { label: "Polígono industrial", weight: 3 };
  if (landuse === "retail" || landuse === "commercial") return { label: "Zona comercial", weight: 3 };
  if (landuse === "cemetery" || amenity === "grave_yard") return { label: "Cementerio", weight: 3 };

  const place = tags.get("place");
  if (place && place in PLACE) return { label: PLACE[place], weight: 2 };

  if (tags.get("residential") === "gated" || tags.get("landuse") === "residential") return tags.has("name") ? { label: "Urbanización", weight: 2 } : null;

  const building = tags.get("building");
  if (building && building !== "no") return { label: BUILDING[building] ?? "Edificio", weight: 1 };

  return null;
}
