# Two-button batting: on hold

Agreed design, parked on 2026-12-14. Pick it up from here.

## The design
- **Two buttons:** Leg side (A / ←) and Off side (D / →). The press is the swing.
- **Timing sets the angle on that side:** early goes straighter, perfect goes in front of square, late goes behind square.
- **Loft switch:** off for ground shots, on for aerial shots.
- **Camera:** at release you see the whole field (fielder reach shading, so you can pick a gap). As the ball comes down the camera eases in on the batter and reaches the close-up about 0.25 s before contact. Edge labels show each side's on-time direction and whether it's a gap or a fielder. After the shot it pulls back out to follow the ball. Reduced motion: cut instead of zoom.
- **Hitting ring:** a fixed ring where you meet the ball, and an outer ring that shrinks onto it. When they meet, the ring glows green, thickens and gets a white outline (colour-blind safe). On Hard, the outer ring is off.
- **Contact (owner's favourite view, `option-two-button.png` frame 2):** the close-up with the swing arc, the burst on the bat and the ball leaving on its line. The call is MIDDLED / Good contact / Thick edge / Mistimed / Missed, with the shot name and speed off the bat. A short vibration on phones.
- **After the shot:** an early–late bar ("40 ms late").
- **Timing meter:** open question for the owner. Ring only (recommended, meter in Settings) or ring + meter.
- Timing is judged against the ball's real arrival, never the screen, so the zoom doesn't change difficulty or replays.

## Estimate: 5–7 hours
| Part | Time |
|---|---|
| Engine: side + timing → angle, Loft, contact grades, replay format | 1–1.5 h |
| Rebalance with `tests/sim.mjs` until every rule passes | 1 h |
| Camera zoom, close-up and pull-back | 1–1.5 h |
| Ring, contact call, timing bar | 1 h |
| Controls, nets tutorial, Settings meter option | 0.5–1 h |
| Device testing, Worker redeploy, version bump, push, artifact | 1 h |

**Side effect:** the engine change alters replays, so the Worker must be redeployed and old leaderboard entries reset.

## Mock-ups
Open the HTML files with the game served on port 8765 (they load `css/style.css` from it).
- `option-two-button.png`: the two buttons, early/perfect/late rays, the contact close-up.
- `option-ring.png`: the hitting ring and the early–late bar after the shot.
- `option-zoom.png`: the zoom from the whole field to the close-up.
