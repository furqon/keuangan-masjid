'use strict';

const ROLE_LABELS = { admin: 'Administrator', editor: 'Editor', user: 'Pengguna' };
const EDIT_ROLES = ['admin', 'editor'];

function loadUser(db) {
  const findUser = db.prepare('SELECT id, username, name, role, must_change_password, created_at FROM users WHERE id = ?');

  return function attachUser(req, res, next) {
    req.user = null;
    if (req.session && req.session.userId) {
      const user = findUser.get(req.session.userId);
      if (user) {
        req.user = user;
      } else {
        delete req.session.userId;
      }
    }
    res.locals.user = req.user;
    res.locals.roleLabel = req.user ? ROLE_LABELS[req.user.role] || req.user.role : '';
    res.locals.canEdit = Boolean(req.user && EDIT_ROLES.includes(req.user.role));
    res.locals.isAdmin = Boolean(req.user && req.user.role === 'admin');
    res.locals.mustChangePassword = Boolean(req.user && req.user.must_change_password);
    next();
  };
}

function requireAuth(req, res, next) {
  if (req.user) return next();
  if (req.method === 'GET' && req.session) {
    req.session.returnTo = req.originalUrl;
  }
  return res.redirect('/login');
}

function requirePasswordChanged(req, res, next) {
  if (!req.user || !req.user.must_change_password) return next();
  if (req.path === '/akun/password' || req.path === '/logout') return next();
  return res.redirect('/akun/password');
}

function requireRole(...roles) {
  return function roleGuard(req, res, next) {
    if (!req.user) {
      if (req.method === 'GET' && req.session) req.session.returnTo = req.originalUrl;
      return res.redirect('/login');
    }
    if (roles.includes(req.user.role)) return next();
    return res.status(403).render('error', {
      bodyClass: 'error-page',
      title: 'Akses ditolak',
      status: 403,
      message: 'Peran akun Anda tidak memiliki izin untuk membuka halaman ini.',
    });
  };
}

function requireEditor(req, res, next) {
  return requireRole('admin', 'editor')(req, res, next);
}

function requireAdmin(req, res, next) {
  return requireRole('admin')(req, res, next);
}

module.exports = { loadUser, requireAuth, requirePasswordChanged, requireRole, requireEditor, requireAdmin, ROLE_LABELS, EDIT_ROLES };