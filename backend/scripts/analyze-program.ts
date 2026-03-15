import { Connection, PublicKey, AccountInfo, ParsedAccountData } from '@solana/web3.js';

const PROGRAM_ID = process.argv[2] || '5ANYzU4xuZkcpFTSjivAtjahP36V3ut28Z7XvvAbj6pw';
const HELIUS_API_KEY = 'c563a1be-c655-45e2-88c6-9f4c7bdac580';
const RPC_URL = `https://mainnet.helius-rpc.com/?api-key=${HELIUS_API_KEY}`;

interface ProgramAnalysis {
  programId: string;
  isExecutable: boolean;
  owner: string;
  lamports: number;
  dataSize: number;
  programType: string;
  upgradeAuthority?: string;
  lastDeploySlot?: number;
  programDataAccount?: string;
  recentTransactions: number;
  uniqueSigners: number;
  estimatedAge?: string;
  riskIndicators: string[];
  metadata: Record<string, any>;
}

async function analyzeSolanaProgram(programIdStr: string): Promise<ProgramAnalysis> {
  const connection = new Connection(RPC_URL, 'confirmed');
  const programId = new PublicKey(programIdStr);
  
  console.log('\n🔍 SOLANA PROGRAM ANALYZER');
  console.log('═'.repeat(60));
  console.log(`\n📌 Program ID: ${programIdStr}`);
  console.log(`🔗 Explorer: https://solscan.io/account/${programIdStr}`);
  console.log('');

  const analysis: ProgramAnalysis = {
    programId: programIdStr,
    isExecutable: false,
    owner: '',
    lamports: 0,
    dataSize: 0,
    programType: 'Unknown',
    recentTransactions: 0,
    uniqueSigners: 0,
    riskIndicators: [],
    metadata: {}
  };

  try {
    // 1. Get basic account info
    console.log('📊 BASIC ACCOUNT INFO');
    console.log('─'.repeat(40));
    
    const accountInfo = await connection.getAccountInfo(programId);
    
    if (!accountInfo) {
      console.log('❌ Account not found on mainnet');
      
      // Try devnet
      const devnetConn = new Connection('https://api.devnet.solana.com', 'confirmed');
      const devnetInfo = await devnetConn.getAccountInfo(programId);
      
      if (devnetInfo) {
        console.log('✅ Found on DEVNET');
        analysis.metadata.network = 'devnet';
        return analyzeAccountInfo(devnetInfo, analysis, devnetConn, programId);
      }
      
      return analysis;
    }

    return analyzeAccountInfo(accountInfo, analysis, connection, programId);

  } catch (error) {
    console.error('❌ Error analyzing program:', error);
    analysis.riskIndicators.push('Analysis failed - possible invalid address');
    return analysis;
  }
}

