import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const configPath=fileURLToPath(new URL('../dist/server/wrangler.json',import.meta.url));
const config=JSON.parse(readFileSync(configPath,'utf8'));
const enabled=process.env.P1_OPEN_CABINETS==='1'?'1':'';
config.vars={...(config.vars&&typeof config.vars==='object'?config.vars:{}),P1_OPEN_CABINETS:enabled};
writeFileSync(configPath,JSON.stringify(config));
console.log(enabled?'P1_OPEN_CABINETS=1 applied to dist/server/wrangler.json':'P1_OPEN_CABINETS cleared in dist/server/wrangler.json');
