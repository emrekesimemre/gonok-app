import { existsSync } from 'node:fs';
import { join } from 'node:path';
export function getLogo() { for (const name of ['logo.png','logo.jpg','logo.jpeg']) if (existsSync(join(process.cwd(),'public',name))) return '/'+name; return null; }
