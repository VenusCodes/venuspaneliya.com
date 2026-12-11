/*
  Decrypts private/research.bundle into dist/research/ during the build.
  Runs only on Netlify (NETLIFY=true), where the edge function
  netlify/edge-functions/research-gate.js protects /research/ with a password.
  On any other host, or without RESEARCH_CHAVI, the research pages are left out,
  so they are never served unprotected.
*/
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

export function buildResearch(ROOT, DIST) {
  const bundle = path.join(ROOT, 'private', 'research.bundle');
  const hex = process.env.RESEARCH_CHAVI || '';
  if (!fs.existsSync(bundle)) return console.log('research: no bundle, skipped');
  if (process.env.NETLIFY !== 'true' && process.env.RESEARCH_LOCAL !== 'true') return console.log('research: not on Netlify, skipped (the password gate only runs there)');
  if (!/^[0-9a-f]{64}$/i.test(hex)) return console.log('research: RESEARCH_CHAVI not set, skipped');
  const buf = fs.readFileSync(bundle);
  if (buf.subarray(0, 4).toString() !== 'VPR1') throw new Error('research: unknown bundle format');
  const d = crypto.createDecipheriv('aes-256-gcm', Buffer.from(hex, 'hex'), buf.subarray(4, 16));
  d.setAuthTag(buf.subarray(16, 32));
  const tgz = Buffer.concat([d.update(buf.subarray(32)), d.final()]);
  const tmp = path.join(os.tmpdir(), `research-${process.pid}.tar.gz`);
  fs.writeFileSync(tmp, tgz);
  const out = path.join(DIST, 'research');
  fs.mkdirSync(out, { recursive: true });
  execFileSync('tar', ['-xzf', tmp, '-C', out]);
  fs.rmSync(tmp);
  console.log(`research: ${fs.readdirSync(out).length} entries written to dist/research/`);
}
