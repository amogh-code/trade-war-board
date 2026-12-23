import fs from 'node:fs'; import zlib from 'node:zlib'; import { readWorld } from '../js/engine.js';
export function load(year) { const b = zlib.gunzipSync(fs.readFileSync(new URL(`../data/world-${year}.bin.gz`, import.meta.url))); return readWorld(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
export const tariffs = JSON.parse(fs.readFileSync(new URL('../data/tariffs.json', import.meta.url)));
export const sum = a => a.reduce((x, y) => x + y, 0);
