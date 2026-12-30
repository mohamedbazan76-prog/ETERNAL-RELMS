import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, resolveDeathAmuletProtection } from './gameData';

test('Amulet of Safeguard exists at 10,000 gp alongside intact Amulet of Loss', () => {
  const safeguard = ITEMS.amulet_of_safeguard;
  const aol = ITEMS.amulet_of_loss;

  assert.ok(safeguard, 'amulet_of_safeguard must exist in ITEMS');
  assert.ok(aol, 'amulet_of_loss must remain intact in ITEMS');
  assert.equal(safeguard.price, 10000);
  assert.equal(safeguard.sellValue, 5000);
  assert.equal(safeguard.slot, 'amulet');
  assert.equal(safeguard.category, 'amulet');
  assert.equal(safeguard.tradeable, true);
  assert.equal(safeguard.droppable, true);
  assert.equal(aol.price, 1000);
});

test('resolveDeathAmuletProtection distinguishes Amulet of Safeguard, Amulet of Loss, and unprotected death', () => {
  assert.deepEqual(resolveDeathAmuletProtection('amulet_of_safeguard'), {
    protected: true,
    amuletOfLossUsed: false,
    amuletOfSafeguardUsed: true,
    consumedItemId: 'amulet_of_safeguard',
  });
  assert.deepEqual(resolveDeathAmuletProtection('amulet_of_loss'), {
    protected: true,
    amuletOfLossUsed: true,
    amuletOfSafeguardUsed: false,
    consumedItemId: 'amulet_of_loss',
  });
  assert.deepEqual(resolveDeathAmuletProtection(undefined), {
    protected: false,
    amuletOfLossUsed: false,
    amuletOfSafeguardUsed: false,
    consumedItemId: null,
  });
  assert.deepEqual(resolveDeathAmuletProtection('dragon_amulet'), {
    protected: false,
    amuletOfLossUsed: false,
    amuletOfSafeguardUsed: false,
    consumedItemId: null,
  });
});
