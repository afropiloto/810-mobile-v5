// Fails the build if an always-open connection is added back. Streams keep a
// Vercel instance billed for as long as they are open and got the team paused.
import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';

const banned = /text\/event-stream['"]\s*,|'Content-Type':\s*'text\/event-stream|new EventSource\(|new WebSocket\(/;
const bad = [];

function walk(dir) {
  let entries = [];
  try {
    entries = readdirSync(dir, {withFileTypes: true});
  } catch {
    return;
  }
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (/\.(tsx?|jsx?)$/.test(entry.name) && banned.test(readFileSync(path, 'utf8')))
      bad.push(path);
  }
}

['app', 'components', 'hooks', 'lib', 'src'].forEach(walk);

if (bad.length) {
  console.error(`Always-open connections are not allowed (poll instead):\n${bad.join('\n')}`);
  process.exit(1);
}
