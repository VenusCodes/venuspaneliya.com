/*
  Packs research/ (plain files, never committed) into private/research.bundle,
  encrypted with AES-256-GCM. Only the encrypted bundle goes into the public repo.

  Usage:  RESEARCH_CHAVI=<64 hex chars> npm run research:pack
  The build decrypts it into dist/research/ on Netlify, where the edge function
  netlify/edge-functions/research-gate.js asks for the password.
*/
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import os from 'node:os';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SRC = path.join(ROOT, 'research');
const OUT = path.join(ROOT, 'private', 'research.bundle');
const hex = process.env.RESEARCH_CHAVI || '';
if (!/^[0-9a-f]{64}$/i.test(hex)) { console.error('Set RESEARCH_CHAVI to 64 hex characters (32 bytes).'); process.exit(1); }
if (!fs.existsSync(path.join(SRC, 'index.html'))) { console.error('research/index.html not found.'); process.exit(1); }

const tmp = path.join(os.tmpdir(), `research-${process.pid}.tar.gz`);
execFileSync('tar', ['-czf', tmp, '-C', SRC, '.']);
const iv = crypto.randomBytes(12);
const c = crypto.createCipheriv('aes-256-gcm', Buffer.from(hex, 'hex'), iv);
const body = Buffer.concat([c.update(fs.readFileSync(tmp)), c.final()]);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, Buffer.concat([Buffer.from('VPR1'), iv, c.getAuthTag(), body]));
fs.rmSync(tmp);
console.log(`Wrote ${path.relative(ROOT, OUT)} (${(fs.statSync(OUT).size / 1048576).toFixed(1)} MB)`);
