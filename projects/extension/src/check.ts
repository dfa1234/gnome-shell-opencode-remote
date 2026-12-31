// Runs one check from a terminal: gjs -m dist/extension/check.js [github-account]
import {readCredits} from './copilot/github.js';
import {lights} from './remote/status.js';
import {creditsText} from './menu/texts.js';
import {readRemoteStatus} from './remote/read-status.js';
import {createHttpSession} from './shared/http.js';

const session = createHttpSession();
const [status, credits] = await Promise.all([
  readRemoteStatus(session, null),
  readCredits(session, ARGV[0] ?? '', null),
]);
print(
  JSON.stringify({
    ...status,
    color: lights(status).openCode ? 'green' : 'red',
    copilot: creditsText(credits),
  }),
);
