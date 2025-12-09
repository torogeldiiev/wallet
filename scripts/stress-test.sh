#!/bin/bash

# Stress Test Wrapper Script
# Provides easy-to-use commands for different stress test scenarios

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STRESS_TEST_SCRIPT="$SCRIPT_DIR/stress-test.js"

REQUESTS=100
CONCURRENCY=10
ENDPOINT="all"
BASE_URL="http://localhost:3000"
DELAY=100

while [[ $# -gt 0 ]]; do
  case $1 in
    --requests)
      REQUESTS="$2"
      shift 2
      ;;
    --concurrency)
      CONCURRENCY="$2"
      shift 2
      ;;
    --endpoint)
      ENDPOINT="$2"
      shift 2
      ;;
    --base-url)
      BASE_URL="$2"
      shift 2
      ;;
    --delay)
      DELAY="$2"
      shift 2
      ;;
    --help)
      echo "Usage: $0 [options]"
      echo ""
      echo "Options:"
      echo "  --requests <number>    Total number of requests (default: 100)"
      echo "  --concurrency <number> Concurrent requests (default: 10)"
      echo "  --endpoint <string>   Endpoint: deposit, withdraw, transfer, balance, all (default: all)"
      echo "  --base-url <string>   Base URL (default: http://localhost:3000)"
      echo "  --delay <number>      Delay between batches in ms (default: 100)"
      echo ""
      echo "Examples:"
      echo "  $0 --requests 1000 --concurrency 50"
      echo "  $0 --endpoint deposit --requests 500 --concurrency 20"
      echo "  $0 --endpoint transfer --requests 200 --concurrency 5"
      exit 0
      ;;
    *)
      echo "Unknown option: $1"
      echo "Use --help for usage information"
      exit 1
      ;;
  esac
done

node "$STRESS_TEST_SCRIPT" \
  --requests "$REQUESTS" \
  --concurrency "$CONCURRENCY" \
  --endpoint "$ENDPOINT" \
  --base-url "$BASE_URL" \
  --delay "$DELAY"

