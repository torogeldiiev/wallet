#!/bin/bash

# Test script for Wallet Microservice API
# Make sure services are running: docker-compose up -d postgres rabbitmq
# Make sure migrations are run: npm run migration:latest
# Make sure API is running: npm run start:dev

BASE_URL="http://localhost:3000"

echo "=== Testing Wallet Microservice ==="
echo ""

echo "1. Testing Deposit (creates wallet if doesn't exist)..."
curl -X POST "$BASE_URL/wallet/user-123/deposit" \
  -H "Content-Type: application/json" \
  -d '{"amount": 100.50}' \
  -w "\nStatus: %{http_code}\n\n"

echo "2. Getting wallet balance..."
curl -X GET "$BASE_URL/wallet/user-123" \
  -w "\nStatus: %{http_code}\n\n"

echo "3. Testing Withdraw..."
curl -X POST "$BASE_URL/wallet/user-123/withdraw" \
  -H "Content-Type: application/json" \
  -d '{"amount": 25.00}' \
  -w "\nStatus: %{http_code}\n\n"

echo "4. Testing Transfer..."
curl -X POST "$BASE_URL/wallet/user-123/transfer" \
  -H "Content-Type: application/json" \
  -d '{"toWalletId": "user-456", "amount": 30.00}' \
  -w "\nStatus: %{http_code}\n\n"

echo "5. Getting wallet history..."
curl -X GET "$BASE_URL/wallet/user-123/history" \
  -w "\nStatus: %{http_code}\n\n"

echo "6. Testing idempotency (same request twice)..."
IDEMPOTENCY_KEY="test-key-$(date +%s)"
echo "Using idempotency key: $IDEMPOTENCY_KEY"
curl -X POST "$BASE_URL/wallet/user-123/deposit" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $IDEMPOTENCY_KEY" \
  -d '{"amount": 50.00}' \
  -w "\nStatus: %{http_code}\n\n"

echo "Sending same request again (should return cached response)..."
curl -X POST "$BASE_URL/wallet/user-123/deposit" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $IDEMPOTENCY_KEY" \
  -d '{"amount": 50.00}' \
  -w "\nStatus: %{http_code}\n\n"

echo "7. Getting final balance..."
curl -X GET "$BASE_URL/wallet/user-123" \
  -w "\nStatus: %{http_code}\n\n"

echo "8. Getting recipient wallet balance..."
curl -X GET "$BASE_URL/wallet/user-456" \
  -w "\nStatus: %{http_code}\n\n"

echo "9. Testing Prometheus metrics..."
curl -X GET "$BASE_URL/metrics" \
  -w "\nStatus: %{http_code}\n" | head -20

echo ""
echo "=== Test Complete ==="

