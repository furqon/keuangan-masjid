'use strict';

// Start with: npx pm2 start ecosystem.config.js
// Production (HTTPS only): npx pm2 start ecosystem.config.js --env production
// Logs: npx pm2 logs keuangan-masjid. Reload after a deploy: npx pm2 reload keuangan-masjid
module.exports = {
  apps: [
    {
      name: 'keuangan-masjid',
      script: 'src/server.js',
      cwd: __dirname,
      exec_mode: 'fork',
      instances: 1,
      autorestart: true,
      max_memory_restart: '400M',
      // SIGTERM lets src/server.js close the HTTP server and SQLite handle cleanly.
      kill_timeout: 8000,
      env: {
        NODE_ENV: 'development',
      },
      env_production: {
        NODE_ENV: 'production',
      },
    },
  ],
};
