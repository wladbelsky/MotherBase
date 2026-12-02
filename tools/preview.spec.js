// Review sheets, 1280x720 each, into test-results/<name>.jpg. Run in Docker:
//   powershell -ExecutionPolicy Bypass -File tools/test.ps1 -c tools/preview.config.js [-g "screens night"]
//   -g screens: the starting platform at several hours and angles; -g base: every module on a grid at each level;
//   -g row: each module at its three levels side by side (level 1 on the left)
// (SwiftShader on the WebGL 2 backend: the look of a real GPU is close.)
const fs = require('fs');
const { test } = require('../tests/support/harness');

test.setTimeout(5 * 60 * 1000);
const KEYS = ['command', 'rig', 'refinery', 'storage', 'helipad', 'quarters', 'workshop', 'comms', 'medbay', 'defence', 'dock'];
const SHOTS = {
  'screens day': '?hour=13', 'screens day-close': '?hour=11&zoom=210&az=120', 'screens morning': '?hour=7.4&az=200',
  'screens flare': '?hour=12&az=300&zoom=190', 'screens gates': '?hour=13&base=row:quarters&lvl=2&az=150&zoom=210',
  'screens site': '?hour=14&base=one:site&zoom=170&az=120',
  'screens night': '?hour=23.5&zoom=120', 'screens night-close': '?hour=1&zoom=210&az=300',
  'base 1': '?hour=12&base=demo&lvl=1', 'base 2': '?hour=15&base=demo&lvl=2&az=45', 'base 3': '?hour=10&base=demo&lvl=3',
  'weather storm': '?hour=14&weather=storm&zoom=120', 'weather storm base': '?hour=11&base=demo&lvl=2&weather=storm&az=100',
  'weather storm night': '?hour=23&base=one:dock&lvl=3&weather=storm&az=70', 'weather rain': '?hour=16&weather=rain&base=row:rig',
  'weather fog': '?hour=9&weather=fog&base=demo&lvl=1', 'weather overcast': '?hour=13&weather=overcast',
  'base 3 night':'?hour=23&base=demo&lvl=3&az=225', 'base 3 back': '?hour=14&base=demo&lvl=3&az=315'
};
for (const k of KEYS) SHOTS['row ' + k] = `?hour=${k === 'dock' ? 11 : 12.5}&base=row:${k}&zoom=118&az=${k === 'dock' ? 100 : 118}`;
for (const [name, query] of Object.entries(SHOTS)) test(name, async ({ wp }) => {
  await wp.boot({ query });
  await wp.sim(8);
  fs.mkdirSync('test-results', { recursive: true });
  await wp.shot(`test-results/${name.replace(/ /g, '-')}.jpg`);
});
