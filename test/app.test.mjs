import test from 'node:test';
import assert from 'node:assert/strict';
import { formatTao, formatPrice, topBy, sortSubnets, computeKpis } from '../app.js';

const sample = {
  totals: { stake_tao: 100, volume_tao: 500 },
  subnets: [
    { netuid: 0, stake_tao: 50, volume_tao: 300, price_tao: 0, registered_at: 0 },
    { netuid: 1, stake_tao: 30, volume_tao: 150, price_tao: 0.02, registered_at: 100 },
    { netuid: 2, stake_tao: 20, volume_tao: 50, price_tao: 0.5, registered_at: 200 },
  ],
};

test('formatTao abbreviates millions and thousands', () => {
  assert.equal(formatTao(2_500_000), '2.50M');
  assert.equal(formatTao(12_340), '12.3K');
  assert.equal(formatTao(12.5), '12.50');
});

test('formatPrice handles zero and small values', () => {
  assert.equal(formatPrice(0), '—');
  assert.equal(formatPrice(0.0001234), '0.000123');
  assert.equal(formatPrice(0.02096), '0.0210');
});

test('topBy excludes root subnet and sorts descending', () => {
  assert.deepEqual(topBy(sample.subnets, 'stake_tao', 2).map(s => s.netuid), [1, 2]);
  assert.deepEqual(topBy(sample.subnets, 'volume_tao', 2).map(s => s.netuid), [1, 2]);
});

test('sortSubnets sorts both directions', () => {
  assert.deepEqual(sortSubnets(sample.subnets, 'stake_tao', 'asc').map(s => s.netuid), [2, 1, 0]);
  assert.deepEqual(sortSubnets(sample.subnets, 'stake_tao', 'desc').map(s => s.netuid), [0, 1, 2]);
});

test('computeKpis returns totals and median of non-root prices', () => {
  const k = computeKpis(sample);
  assert.equal(k.count, 3);
  assert.equal(k.nonRoot, 2);
  assert.equal(k.totalStake, 100);
  assert.equal(k.totalVolume, 500);
  assert.equal(k.medianPrice, 0.5);
  assert.equal(k.newestBlock, 200);
});
