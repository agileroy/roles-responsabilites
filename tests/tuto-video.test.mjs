import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

// Le bouton « Tuto vidéo » pointe vers une vidéo présente, avec son aperçu et ses sous-titres, et le script est chargé.
const SOURCES = ['site/index.html'];   // fichiers qui contiennent le bouton
const PAGE = 'site/index.html';       // page qui charge le script

test('le tuto vidéo a sa vidéo, son aperçu et ses sous-titres', () => {
  const text = SOURCES.map((f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')).join('\n');
  const m = text.match(/data-tuto="([^"]+)"/);
  assert.ok(m, 'bouton du tuto présent');
  for (const ext of ['mp4', 'jpg', 'vtt']) assert.ok(existsSync(new URL(`../site/${m[1]}.${ext}`, import.meta.url)), ext);
  assert.match(readFileSync(new URL(`../${PAGE}`, import.meta.url), 'utf8'), /tuto-video\.js/);
});
