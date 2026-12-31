'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  { graphData } = require('../public/js/graph.js');
const pages = [
  { id: 'a', links: ['b', 'a', 'hidden'] },
  { id: 'b', links: ['a', 'c'] },
  { id: 'c', links: [] },
  { id: 'db', links: [], def: { props: [{ id: 'r', type: 'relation' }] } },
  { id: 'row', parent: 'db', links: [], props: { r: ['c'] } },
  { id: 'alone', links: [] },
];
const ids = o =>
  graphData(pages, o)
    .nodes.map(n => n.id)
    .sort()
    .join();
test('그래프: 점과 선', () => {
  const d = graphData(pages);
  // 서로 건 연결은 한 번만, 못 보는 페이지는 뺀다
  assert.deepEqual(d.edges.map(e => [e.a, e.b].sort().join('')).sort(), ['ab', 'bc', 'crow']);
  assert.equal(ids(), 'a,b,c,row');
  assert.equal(ids({ lone: true }), 'a,alone,b,c,db,row');
  assert.equal(ids({ center: 'a' }), 'a,b');
  assert.equal(ids({ center: 'a', depth: 3 }), 'a,b,c,row');
  assert.equal(ids({ center: 'row', tree: true }), 'c,db,row');
  assert.equal(ids({ center: 'alone' }), 'alone');
  assert.equal(ids({ center: 'zzz' }), '');
  assert.equal(graphData(pages, { max: 2 }).cut, 2);
});
