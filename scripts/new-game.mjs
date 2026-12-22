// npm run new <name> [3d|2d|novel]
import { cpSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)), [name, kind = '3d'] = process.argv.slice(2), kinds = readdirSync(`${root}templates`);
const stop = (m) => { console.error(m); process.exit(1); };
if (!name) stop(`Usage: npm run new <name> [${kinds.join('|')}]`);
if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) stop('Use lowercase letters, numbers and dashes for the name, for example "sky-pirates".');
if (!kinds.includes(kind)) stop(`There is no "${kind}" template. Choose ${kinds.join(', ')}.`);
const dir = `${root}games/${name}`; if (existsSync(dir)) stop(`games/${name} already exists.`);
const title = name.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
cpSync(`${root}templates/${kind}`, dir, { recursive: true });
writeFileSync(`${dir}/main.ts`, readFileSync(`${dir}/main.ts`, 'utf8').replaceAll('__ID__', name));
writeFileSync(`${dir}/game.json`, `${JSON.stringify({ title, kind: { '3d': '3D game', '2d': '2D game', novel: 'Visual novel' }[kind] ?? kind, description: 'A new game.', color: '#7ad7ff' }, null, 2)}\n`);
writeFileSync(`${dir}/index.html`, `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n<link rel="icon" href="data:,">\n<title>${title}</title>\n</head>\n<body><script type="module" src="./main.ts"></script></body>\n</html>\n`);
console.log(`Created games/${name}. Run "npm run dev" and open /games/${name}/`);
