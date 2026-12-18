// The powers an AI Wish can turn into: a fixed whitelist shared by the game (src/ai/ai-layer.js) and the
// server (api/_lib/tasks.js). The model can only pick one of these keys plus a strength (1-3) and a duration;
// the game clamps both to the limits below and runs its own code for the effect. Nothing the model writes is executed.
export const WISH_FX = { storm:"monsoon clouds on rivals", turbo:"super speed and a short shield for you", giant:"your auto turns giant and rams hit much harder", bananas:"banana peels in front of rivals", mangoes:"homing mango missiles at rivals",
  heal:"repair some of your health", boxes:"every power-up box refills and you get a random power-up", freeze:"rivals' steering goes crazy for a few seconds", horn:"a mega horn blast that pushes nearby rivals away", swap:"you swap places with the leader",
  guard:"a protective shield around your auto for a few seconds" };

// Seconds each timed effect may last: [min, max]. Effects without a duration are instant.
export const WISH_LIMITS = { storm:[4,8], turbo:[3,7], giant:[4,10], bananas:[8,14], freeze:[1.5,3], guard:[2,6] };
export const WISH_COOLDOWN = 35; // seconds for the wish meter to refill; one wish per full meter

// Wishes the game refuses before asking any AI: unlimited, permanent or game-ending powers, score or lives
// changes, and attempts to run code.
const BLOCKED = /(infinite|unlimited|forever|permanent|god ?mode|always invincible|never die|immortal|instant(ly)? win|win (the|this) (game|match|level)|extra li(fe|ves)|more li(fe|ves)|max(imum)? score|add (\d+ )?(points|kills|knockouts|kos?|coins)|kill (everyone|all)|javascript|<script|eval\(|cheat|hack)/i;
export function blockedWish(text){ return BLOCKED.test(String(text || '')); }

export function clampWish(effect, strength, duration){
  const n = Number(strength), s = Math.max(1, Math.min(3, Math.round(Number.isFinite(n) ? n : 2)));
  const lim = WISH_LIMITS[effect];
  const d = lim ? Math.max(lim[0], Math.min(lim[1], Number(duration) || (lim[0] + (lim[1] - lim[0]) * (s - 1) / 2))) : 0;
  return { strength: s, duration: +d.toFixed(1) };
}
