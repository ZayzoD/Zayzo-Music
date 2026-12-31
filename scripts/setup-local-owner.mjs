import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

const file = resolve('.env.local');
const rl = readline.createInterface({ input, output });
const randomPath = `__vault_${randomBytes(5).toString('hex')}_owner__`;
const randomPin = randomBytes(12).toString('base64url');

try {
  console.log('\nZAYZO MUSIC — LOCAL OWNER CONSOLE SETUP');
  console.log('This creates a development-only gate. It is NOT a secure public account.\n');
  const pathAnswer = (await rl.question(`Secret local route [${randomPath}]: `)).trim();
  const pinAnswer = (await rl.question(`Local owner key [generated automatically]: `)).trim();
  const route = (pathAnswer || randomPath).replace(/^\/+|\/+$/g, '').replace(/[^a-zA-Z0-9_-]/g, '');
  const pin = pinAnswer || randomPin;
  if (route.length < 10) throw new Error('The route must contain at least 10 letters/numbers.');
  if (!/^[A-Za-z0-9_-]{12,128}$/.test(pin)) throw new Error('The owner key must be 12–128 characters using only letters, numbers, _ or -.');

  let current = existsSync(file) ? readFileSync(file, 'utf8') : '';
  const values = {
    ZAYZO_LOCAL_OWNER_PATH: route,
    ZAYZO_LOCAL_OWNER_PIN: pin
  };
  for (const [key, value] of Object.entries(values)) {
    const line = `${key}=${value}`;
    const pattern = new RegExp(`^${key}=.*$`, 'm');
    current = pattern.test(current) ? current.replace(pattern, line) : `${current}${current && !current.endsWith('\n') ? '\n' : ''}${line}\n`;
  }
  writeFileSync(file, current, 'utf8');
  console.log('\nSaved to .env.local (this file is git-ignored).');
  console.log(`Local route: http://127.0.0.1:5173/${route}/`);
  console.log(`Local key:   ${pin}`);
  console.log('\nRestart the dev server after setup. Run this command again to rotate the route/key.');
  console.log('The key is checked by the local Vite server and is not embedded in browser JavaScript. The console is not included in production builds.\n');
} finally {
  rl.close();
}