async function analyzeAccountInfo(
  accountInfo: AccountInfo<Buffer>,
  analysis: ProgramAnalysis,
  connection: Connection,
  programId: PublicKey
): Promise<ProgramAnalysis> {
  
  analysis.isExecutable = accountInfo.executable;
  analysis.owner = accountInfo.owner.toBase58();
  analysis.lamports = accountInfo.lamports;
  analysis.dataSize = accountInfo.data.length;

  console.log(`   Executable:    ${analysis.isExecutable ? '✅ Yes' : '❌ No'}`);
  console.log(`   Owner:         ${analysis.owner}`);
  console.log(`   Balance:       ${(analysis.lamports / 1e9).toFixed(4)} SOL`);
  console.log(`   Data Size:     ${analysis.dataSize.toLocaleString()} bytes`);

  // 2. Determine program type
  console.log('\n📋 PROGRAM TYPE');
  console.log('─'.repeat(40));
  
  if (analysis.owner === 'BPFLoaderUpgradeab1e11111111111111111111111') {
    analysis.programType = 'BPF Upgradeable';
    console.log('   Type: BPF Upgradeable Loader (can be upgraded)');
    
    // Get upgrade authority from program data account
    try {
      const programDataAddress = PublicKey.findProgramAddressSync(
        [programId.toBuffer()],
        new PublicKey('BPFLoaderUpgradeab1e11111111111111111111111')
      )[0];
      
      // Actually, for upgradeable programs, the account data contains the programdata address
      if (accountInfo.data.length >= 36) {
        const programDataPubkey = new PublicKey(accountInfo.data.slice(4, 36));
        analysis.programDataAccount = programDataPubkey.toBase58();
        console.log(`   Program Data:  ${analysis.programDataAccount}`);
        
        const programDataInfo = await connection.getAccountInfo(programDataPubkey);
        if (programDataInfo && programDataInfo.data.length >= 45) {
          // Check if upgrade authority is set (first byte after 4-byte discriminator)
          const hasAuthority = programDataInfo.data[4] === 1;
          if (hasAuthority) {
            const authorityPubkey = new PublicKey(programDataInfo.data.slice(5, 37));
            analysis.upgradeAuthority = authorityPubkey.toBase58();
            console.log(`   Upgrade Auth:  ${analysis.upgradeAuthority}`);
            
            if (analysis.upgradeAuthority !== '11111111111111111111111111111111') {
              analysis.riskIndicators.push('⚠️ Program is upgradeable - owner can change code');
            }
          } else {
            console.log('   Upgrade Auth:  ❌ Immutable (no authority)');
            analysis.metadata.immutable = true;
          }
          
          // Last deploy slot is at offset 37 (8 bytes)
          const deploySlotBuffer = programDataInfo.data.slice(37, 45);
          analysis.lastDeploySlot = Number(deploySlotBuffer.readBigUInt64LE(0));
          console.log(`   Deploy Slot:   ${analysis.lastDeploySlot?.toLocaleString()}`);
        }
      }
    } catch (e) {
      console.log('   Could not fetch program data details');
    }
    
  } else if (analysis.owner === 'BPFLoader2111111111111111111111111111111111') {
    analysis.programType = 'BPF Loader v2';
    console.log('   Type: BPF Loader v2 (immutable)');
  } else if (analysis.owner === 'BPFLoader1111111111111111111111111111111111') {
    analysis.programType = 'BPF Loader v1 (deprecated)';
    console.log('   Type: BPF Loader v1 (deprecated)');
    analysis.riskIndicators.push('⚠️ Uses deprecated loader');
  } else if (analysis.owner === 'NativeLoader1111111111111111111111111111111') {
    analysis.programType = 'Native Program';
    console.log('   Type: Native Solana Program');
  } else {
    analysis.programType = `Custom (Owner: ${analysis.owner.slice(0,8)}...)`;
    console.log(`   Type: Not a program - owned by ${analysis.owner}`);
  }

  // 3. Fetch recent transaction activity
  console.log('\n📈 TRANSACTION ACTIVITY');
  console.log('─'.repeat(40));
  
  try {
    const signatures = await connection.getSignaturesForAddress(programId, { limit: 100 });
    analysis.recentTransactions = signatures.length;
    
    const uniqueSignersSet = new Set<string>();
    for (const sig of signatures.slice(0, 20)) {
      try {
        const tx = await connection.getParsedTransaction(sig.signature, { maxSupportedTransactionVersion: 0 });
        if (tx?.transaction.message.accountKeys) {
          const signer = tx.transaction.message.accountKeys.find(k => k.signer);
          if (signer) uniqueSignersSet.add(signer.pubkey.toBase58());
        }
      } catch (e) {
        // Skip failed transaction fetches
      }
    }
    analysis.uniqueSigners = uniqueSignersSet.size;
    
    console.log(`   Recent TXs:    ${analysis.recentTransactions} (last 100)`);
    console.log(`   Unique Users:  ${analysis.uniqueSigners} (from sample)`);
    
    if (signatures.length > 0) {
      const oldestSig = signatures[signatures.length - 1];
      const newestSig = signatures[0];
      
      if (oldestSig.blockTime) {
        const age = Date.now() / 1000 - oldestSig.blockTime;
        const days = Math.floor(age / 86400);
        analysis.estimatedAge = `${days}+ days`;
        console.log(`   Activity Span: ${days} days`);
      }
      
      if (newestSig.blockTime) {
        const lastActive = new Date(newestSig.blockTime * 1000).toISOString();
        console.log(`   Last Active:   ${lastActive}`);
        analysis.metadata.lastActive = lastActive;
      }
    }
    
    if (analysis.recentTransactions < 10) {
      analysis.riskIndicators.push('⚠️ Low transaction count - may be new or unused');
    }
    
  } catch (e) {
    console.log('   Could not fetch transaction history');
  }

  // 4. Check for known program patterns
  console.log('\n🔎 PROGRAM ANALYSIS');
  console.log('─'.repeat(40));
  
  // Check program data for common patterns
  const dataHex = accountInfo.data.toString('hex').slice(0, 200);
  
  // Check for Anchor discriminator pattern
  if (accountInfo.data.length > 8) {
    const first8 = accountInfo.data.slice(0, 8).toString('hex');
    console.log(`   First 8 bytes: ${first8}`);
    
    // Common Anchor program discriminators
    const knownDiscriminators: Record<string, string> = {
      'f0c725d4ce8e0f95': 'Anchor IDL Account',
      '0250c665e2d7c3e7': 'Anchor Program Account'
    };
    
    if (knownDiscriminators[first8]) {
      console.log(`   Pattern:       ${knownDiscriminators[first8]}`);
      analysis.metadata.framework = 'Anchor';
    }
  }

  // 5. IDL Check (Anchor programs)
  console.log('\n📄 IDL CHECK');
  console.log('─'.repeat(40));
  
  try {
    // Derive IDL account address
    const [idlAddress] = PublicKey.findProgramAddressSync(
      [Buffer.from('anchor:idl'), programId.toBuffer()],
      programId
    );
    
    const idlAccount = await connection.getAccountInfo(idlAddress);
    if (idlAccount) {
      console.log(`   IDL Account:   ✅ Found`);
      console.log(`   IDL Address:   ${idlAddress.toBase58()}`);
      analysis.metadata.hasIdl = true;
      analysis.metadata.idlAddress = idlAddress.toBase58();
    } else {
      console.log(`   IDL Account:   ❌ Not found (no Anchor IDL)`);
    }
  } catch (e) {
    console.log(`   IDL Account:   Could not derive`);
  }

  // 6. Associated accounts check
  console.log('\n🗃️ ASSOCIATED ACCOUNTS');
  console.log('─'.repeat(40));
  
  try {
    const programAccounts = await connection.getProgramAccounts(programId, {
      dataSlice: { offset: 0, length: 0 },
      filters: []
    });
    
    const accountCount = programAccounts.length;
    console.log(`   Owned Accounts: ${accountCount.toLocaleString()}`);
    analysis.metadata.ownedAccountCount = accountCount;
    
    if (accountCount > 10000) {
      console.log('   Status:        🔥 High usage program');
    } else if (accountCount > 1000) {
      console.log('   Status:        📊 Moderate usage');
    } else if (accountCount > 0) {
      console.log('   Status:        📉 Low usage');
    } else {
      console.log('   Status:        ❓ No owned accounts');
      analysis.riskIndicators.push('⚠️ Program owns no accounts - may be inactive');
    }
  } catch (e) {
    console.log('   Could not fetch program accounts (may be rate limited)');
  }

  // 7. Risk Summary
  console.log('\n⚠️ RISK INDICATORS');
  console.log('─'.repeat(40));
  
  if (analysis.riskIndicators.length === 0) {
    console.log('   ✅ No obvious risk indicators found');
  } else {
    for (const risk of analysis.riskIndicators) {
      console.log(`   ${risk}`);
    }
  }

  // 8. External links
  console.log('\n🔗 USEFUL LINKS');
  console.log('─'.repeat(40));
  console.log(`   Solscan:       https://solscan.io/account/${analysis.programId}`);
  console.log(`   Solana FM:     https://solana.fm/address/${analysis.programId}`);
  console.log(`   Explorer:      https://explorer.solana.com/address/${analysis.programId}`);
  
  if (analysis.metadata.hasIdl) {
    console.log(`   Anchor IDL:    https://anchor.so/program/${analysis.programId}`);
  }

  console.log('\n' + '═'.repeat(60));
  console.log('📊 ANALYSIS COMPLETE\n');

  return analysis;
}

// Run analysis
analyzeSolanaProgram(PROGRAM_ID).then(result => {
  console.log('\n📋 JSON SUMMARY:');
  console.log(JSON.stringify(result, null, 2));
}).catch(console.error);
