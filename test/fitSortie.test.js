'use strict';
// Ce que la bibliothèque FIT doit rendre au pipeline, valeur par valeur :
// tracé, temps, fréquence cardiaque, altitude (#1137). Les encodeurs des
// autres tests n'écrivent pas de fréquence cardiaque.
const { test } = require('node:test');
const assert = require('node:assert');
const { parseFit } = require('../pipeline/importTrack');

function crc16(buf) {
  let c = 0;
  for (const octet of buf) {
    c ^= octet;
    for (let i = 0; i < 8; i++) c = c & 1 ? (c >>> 1) ^ 0xa001 : c >>> 1;
  }
  return c;
}

/** Messages `record` : temps, lat, lon, altitude, fréquence cardiaque. */
function fit(records) {
  const champs = [[253, 4, 0x86], [0, 4, 0x85], [1, 4, 0x85], [2, 2, 0x84], [3, 1, 0x02]];
  const def = Buffer.from([0x40, 0, 0, 20, 0, champs.length, ...champs.flat()]);
  const data = Buffer.concat([def, ...records.map((r) => {
    const b = Buffer.alloc(16);
    b.writeUInt32LE(r.t, 1);
    b.writeInt32LE(r.lat, 5);
    b.writeInt32LE(r.lon, 9);
    b.writeUInt16LE(r.alt, 13);
    b.writeUInt8(r.hr, 15);
    return b;
  })]);
  const h = Buffer.alloc(14);
  h.set([14, 0x20]);
  h.writeUInt16LE(2140, 2);
  h.writeUInt32LE(data.length, 4);
  h.write('.FIT', 8);
  h.writeUInt16LE(crc16(h.subarray(0, 12)), 12);
  const corps = Buffer.concat([h, data]);
  const fin = Buffer.alloc(2);
  fin.writeUInt16LE(crc16(corps));
  return Buffer.concat([corps, fin]);
}

const degres = (d) => Math.round((d * 2 ** 31) / 180);

test('FIT : tracé, temps, fréquence cardiaque et altitude exacts', async () => {
  const t = 1_100_000_000; // secondes depuis le 31/12/1989
  const base = { lat: degres(43), lon: degres(-0.5), alt: (300 + 500) * 5 };
  const points = await parseFit(fit([
    { ...base, t, hr: 142 },
    { ...base, t: t + 5, hr: 0xff, alt: 0xffff }, // FC et altitude absentes
    { ...base, t: t + 10, hr: 150, lat: 0x7fffffff, lon: 0x7fffffff }, // position absente
  ]));
  assert.strictEqual(points.length, 2);
  assert.ok(Math.abs(points[0].lat - 43) < 1e-6 && Math.abs(points[0].lon + 0.5) < 1e-6);
  assert.strictEqual(points[0].time.toISOString(), new Date(Date.UTC(1989, 11, 31) + t * 1000).toISOString());
  assert.strictEqual(points[1].time - points[0].time, 5000);
  assert.strictEqual(points[0].hr, 142);
  assert.strictEqual(points[1].hr, null);
  // La bibliothèque rend les altitudes en mètres.
  assert.ok(Math.abs(points[0].ele - 300) < 0.01, String(points[0].ele));
  assert.strictEqual(points[1].ele, null);
});
