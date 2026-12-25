// Apart from ladderRaces.ts, so that runGrowth.ts can read it without an import cycle.

/** How long a running race takes: your target time, otherwise six minutes a kilometre. */
export const plannedRaceMinutes = (race: { distanceKm?: number; targetMinutes?: number }): number => race.targetMinutes ?? (race.distanceKm ? Math.round(race.distanceKm * 6) : 60);
