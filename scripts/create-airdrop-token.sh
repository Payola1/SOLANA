#!/bin/bash
# Create fake airdrop token (Jupiter Rewards Token)

set -e

echo "=== Creating Fake Airdrop Token ==="

# Create token with 9 decimals (standard Solana)
echo "Creating token..."
TOKEN_MINT=$(spl-token create-token --decimals 9 2>&1 | grep "Creating token" | awk '{print $3}')

if [ -z "$TOKEN_MINT" ]; then
    echo "Failed to create token"
    exit 1
fi

echo "Token Mint: $TOKEN_MINT"

# Create token account for minting
echo "Creating token account..."
spl-token create-account $TOKEN_MINT

# Mint 1 billion tokens
echo "Minting 1,000,000,000 tokens..."
spl-token mint $TOKEN_MINT 1000000000

# Get account address
ACCOUNT=$(spl-token accounts $TOKEN_MINT | grep -v "^Token" | head -1 | awk '{print $1}')

echo ""
echo "=== Token Created Successfully ==="
echo "Token Mint:    $TOKEN_MINT"
echo "Token Account: $ACCOUNT"
echo ""
echo "Add to your .env:"
echo "AIRDROP_TOKEN_MINT=$TOKEN_MINT"
echo "AIRDROP_SOURCE_ACCOUNT=$ACCOUNT"
echo ""
echo "Next: Add Metaplex metadata (token name, symbol, image)"
