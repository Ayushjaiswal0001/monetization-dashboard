module.exports = {
  apps: [{
    name: 'monetization-dashboard',
    script: 'server.js',
    instances: 1,
    exec_mode: 'fork',
    env: {
      NODE_ENV: 'production',
      PORT: 3002
    },
    error_file: './logs/err.log',
    out_file: './logs/out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss',
    combine_logs: true,
    max_memory_restart: '1000M',
    kill_timeout: 5000
  }]
};