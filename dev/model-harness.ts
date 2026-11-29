// Dev-only: exposes the model so it can be run against a demo file in the browser.
import { GameModel } from '../src/game/model';
import { parseDemo } from '../src/protocol';
import { roundRule, nextRoundRule } from '../src/game/economy';
(globalThis as any).M1Harness = { GameModel, parseDemo, roundRule, nextRoundRule };
