// The shapes every reader of the weather uses. No answer of a provider comes past its adapter, so a source can be
// replaced without touching the engine or a screen.

/** A name and coordinates rounded to two decimals, about a kilometre. */
export interface WeatherPlace {
  name: string;
  lat: number;
  lon: number;
}

/** One hour of the forecast. */
export interface WeatherHour {
  /** 'YYYY-MM-DDTHH:00', local time of the place. */
  time: string;
  tempC: number;
  feelsC: number;
  /** Rain, snow and showers of that hour, in mm of water. */
  precipMm: number;
  /** Chance of precipitation, 0 to 100. */
  precipProb?: number;
  windKmh: number;
  gustKmh: number;
  /** WMO weather code. */
  code: number;
  /** Absent in an older cached forecast. */
  uvIndex?: number;
  /** Dew point in degrees Celsius and relative humidity in percent; absent in an older cached forecast. */
  dewPointC?: number;
  humidityPct?: number;
  /** Where the wind comes from, in degrees: 0 is north, 90 is east. Absent in an older cached forecast. */
  windDirDeg?: number;
}

/** Local time of the place: 'YYYY-MM-DDTHH:MM'. */
export interface WeatherDay {
  date: string;
  sunrise: string;
  sunset: string;
}

export interface WeatherForecast {
  /** ISO time of the fetch. */
  fetchedAt: string;
  place: WeatherPlace;
  hours: WeatherHour[];
  days: WeatherDay[];
  /** Metres above sea level as the provider sends it; absent in an older cache or when it gave none. */
  elevationM?: number;
}
