// Prints every spoken line as JSON, for make_voices.py
import { allLines } from '../src/data/voices.js';
import { HEROES } from '../src/data/story.js';
console.log(JSON.stringify(allLines(HEROES)));
