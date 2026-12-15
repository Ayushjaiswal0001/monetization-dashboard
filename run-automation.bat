@echo off
REM ============================================
REM Monetization Dashboard Automation Runner
REM ============================================

echo ========================================
echo Monetization Dashboard - Automation
echo ========================================
echo.

REM Set environment
set NEXT_PUBLIC_API_URL=http://localhost:3002
set AGENT_REACH_API_KEY=[set in deployment secrets]
set NODE_ENV=production

echo [INFO] Starting dashboard on port 3002...
start "Monetization Dashboard" cmd /k "cd /d D:\monetization-dashboard && npm run dev"

REM Wait for server to start
echo [INFO] Waiting for server to start...
timeout /t 10 /nobreak >nul

echo [INFO] Testing API endpoints...
curl -s http://localhost:3002/api/swarm
echo.
curl -s http://localhost:3002/api/agent-reach/agents
echo.
curl -s http://localhost:3002/api/agent-reach/schedule
echo.

echo [INFO] Running initial automation...

echo [INFO] Running auto-schedule...
node scripts/auto-schedule.js

echo [INFO] Running weekly planning...
node scripts/weekly-planning.js

echo [INFO] Running viral discovery...
node scripts/viral-discovery.js

echo [INFO] Running analytics fetch...
node scripts/fetch-analytics.js

echo.
echo ========================================
echo Setup Complete!
echo ========================================
echo.
echo Dashboard: http://localhost:3002
echo API Base: http://localhost:3002
echo.
echo Available endpoints:
echo   GET  /api/swarm                    - Swarm monitoring
echo   GET  /api/agent-reach/agents       - List all agents
echo   GET  /api/agent-reach/schedule     - List scheduled jobs
echo   GET  /api/agent-reach/analytics    - Analytics data
echo   POST /api/webhooks/analytics       - Webhook for real-time data
echo.
echo Automation scripts (run via cron/Task Scheduler):
echo   node scripts/auto-schedule.js      - Every 30 minutes
echo   node scripts/fetch-analytics.js    - Every hour
echo   node scripts/viral-discovery.js    - Every 2 hours
echo   node scripts/weekly-planning.js    - Sundays 6 AM
echo.
echo Press any key to exit...
pause >nul
