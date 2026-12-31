'use strict';
/* 묶어 둔 dist/worker.js를 실제 Workers 런타임에서 켠다. D1, R2, Durable Object도 dir 폴더에 진짜로 만든다. */
const fs = require('node:fs'),
  path = require('node:path'),
  { Miniflare, convertV4MiniflareOptions } = require('miniflare'),
  { wrap } = require('../db'),
  root = path.join(__dirname, '..'),
  SETUP_KEY = 'test-key';
async function start(dir) {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      resourcePersistencePath: dir,
      workers: [
        {
          name: 'note',
          modules: true,
          modulesRoot: path.join(root, 'dist'),
          scriptPath: path.join(root, 'dist/worker.js'),
          compatibilityDate: '2026-12-17',
          compatibilityFlags: ['nodejs_compat'],
          bindings: { SETUP_KEY },
          d1Databases: ['DB'],
          r2Buckets: ['FILES'],
          durableObjects: { NOTE: { className: 'Note', useSQLite: true } },
          serviceBindings: {
            ASSETS: q => new Response(fs.readFileSync(path.join(root, 'public', new URL(q.url).pathname))),
          },
        },
      ],
    }),
  );
  const url = await mf.ready,
    d1 = await mf.getD1Database('DB'),
    db = wrap(d1);
  if (!(await db.get("SELECT 1 AS x FROM sqlite_master WHERE name = 'users'")))
    for (const f of fs.readdirSync(path.join(root, 'migrations')).sort())
      await db.batch(
        fs
          .readFileSync(path.join(root, 'migrations', f), 'utf8')
          .replace(/--.*$/gm, '')
          .split(';')
          .filter(x => x.trim())
          .map(x => [x]),
      );
  const ns = await mf.getDurableObjectNamespace('NOTE');
  return {
    base: url.origin,
    db,
    files: await mf.getR2Bucket('FILES'),
    tick: now => ns.get(ns.idFromName('main')).tick(now),
    close: () => mf.dispose(),
  };
}
module.exports = { start, SETUP_KEY };
