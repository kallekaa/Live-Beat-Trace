import { seededRandom } from "./utils.js";
import { loadSessions, loadActivePlayerId, loadJSON, saveJSON } from "./storage.js";

const CHALLENGE_TEMPLATES = [
  { title: "Precision Shot", make: (rng) => ({ description: `Score ${pick(rng, [80, 85, 90])}+ on Standard difficulty`, conditions: { minScore: pick(rng, [80, 85, 90]), difficulty: "standard" }, xpReward: 150 }) },
  { title: "Hard Hitter", make: (rng) => ({ description: `Score ${pick(rng, [75, 80, 85])}+ on Hard difficulty`, conditions: { minScore: pick(rng, [75, 80, 85]), difficulty: "hard" }, xpReward: 200 }) },
  { title: "Expert Trial", make: (rng) => ({ description: `Score ${pick(rng, [60, 70, 75])}+ on Expert difficulty`, conditions: { minScore: pick(rng, [60, 70, 75]), difficulty: "expert" }, xpReward: 300 }) },
  { title: "Speed Demon", make: (rng) => ({ description: `Score 80+ at ${pick(rng, [140, 160, 180])}+ BPM`, conditions: { minScore: 80, minBPM: pick(rng, [140, 160, 180]) }, xpReward: 200 }) },
  { title: "Streak Master", make: (rng) => ({ description: `Get a streak of ${pick(rng, [8, 12, 15])}+ in any session`, conditions: { minStreak: pick(rng, [8, 12, 15]) }, xpReward: 175 }) },
  { title: "Clean Run", make: (rng) => ({ description: "Complete a session with 0 stray hits", conditions: { maxStrayHits: 0, minScore: 50 }, xpReward: 150 }) },
  { title: "Odd Meter", make: (rng) => ({ description: `Score ${pick(rng, [70, 75, 80])}+ in an odd time signature`, conditions: { minScore: pick(rng, [70, 75, 80]), oddMeter: true }, xpReward: 200 }) },
  { title: "Explorer", make: (rng) => ({ description: `Complete a session in ${pick(rng, ["pattern", "phrase"])} mode`, conditions: { mode: pick(rng, ["pattern", "phrase"]) }, xpReward: 100 }) },
];

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

function generateChallenge(type, dateKey) {
  const rng = seededRandom(`${type}_${dateKey}`);
  const template = CHALLENGE_TEMPLATES[Math.floor(rng() * CHALLENGE_TEMPLATES.length)];
  const details = template.make(rng);

  return {
    id: `${type}_${dateKey}`,
    type,
    dateKey,
    title: template.title,
    ...details
  };
}

export function getDailyChallenge() {
  const dateKey = new Date().toISOString().slice(0, 10);
  return generateChallenge("daily", dateKey);
}

export function getWeeklyChallenge() {
  const d = new Date();
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(d);
  monday.setDate(diff);
  const dateKey = monday.toISOString().slice(0, 10);
  return generateChallenge("weekly", dateKey);
}

export function checkChallengeCompletion(challenge, sessionRecord) {
  const c = challenge.conditions;
  if (c.minScore && sessionRecord.score < c.minScore) return false;
  if (c.difficulty && sessionRecord.difficulty !== c.difficulty) return false;
  if (c.minBPM && sessionRecord.bpm < c.minBPM) return false;
  if (c.minStreak && sessionRecord.bestStreak < c.minStreak) return false;
  if (c.maxStrayHits !== undefined && sessionRecord.strayHits > c.maxStrayHits) return false;
  if (c.mode && sessionRecord.mode !== c.mode) return false;
  if (c.oddMeter) {
    const oddMeters = ["5/4", "7/4", "5/8", "7/8"];
    if (!oddMeters.includes(sessionRecord.timeSignature)) return false;
  }
  return true;
}

export function getCompletedChallenges(playerId) {
  return loadJSON(`lbt_challenges_${playerId}`, []);
}

export function markChallengeCompleted(playerId, challengeId) {
  const completed = getCompletedChallenges(playerId);
  if (!completed.includes(challengeId)) {
    completed.push(challengeId);
    saveJSON(`lbt_challenges_${playerId}`, completed);
  }
}

export function isChallengeCompleted(playerId, challengeId) {
  return getCompletedChallenges(playerId).includes(challengeId);
}
