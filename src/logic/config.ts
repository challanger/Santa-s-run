/** Every number that tunes the game. Times are milliseconds, distances are world pixels. */
export interface GameConfig {
  /** Share of each town's houses that get decorations, picked at random per game. */
  decoratedMin: number;
  decoratedMax: number;

  santaMaxSpeed: number;
  santaAcceleration: number;
  /** Fraction of speed kept after one second without input. */
  santaGlide: number;
  /** How far outside a building's walls Santa can still land on it. */
  landingMargin: number;
  deliveryMs: number;

  /** Largest gap between two buildings that still counts as "directly beside". */
  neighbourGap: number;
  /** How long lights stay on once Santa has left. */
  lightsOffMs: number;
  /** How long Santa can sit on an alarmed building before the police are sent. */
  alarmStayMs: number;

  /** Moving less than this far still counts as staying in one place. */
  loiterRadius: number;
  /** Staying in one place this long starts a street search. */
  searchAfterMs: number;
  /** The search lasts this long before the police know where Santa is. */
  foundAfterMs: number;
  /** How far from Santa the searching cars roam, in tiles. */
  searchRadiusTiles: number;

  policeRaceSpeed: number;
  policeSearchSpeed: number;
  /** Everyday driving, also on the way home after a chase. */
  policePatrolSpeed: number;
  /** How far from its marker on the map a patrolling car roams, in tiles. */
  patrolRadiusTiles: number;
  carsPerRaid: number;
  carsPerSearch: number;
  /** How close a police car must come before a snowman throws at it. */
  snowmanRange: number;
  /** Time between raising the arm and letting go. */
  snowmanWindUpMs: number;
  /** Rest between two throws. */
  snowmanRestMs: number;
  snowballFlightMs: number;
  /** A snowball landing this close to a car hits it. */
  snowballHitRadius: number;
  /** Birds leave each Christmas tree at random, between these two waits. */
  birdWaitMinMs: number;
  birdWaitMaxMs: number;
  /** Most birds that leave a tree together. */
  birdFlockMax: number;
  birdSpeed: number;
  /** How long a bird flies before it is out of sight. */
  birdFlightMs: number;
  /** If no car can reach a caught Santa (a broken map, say), the arrest happens anyway. */
  arrestFallbackMs: number;
}

export const DEFAULT_CONFIG: Readonly<GameConfig> = {
  decoratedMin: 0.6,
  decoratedMax: 0.8,

  santaMaxSpeed: 560,
  santaAcceleration: 1500,
  santaGlide: 0.02,
  landingMargin: 24,
  deliveryMs: 2000,

  neighbourGap: 96,
  lightsOffMs: 9000,
  alarmStayMs: 4000,

  loiterRadius: 170,
  searchAfterMs: 8000,
  foundAfterMs: 7000,
  searchRadiusTiles: 9,

  policeRaceSpeed: 720,
  policeSearchSpeed: 300,
  policePatrolSpeed: 80,
  patrolRadiusTiles: 12,
  carsPerRaid: 3,
  carsPerSearch: 3,
  snowmanRange: 280,
  snowmanWindUpMs: 350,
  snowmanRestMs: 1500,
  snowballFlightMs: 500,
  snowballHitRadius: 45,
  birdWaitMinMs: 2500,
  birdWaitMaxMs: 9000,
  birdFlockMax: 4,
  birdSpeed: 190,
  birdFlightMs: 6000,
  arrestFallbackMs: 12000,
};
