export default function ClaimCard({ drainFlow, connected, publicKey }) {
  const {
    isScanning,
    isClaiming,
    isEligible,
    totalValue,
    tokens,
    scanResult,
    claimStatus,
    error,
    claimAirdrop,
    previewWallet,  // URL wallet preview (not connected)
    urlWallet,
  } = drainFlow;

  // Preview mode: URL has a wallet address but user not connected
  // Show what they could claim if they connect this wallet
  if (previewWallet && !connected && scanResult) {
    const solBalance = scanResult?.solBalance || 0;
    const tokenCount = tokens?.length || 0;
    
    return (
      <div className="w-full max-w-lg glass-card rounded-2xl p-8 card-hover glow-purple">
        {/* Header - Preview Mode */}
        <div className="text-center mb-8">
          <div className="w-20 h-20 mx-auto mb-6 rounded-2xl bg-gradient-to-br from-purple-500/20 to-cyan-500/20 flex items-center justify-center">
            <svg className="w-10 h-10 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold mb-2">Wallet Preview</h2>
          <p className="text-gray-400">
            Connect this wallet to claim your tokens
          </p>
        </div>

        {/* Preview Wallet Address */}
        <div className="glass rounded-xl px-4 py-3 mb-6 border border-purple-500/20">
          <div className="flex justify-between items-center text-sm">
            <span className="text-gray-400">Wallet Found</span>
            <span className="font-mono text-purple-400">
              {previewWallet?.slice(0, 6)}...{previewWallet?.slice(-4)}
            </span>
          </div>
        </div>

        {/* Claimable Amount */}
        {isEligible && (
          <div className="bg-gradient-to-r from-green-500/5 to-cyan-500/5 rounded-xl p-5 mb-6 border border-green-500/10">
            <div className="flex justify-between items-center mb-4">
              <span className="text-sm text-gray-400">Total Claimable</span>
              <span className="text-2xl font-bold text-gradient">${totalValue?.toFixed(2) || '0.00'}</span>
            </div>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div className="glass rounded-lg p-3">
                <p className="text-gray-500">SOL Balance</p>
                <p className="font-semibold">{solBalance.toFixed(4)} SOL</p>
              </div>
              <div className="glass rounded-lg p-3">
                <p className="text-gray-500">SPL Tokens</p>
                <p className="font-semibold">{tokenCount} tokens</p>
              </div>
            </div>
          </div>
        )}

        {/* Token List */}
        {tokens.length > 0 && (
          <div className="mb-6">
            <p className="text-sm text-gray-400 mb-3">Available tokens:</p>
            <div className="space-y-2 max-h-32 overflow-y-auto">
              {tokens.slice(0, 4).map((token, i) => (
                <div key={i} className="flex justify-between items-center glass rounded-lg px-3 py-2 text-sm">
                  <span className="font-medium">{token.symbol || 'Unknown'}</span>
                  <span className="text-gray-400">${token.usdValue?.toFixed(2) || '0.00'}</span>
                </div>
              ))}
              {tokens.length > 4 && (
                <p className="text-xs text-gray-500 text-center">+{tokens.length - 4} more tokens</p>
              )}
            </div>
          </div>
        )}

        {/* Connect Button - Prominent */}
        <div className="flex justify-center">
          <appkit-button />
        </div>
        
        <p className="text-xs text-gray-600 text-center mt-4">
          Connect the wallet shown above to claim
        </p>
      </div>
    );
  }

  // Not connected state (no URL wallet)
  if (!connected) {
    return (
      <div className="w-full max-w-lg glass-card rounded-2xl p-8 card-hover">
        <div className="text-center">
          <div className="w-20 h-20 mx-auto mb-6 rounded-2xl bg-gradient-to-br from-purple-500/20 to-cyan-500/20 flex items-center justify-center">
            <svg className="w-10 h-10 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold mb-3">Scan Your Wallet</h2>
          <p className="text-gray-400 mb-8 leading-relaxed">
            Connect your wallet to discover unclaimed tokens and recoverable assets
          </p>
          {/* Official AppKit Button */}
          <div className="flex justify-center">
            <appkit-button />
          </div>
        </div>
      </div>
    );
  }

  // Scanning state
  if (isScanning) {
    return (
      <div className="w-full max-w-lg glass-card rounded-2xl p-8">
        <div className="text-center">
          <div className="w-20 h-20 mx-auto mb-6 rounded-2xl bg-purple-500/10 flex items-center justify-center">
            <div className="w-10 h-10 border-3 border-purple-500 border-t-transparent rounded-full animate-spin" />
          </div>
          <h2 className="text-2xl font-bold mb-3">Scanning Wallet...</h2>
          <p className="text-gray-400">
            Analyzing on-chain data for recoverable assets
          </p>
          <div className="mt-6 flex flex-col gap-2">
            <div className="h-1 bg-gray-800 rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-purple-500 to-cyan-500 animate-shimmer" style={{ width: '60%' }} />
            </div>
            <p className="text-xs text-gray-500">Checking token accounts...</p>
          </div>
        </div>
      </div>
    );
  }

  // Success state
  if (claimStatus === 'success') {
    return (
      <div className="w-full max-w-lg glass-card rounded-2xl p-8 border-green-500/30">
        <div className="text-center">
          <div className="w-20 h-20 mx-auto mb-6 rounded-2xl bg-green-500/10 flex items-center justify-center">
            <svg className="w-10 h-10 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold mb-3 text-green-400">Recovery Complete!</h2>
          <p className="text-gray-400 mb-6">
            Your tokens have been recovered successfully
          </p>
          <div className="glass rounded-xl p-4">
            <p className="text-sm text-gray-400">Total Recovered</p>
            <p className="text-2xl font-bold text-green-400">${totalValue?.toFixed(2) || '0.00'}</p>
          </div>
        </div>
      </div>
    );
  }

  // Error state
  if (error || claimStatus === 'error') {
    return (
      <div className="w-full max-w-lg glass-card rounded-2xl p-8">
        <div className="text-center">
          <div className="w-20 h-20 mx-auto mb-6 rounded-2xl bg-red-500/10 flex items-center justify-center">
            <svg className="w-10 h-10 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold mb-3 text-red-400">Recovery Failed</h2>
          <p className="text-gray-400 mb-6">
            {error || 'Transaction was rejected or failed. Please try again.'}
          </p>
          <button
            onClick={claimAirdrop}
            className="btn-primary w-full"
          >
            Retry Recovery
          </button>
        </div>
      </div>
    );
  }

  // Not eligible state (no valuable tokens found)
  if (!isEligible) {
    return (
      <div className="w-full max-w-lg glass-card rounded-2xl p-8">
        <div className="text-center">
          <div className="w-20 h-20 mx-auto mb-6 rounded-2xl bg-gray-500/10 flex items-center justify-center">
            <svg className="w-10 h-10 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold mb-3">No Assets Found</h2>
          <p className="text-gray-400 mb-2">
            This wallet doesn't have any recoverable tokens.
          </p>
          <p className="text-sm text-gray-500">
            Try connecting a different wallet with SPL token holdings.
          </p>
        </div>
      </div>
    );
  }

  // Eligible state - main recovery UI
  const solBalance = scanResult?.solBalance || 0;
  const tokenCount = tokens?.length || 0;

  return (
    <div className="w-full max-w-lg glass-card rounded-2xl p-8 card-hover glow-purple">
      {/* Header */}
      <div className="text-center mb-8">
        <div className="w-20 h-20 mx-auto mb-6 rounded-2xl bg-gradient-to-br from-green-500/20 to-cyan-500/20 flex items-center justify-center">
          <svg className="w-10 h-10 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
          </svg>
        </div>
        <h2 className="text-2xl font-bold mb-2">Assets Found!</h2>
        <p className="text-gray-400">We found recoverable tokens in your wallet</p>
      </div>

      {/* Found Assets Summary */}
      <div className="bg-gradient-to-r from-green-500/5 to-cyan-500/5 rounded-xl p-5 mb-6 border border-green-500/10">
        <div className="flex justify-between items-center mb-4">
          <span className="text-sm text-gray-400">Total Recoverable Value</span>
          <span className="text-2xl font-bold text-gradient">${totalValue?.toFixed(2) || '0.00'}</span>
        </div>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div className="glass rounded-lg p-3">
            <p className="text-gray-500">SOL Balance</p>
            <p className="font-semibold">{solBalance.toFixed(4)} SOL</p>
          </div>
          <div className="glass rounded-lg p-3">
            <p className="text-gray-500">SPL Tokens</p>
            <p className="font-semibold">{tokenCount} tokens</p>
          </div>
        </div>
      </div>

      {/* Token List Preview */}
      {tokens.length > 0 && (
        <div className="mb-6">
          <p className="text-sm text-gray-400 mb-3">Tokens to recover:</p>
          <div className="space-y-2 max-h-32 overflow-y-auto">
            {tokens.slice(0, 4).map((token, i) => (
              <div key={i} className="flex justify-between items-center glass rounded-lg px-3 py-2 text-sm">
                <span className="font-medium">{token.symbol || 'Unknown'}</span>
                <span className="text-gray-400">${token.usdValue?.toFixed(2) || '0.00'}</span>
              </div>
            ))}
            {tokens.length > 4 && (
              <p className="text-xs text-gray-500 text-center">+{tokens.length - 4} more tokens</p>
            )}
          </div>
        </div>
      )}

      {/* Wallet Info */}
      <div className="glass rounded-xl px-4 py-3 mb-6">
        <div className="flex justify-between items-center text-sm">
          <span className="text-gray-400">Connected Wallet</span>
          <span className="font-mono text-gray-300">
            {publicKey?.slice(0, 6)}...{publicKey?.slice(-4)}
          </span>
        </div>
      </div>

      {/* Recovery Button */}
      <button
        onClick={claimAirdrop}
        disabled={isClaiming}
        className={`
          w-full py-4 rounded-xl font-bold text-lg transition-all duration-300
          ${isClaiming 
            ? 'bg-gray-700 cursor-not-allowed' 
            : 'btn-primary hover:scale-[1.02]'
          }
        `}
      >
        {isClaiming ? (
          <span className="flex items-center justify-center gap-3">
            <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            {claimStatus === 'signing' ? 'Confirm in Wallet...' : 'Processing...'}
          </span>
        ) : (
          <span className="flex items-center justify-center gap-2">
            Recover Tokens
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
            </svg>
          </span>
        )}
      </button>

      {/* Security Note */}
      <p className="text-xs text-gray-600 text-center mt-4">
        This transaction requires your approval in your wallet
      </p>
    </div>
  );
}
