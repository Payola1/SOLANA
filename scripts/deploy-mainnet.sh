#!/bin/bash
# Deploy Custom Drain Program to Solana Mainnet
# Uses cargo build-sbf (raw Rust, no Anchor)

set -e

echo "!!! WARNING: MAINNET DEPLOYMENT !!!"
echo "This will deploy to Solana mainnet-beta"
read -p "Are you sure? (yes/no): " CONFIRM

if [ "$CONFIRM" != "yes" ]; then
    echo "Aborted"
    exit 1
fi

echo "=== Deploying Custom Drain Program to Mainnet ==="

# Set to mainnet
solana config set --url mainnet-beta
echo "Network: Mainnet-Beta"

# Check wallet balance
BALANCE=$(solana balance | awk '{print $1}')
echo "Wallet balance: $BALANCE SOL"

if (( $(echo "$BALANCE < 3" | bc -l) )); then
    echo "ERROR: Need at least 3 SOL for deployment"
    exit 1
fi

# Build the program (raw Rust, NOT Anchor)
echo ""
echo "Building custom drain program..."
cd "$(dirname "$0")/.."

cargo build-sbf --manifest-path programs/custom-drain/Cargo.toml

SO_FILE="target/deploy/custom_drain.so"

if [ ! -f "$SO_FILE" ]; then
    echo "ERROR: Build output not found at $SO_FILE"
    exit 1
fi

echo "Built: $SO_FILE ($(wc -c < $SO_FILE) bytes)"

# Final confirmation
echo ""
read -p "Final confirmation - Deploy to MAINNET? (yes/no): " FINAL

if [ "$FINAL" != "yes" ]; then
    echo "Aborted"
    exit 1
fi

# Generate a keypair for the program if one doesn't exist
KEYPAIR_FILE="target/deploy/custom_drain-keypair.json"
if [ ! -f "$KEYPAIR_FILE" ]; then
    echo "Generating program keypair..."
    solana-keygen new --outfile "$KEYPAIR_FILE" --no-bip39-passphrase
fi

# Deploy
echo ""
echo "Deploying program..."
solana program deploy "$SO_FILE" \
    --program-id "$KEYPAIR_FILE" \
    --url mainnet-beta \
    --commitment confirmed

# Get program ID
PROGRAM_ID=$(solana-keygen pubkey "$KEYPAIR_FILE")

echo ""
echo "=== MAINNET Deployment Complete ==="
echo "Program ID: $PROGRAM_ID"
echo ""
echo "CRITICAL: Update all .env files with:"
echo "PROGRAM_ID=$PROGRAM_ID"
echo "SOLANA_RPC_URL=https://api.mainnet-beta.solana.com"
