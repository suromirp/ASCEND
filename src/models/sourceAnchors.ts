// What a source itself holds as heart rate anchors for running. Kept on this device and not in a backup.

export interface SourceHeartAnchors {
  /** The id of the adapter, such as "intervals.icu". */
  source: string;
  /** Threshold and maximum heart rate for running as the source has them now. */
  lthr?: number;
  maxHr?: number;
  /** ISO time of the last read that succeeded. */
  readAt?: string;
  /** ISO time of the last attempt, successful or not; it limits how often the app tries. */
  triedAt?: string;
  /** The last attempt failed, so what is here can be older. */
  failed?: boolean;
}
