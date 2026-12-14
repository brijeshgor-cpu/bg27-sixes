// Turns an outcome into a short, honest reason: what you did well, what cost you, and the lesson.
import { MISS_T } from './timing.js';

const TIP = {
  Y: 'Yorkers: play Controlled, straight, and take the single.',
  S: 'Short ball: pull it to the leg side or cut it square.',
  B: 'Bouncer: hook it fine, or let it go.',
  F: 'A full ball is the one to loft.',
  FT: 'Full toss: hit it hard.',
  G: 'Good length is hard to loft: play Attacking into a gap.',
};
const pct = (x) => (x == null ? null : Math.round(x * 100));

export function explain(r) {
  const s = { timing: pct(r.tq), shot: pct(r.suit), line: pct(r.fit) };
  const f = r.fielder >= 0 && r.field ? r.field.fielders[r.fielder] : null;
  const fname = f ? (f.keeper ? 'the keeper' : f.name.toLowerCase()) : 'a fielder';
  const late = r.t > 0;
  const tip = r.eff ? TIP[r.eff] : null;
  const poorShot = r.suit != null && r.suit < 0.55, poorLine = r.fit != null && r.fit < 0.7, poorTime = r.tq != null && r.tq < 0.6;
  const fooled = r.del && r.del.dec >= 0.3 && !poorTime;
  const beaten = fooled ? (r.del.type === 'slower' ? 'Done by the slower ball: watch for the longer run-up.' : `Deceived by the ${r.del.name.toLowerCase()}.`) : 'Beaten by the movement.';
  let text, tone = 'info';

  if (r.kind === 'wide') return { s, text: 'Too wide to reach: a free run, bowled again.', tone };
  if (r.err == null) {
    text = r.wicket || r.saved ? 'You left a ball that was hitting the stumps.' : 'Left alone, and it missed the stumps.';
    return { s, text, tone: r.wicket ? 'bad' : 'info' };
  }
  if (Math.abs(r.t) > MISS_T) return { s, text: late ? 'Far too late: the ball was past you.' : 'Far too early: wait for the ball.', tone: 'bad' };

  if (r.wicket || r.saved) {
    tone = 'bad';
    if (r.how === 'caught' && r.boundaryCatch) text = `Well struck, but taken on the rope by ${fname}: aim between the deep fielders.`;
    else if (r.how === 'caught' && r.skier) text = 'Mistimed and skied it.';
    else if (r.how === 'caught' && r.edge) text = `The movement found the edge; ${fname} took it.`;
    else if (r.how === 'caught') text = poorShot ? `Caught by ${fname}. ${tip}` : poorTime ? `Not timed, and it went straight to ${fname}.` : `Clean hit, straight to ${fname}: pick a gap.`;
    else if (r.how === 'stumped') text = 'Beaten coming at a spinner, with the keeper up to the stumps.';
    else text = poorShot ? `Wrong shot for the ball. ${tip}` : poorLine ? 'Hitting across the line to a straight ball.' : poorTime ? `Beaten by the pace: you were ${late ? 'late' : 'early'}.` : beaten;
    return { s, text, tone };
  }
  if (r.kind === 'six') return { s, text: r.dropped ? `Dropped over the rope by ${fname}: lucky.` : r.Q > 0.8 ? 'Middled it.' : 'Not your cleanest, but it carried.', tone: 'good' };
  if (r.kind === 'four') return { s, text: r.misfield ? 'Misfield: the ball beat the fielder.' : r.intent === 'lofted' ? 'Cleared the infield but not the rope: it rolled away for four.' : 'Found the gap.', tone: 'good' };
  if (r.dropped) return { s, text: `Dropped by ${fname}: you got away with one.`, tone: 'warn' };
  if (!r.contact) return { s, text: poorShot ? `Played and missed. ${tip}` : poorTime ? `Played and missed: ${late ? 'late' : 'early'} on it.` : beaten, tone: 'warn' };
  if (poorShot) return { s, text: tip, tone: 'warn' };
  if (poorLine) return { s, text: 'Hitting against the line cost you power and control.', tone: 'warn' };
  if (poorTime) return { s, text: `Timing was ${late ? 'late' : 'early'}, so it lacked power.`, tone: 'warn' };
  if (f && r.runs < 4) return { s, text: `Good shot, cut off by ${fname}: the gap was elsewhere.`, tone: 'info' };
  return { s, text: 'Placed for runs.', tone: 'info' };
}
