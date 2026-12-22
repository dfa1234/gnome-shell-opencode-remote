// Runs one check from a terminal: gjs -m check.js
import {createSession, probe} from './probe.js';

print(await probe(createSession()));
