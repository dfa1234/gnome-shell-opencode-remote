import {createSession, checkAll, lights} from './probe.js';
import {copilotCredits, creditsLabel} from './copilot.js';

const session = createSession();
const [result, credits] = await Promise.all([checkAll(session), copilotCredits(session, null, ARGV[0] ?? '')]);
print(JSON.stringify({...result, color: lights(result).openCode ? 'green' : 'red', copilot: creditsLabel(credits)}));
