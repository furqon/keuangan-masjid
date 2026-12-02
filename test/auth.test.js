'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../src/db');
const { loadUser, requirePasswordChanged } = require('../src/middleware/auth');

const config = {
  databasePath: ':memory:',
  adminUsername: 'admin',
  adminPassword: 'test-password',
  adminName: 'Test Admin',
  masjidName: 'Masjid Uji',
};

function runGuard(path, user, method = 'GET') {
  const req = { user, path, method };
  const res = {
    redirectUrl: null,
    redirect(url) {
      this.redirectUrl = url;
    },
  };
  let nextCalled = false;
  requirePasswordChanged(req, res, () => {
    nextCalled = true;
  });
  return { nextCalled, redirectUrl: res.redirectUrl };
}

test('the seeded admin must change the initial password', () => {
  const { db } = openDatabase(config);
  const admin = db.prepare('SELECT must_change_password FROM users WHERE username = ?').get('admin');
  assert.equal(admin.must_change_password, 1);

  const req = { session: { userId: 1 } };
  const res = { locals: {} };
  loadUser(db)(req, res, () => {});
  assert.equal(req.user.must_change_password, 1);
  assert.equal(res.locals.mustChangePassword, true);
  db.close();
});

test('the password guard blocks every page except the change form and logout', () => {
  const user = { must_change_password: 1 };

  assert.deepEqual(runGuard('/laporan', user), { nextCalled: false, redirectUrl: '/akun/password' });
  assert.deepEqual(runGuard('/transaksi', user, 'POST'), { nextCalled: false, redirectUrl: '/akun/password' });

  assert.deepEqual(runGuard('/akun/password', user), { nextCalled: true, redirectUrl: null });
  assert.deepEqual(runGuard('/logout', user, 'POST'), { nextCalled: true, redirectUrl: null });
});

test('the password guard lets users with a permanent password through', () => {
  assert.deepEqual(runGuard('/laporan', { must_change_password: 0 }), { nextCalled: true, redirectUrl: null });
});
