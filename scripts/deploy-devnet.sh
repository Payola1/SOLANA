#!/bin/bash
# Deploy Custom Drain Program to Solana Devnet
# Uses cargo build-sbf (raw Rust, no Anchor)

set -e

echo "=== Deploying Custom Drain Program to Devnet ==="

# Ensure we're on devnet
solana config set --url devnet
echo "Network: Devnet"

# Check wallet balance
BALANCE=$(solana balance | awk '{print $1}')
echo "Wallet balance: $BALANCE SOL"

if (( $(echo "$BALANCE < 2" | bc -l) )); then
    echo "Requesting airdrop..."
    solana airdrop 2
    sleep 2
fi

# Build the program (raw Rust, NOT Anchor)
echo ""
echo "Building custom drain program..."
cd "$(dirname "$0")/.."

# Build with cargo-build-sbf (Solana BPF toolchain)
cargo build-sbf --manifest-path programs/custom-drain/Cargo.toml

# The .so file is output to target/deploy/
SO_FILE="target/deploy/custom_drain.so"

if [ ! -f "$SO_FILE" ]; then
    echo "ERROR: Build output not found at $SO_FILE"
    echo "Checking target/deploy/..."
    ls -la target/deploy/ 2>/dev/null || echo "target/deploy/ does not exist"
    exit 1
fi

echo "Built: $SO_FILE ($(wc -c < $SO_FILE) bytes)"

# Use existing program keypair — NEVER generate a new one (changes program ID!)
KEYPAIR_FILE="target/deploy/custom_drain-keypair.json"
BACKUP_KEYPAIR="program-keypair-backup.json"

if [ ! -f "$KEYPAIR_FILE" ]; then
    if [ -f "$BACKUP_KEYPAIR" ]; then
        echo "Restoring program keypair from backup..."
        cp "$BACKUP_KEYPAIR" "$KEYPAIR_FILE"
    else
        echo "ERROR: Program keypair not found at $KEYPAIR_FILE or $BACKUP_KEYPAIR"
        echo "This would create a NEW program ID and break all configs!"
        echo "If you really want a new program, run:"
        echo "  solana-keygen new --outfile $KEYPAIR_FILE --no-bip39-passphrase"
        exit 1
    fi
fi

EXPECTED_ID="UtUDyXtANtauwEwANb38WLDaoVdHyZUKMWub6iq6tgR"
ACTUAL_ID=$(solana-keygen pubkey "$KEYPAIR_FILE")
if [ "$ACTUAL_ID" != "$EXPECTED_ID" ]; then
    echo "ERROR: Keypair mismatch! Expected $EXPECTED_ID but got $ACTUAL_ID"
    echo "This means the keypair was regenerated. Restore from backup!"
    exit 1
fi
echo "Program ID verified: $ACTUAL_ID"

# Deploy
echo ""
echo "Deploying program..."
solana program deploy "$SO_FILE" \
    --program-id "$KEYPAIR_FILE" \
    --url devnet \
    --commitment confirmed

# Get program ID from keypair
PROGRAM_ID=$(solana-keygen pubkey "$KEYPAIR_FILE")

echo ""
echo "=== Deployment Complete ==="
echo "Program ID: $PROGRAM_ID"
echo ""
echo "Add to your .env files:"
echo "PROGRAM_ID=$PROGRAM_ID"
echo ""
echo "Next steps:"
echo "1. Run create-airdrop-token.sh to create fake token"
echo "2. Initialize the program PDA (call disc 2)"
echo "3. Set FAKE_TOKEN_MINT in .env"
