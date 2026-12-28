import {createSession, checkAll, lights} from './probe.js';

const result = await checkAll(createSession());
print(JSON.stringify({...result, color: lights(result).openCode ? 'green' : 'red'}));
