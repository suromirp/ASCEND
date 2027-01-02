// The open data behind Trainingsplekken: about 2,050 places and 2,448 towns in the whole of the Netherlands, made by
// scripts/training-places/. A chunk of its own, so nothing loads until a screen needs it; the service worker keeps it,
// so it works offline. No place leaves the phone. Map data © OpenStreetMap contributors (ODbL), heights from AHN (CC0).

export interface OpenPlacesFile { towns: string[]; stations: string[]; places: OpenPlaceRow[] }
/**
 * kind (0 climb, 1 stairs, 2 track, 3 nature), name, 1 when the name is that of the area, town, lat and lon times
 * 10,000, gain in metres (nature: hectares), length in metres (nature: km of paths), top in metres, surface (climb: 1
 * paved, 2 unpaved) or steps (stairs), lit, station, km to it times 10, parking within 500 m.
 */
type OpenPlaceRow = [number, string, number, number, number, number, number, number, number, number, number, number, number, number];
/** Name, 0 city, 1 town or 2 village, lat and lon times 100. */
type OpenHomeRow = [string, number, number, number];
export interface OpenHomesFile { homes: OpenHomeRow[] }
/**
 * How much the ground differs within 1,500 m, for points about 500 m apart; the first row lies in the north. A letter
 * is 5 m (A below 5), a dot is not known, a number before it repeats it.
 */
export interface GroundReliefFile { west: number; north: number; dLon: number; dLat: number; rows: string[] }

/** One way up: lat and lon of its foot times 100,000, its length and its climb in metres. */
type OpenWayUp = [number, number, number, number];
/** A hill: lat and lon of its top times 100,000, and one to three ways up, the climb of Trainingsplekken first. */
export type OpenHillRow = [number, number, OpenWayUp[]];
export interface OpenHillsFile { hills: OpenHillRow[] }

export const loadOpenPlaces = async (): Promise<OpenPlacesFile> => (await import('./places.json')).default as unknown as OpenPlacesFile;
export const loadOpenHomes = async (): Promise<OpenHomesFile> => (await import('./homes.json')).default as unknown as OpenHomesFile;
export const loadOpenHills = async (): Promise<OpenHillsFile> => (await import('./hills.json')).default as unknown as OpenHillsFile;
export const loadGroundRelief = async (): Promise<GroundReliefFile> => (await import('./relief.json')).default;
