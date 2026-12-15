#!/bin/bash

# ============================================
# Monetization Dashboard Automation Startup
# Starts the dashboard and all automated workflows
# ============================================

echo "====================================="
echo "Monetization Dashboard - Automation"
echo "====================================="
echo ""

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

print_header() {
    echo -e "${BLUE}===================================${NC}"
    echo -e "${BLUE}$1${NC}"
    echo -e "${BLUE}===================================${NC}"
}

# Check if we're in the right directory
if [ ! -f "package.json" ]; then
    print_error "Not in project directory. Please run from D:/monetization-dashboard"
    exit 1
fi

print_header "Checking Environment"

# Check Node.js
if ! command -v node &> /dev/null; then
    print_error "Node.js is not installed"
    exit 1
fi
print_status "Node.js: $(node --version)"

# Check npm
if ! command -v npm &> /dev/null; then
    print_error "npm is not installed"
    exit 1
fi
print_status "npm: $(npm --version)"

# Check .env file
if [ ! -f ".env" ]; then
    print_warning ".env file not found. Please create it from .env.example"
else
    print_status ".env file found"
fi

# Load environment
export $(cat .env | grep -v '^#' | xargs) 2>/dev/null

print_header "Installing Dependencies"
npm install

print_header "Building Application"
npm run build

if [ $? -ne 0 ]; then
    print_error "Build failed!"
    exit 1
fi
print_status "Build successful"

print_header "Starting Dashboard"

# Start the Next.js development server
print_status "Starting dashboard on port 3002..."
npm run dev &
DEV_PID=$!

# Give it time to start
sleep 5

print_header "Testing API Endpoints"

# Test swarm API
print_status "Testing /api/swarm..."
curl -s http://localhost:3002/api/swarm | head -c 200
echo ""

# Test agents API
print_status "Testing /api/agent-reach/agents..."
curl -s http://localhost:3002/api/agent-reach/agents | head -c 200
echo ""

# Test schedule API
print_status "Testing /api/agent-reach/schedule..."
curl -s http://localhost:3002/api/agent-reach/schedule | head -c 200
echo ""

print_header "Running Initial Automation"

# Run auto-scheduler
print_status "Running initial content scheduling..."
node scripts/auto-schedule.js

# Run weekly planning
print_status "Running weekly planning..."
node scripts/weekly-planning.js

# Run viral discovery
print_status "Running viral content discovery..."
node scripts/viral-discovery.js

# Run analytics fetch
print_status "Fetching initial analytics..."
node scripts/fetch-analytics.js

print_header "Setup Complete!"

echo ""
echo "Dashboard is running at: http://localhost:3002"
echo "API Base URL: http://localhost:3002"
echo ""
echo "Available endpoints:"
echo "  - GET  /api/swarm                    - Swarm monitoring dashboard"
echo "  - GET  /api/agent-reach/agents       - List all agents"
echo "  - GET  /api/agent-reach/schedule     - List scheduled jobs"
echo "  - GET  /api/agent-reach/analytics    - Analytics data"
echo "  - POST /api/webhooks/analytics       - Webhook for real-time data"
echo ""
echo "Automation scripts:"
echo "  - node scripts/auto-schedule.js      - Schedule content (run every 30 min)"
echo "  - node scripts/fetch-analytics.js    - Fetch analytics (run hourly)"
echo "  - node scripts/viral-discovery.js    - Find trending content (run every 2 hours)"
echo "  - node scripts/weekly-planning.js    - Weekly calendar (run Sundays 6 AM)"
echo ""
echo "To set up cron jobs, add to crontab:"
echo "  0 */30 * * * cd /path/to/project && node scripts/auto-schedule.js"
echo "  0 * * * * cd /path/to/project && node scripts/fetch-analytics.js"
echo "  0 */2 * * * cd /path/to/project && node scripts/viral-discovery.js"
echo "  0 6 * * 0 cd /path/to/project && node scripts/weekly-planning.js"
echo ""
echo "Press Ctrl+C to stop the dashboard"

# Wait for dev server
wait $DEV_PID