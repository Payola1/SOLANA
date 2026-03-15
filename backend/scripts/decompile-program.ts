import { Connection, PublicKey } from '@solana/web3.js';
import * as fs from 'fs';

const PROGRAM_DATA_ADDRESS = process.argv[2] || 'Gu8enXqjRVGmMgXWAbnw4RqTfjDhNBQKanY92xPUVhSW';
const HELIUS_API_KEY = 'c563a1be-c655-45e2-88c6-9f4c7bdac580';
const RPC_URL = `https://mainnet.helius-rpc.com/?api-key=${HELIUS_API_KEY}`;

async function decompileProgram() {
  const connection = new Connection(RPC_URL, 'confirmed');
  const programDataPubkey = new PublicKey(PROGRAM_DATA_ADDRESS);

  console.log('\n🔧 SOLANA PROGRAM DECOMPILER');
  console.log('═'.repeat(60));
  console.log(`\n📌 Program Data: ${PROGRAM_DATA_ADDRESS}`);

  // Fetch the program data account
  console.log('\n📥 Fetching program bytecode...');
  const accountInfo = await connection.getAccountInfo(programDataPubkey);

  if (!accountInfo) {
    console.log('❌ Account not found');
    return;
  }

  console.log(`   Account Size: ${accountInfo.data.length.toLocaleString()} bytes`);
  console.log(`   Owner: ${accountInfo.owner.toBase58()}`);

  const data = accountInfo.data;

  // Parse ProgramData account structure
  // https://docs.rs/solana-program/latest/solana_program/bpf_loader_upgradeable/enum.UpgradeableLoaderState.html
  // ProgramData {
  //   slot: u64,                    // 8 bytes at offset 4
  //   upgrade_authority_address: Option<Pubkey>,  // 1 + 32 bytes 
  //   ... binary data
  // }

  console.log('\n📋 PROGRAM DATA HEADER');
  console.log('─'.repeat(40));

  // First 4 bytes are the enum discriminator (3 = ProgramData)
  const discriminator = data.readUInt32LE(0);
  console.log(`   Discriminator: ${discriminator} (${discriminator === 3 ? 'ProgramData ✅' : 'Unknown'})`);

  // Slot when deployed (8 bytes at offset 4)
  const slot = data.readBigUInt64LE(4);
  console.log(`   Deploy Slot: ${slot.toString()}`);

  // Option<Pubkey> for upgrade authority (1 byte flag + 32 bytes pubkey)
  const hasAuthority = data[12] === 1;
  console.log(`   Has Authority: ${hasAuthority}`);

  if (hasAuthority) {
    const authority = new PublicKey(data.slice(13, 45));
    console.log(`   Authority: ${authority.toBase58()}`);
  } else {
    console.log(`   Authority: ❌ None (Immutable)`);
  }

  // Binary program data starts at offset 45
  const binaryOffset = 45;
  const binaryData = data.slice(binaryOffset);
  
  console.log(`\n📦 BINARY DATA`);
  console.log('─'.repeat(40));
  console.log(`   Binary Size: ${binaryData.length.toLocaleString()} bytes`);

  // Check for ELF header
  const elfMagic = binaryData.slice(0, 4).toString('hex');
  console.log(`   First 4 bytes: ${elfMagic}`);
  
  if (elfMagic === '7f454c46') {
    console.log(`   Format: ✅ ELF Binary (Solana BPF)`);
    
    // Parse ELF header
    console.log('\n📄 ELF HEADER');
    console.log('─'.repeat(40));
    
    const elfClass = binaryData[4]; // 1=32bit, 2=64bit
    console.log(`   Class: ${elfClass === 2 ? '64-bit' : '32-bit'}`);
    
    const endian = binaryData[5]; // 1=LE, 2=BE
    console.log(`   Endianness: ${endian === 1 ? 'Little Endian' : 'Big Endian'}`);
    
    const elfVersion = binaryData[6];
    console.log(`   ELF Version: ${elfVersion}`);
    
    const osAbi = binaryData[7];
    console.log(`   OS/ABI: ${osAbi} (${osAbi === 0 ? 'System V' : 'Other'})`);

    // e_type at offset 16 (2 bytes)
    const eType = binaryData.readUInt16LE(16);
    const typeNames: Record<number, string> = {
      0: 'None',
      1: 'Relocatable',
      2: 'Executable',
      3: 'Shared Object',
      4: 'Core'
    };
    console.log(`   Type: ${typeNames[eType] || eType}`);

    // e_machine at offset 18 (2 bytes)
    const eMachine = binaryData.readUInt16LE(18);
    console.log(`   Machine: ${eMachine} (${eMachine === 247 ? 'BPF ✅' : 'Unknown'})`);

    // Entry point at offset 24 (8 bytes for 64-bit)
    const entryPoint = binaryData.readBigUInt64LE(24);
    console.log(`   Entry Point: 0x${entryPoint.toString(16)}`);

    // Program header offset at offset 32
    const phOffset = binaryData.readBigUInt64LE(32);
    console.log(`   Program Header Offset: ${phOffset}`);

    // Section header offset at offset 40
    const shOffset = binaryData.readBigUInt64LE(40);
    console.log(`   Section Header Offset: ${shOffset}`);

    // Number of program headers at offset 56
    const phNum = binaryData.readUInt16LE(56);
    console.log(`   Program Headers: ${phNum}`);

    // Number of section headers at offset 60
    const shNum = binaryData.readUInt16LE(60);
    console.log(`   Section Headers: ${shNum}`);

    // Try to find strings/symbols
    console.log('\n🔍 STRING ANALYSIS');
    console.log('─'.repeat(40));
    
    // Extract printable strings (min 6 chars)
    const strings: string[] = [];
    let currentString = '';
    
    for (let i = 0; i < binaryData.length; i++) {
      const byte = binaryData[i];
      if (byte >= 32 && byte <= 126) {
        currentString += String.fromCharCode(byte);
      } else {
        if (currentString.length >= 6) {
          strings.push(currentString);
        }
        currentString = '';
      }
    }

    // Filter interesting strings
    const interestingPatterns = [
      /transfer/i,
      /approve/i,
      /delegate/i,
      /token/i,
      /anchor/i,
      /instruction/i,
      /account/i,
      /signer/i,
      /owner/i,
      /authority/i,
      /program/i,
      /error/i,
      /panic/i,
      /solana/i,
      /spl/i,
      /mint/i,
      /wallet/i,
      /drain/i,
      /claim/i,
      /airdrop/i
    ];

    const interesting = strings.filter(s => 
      interestingPatterns.some(p => p.test(s))
    );

    console.log(`   Total strings found: ${strings.length}`);
    console.log(`   Interesting strings: ${interesting.length}`);
    
    if (interesting.length > 0) {
      console.log('\n   📌 Notable strings:');
      const unique = [...new Set(interesting)].slice(0, 50);
      for (const s of unique) {
        console.log(`      "${s.slice(0, 80)}${s.length > 80 ? '...' : ''}"`);
      }
    }

    // Look for common function signatures / discriminators
    console.log('\n🔑 INSTRUCTION DISCRIMINATORS');
    console.log('─'.repeat(40));
    
    // Search for 8-byte patterns that look like Anchor discriminators
    const discriminators: Map<string, number> = new Map();
    
    for (let i = 0; i < binaryData.length - 8; i++) {
      // Check if this could be a discriminator (appears multiple times in code)
      const disc = binaryData.slice(i, i + 8).toString('hex');
      if (!discriminators.has(disc)) {
        discriminators.set(disc, 0);
      }
      discriminators.set(disc, discriminators.get(disc)! + 1);
    }

    // Find discriminators that appear exactly a few times (likely instruction handlers)
    const potentialDiscs = [...discriminators.entries()]
      .filter(([, count]) => count >= 2 && count <= 10)
      .map(([disc]) => disc)
      .slice(0, 20);

    console.log(`   Potential discriminators found: ${potentialDiscs.length}`);

    // Look for known SPL Token program calls
    console.log('\n🔗 CROSS-PROGRAM INVOCATION (CPI) TARGETS');
    console.log('─'.repeat(40));
    
    const knownPrograms: Record<string, string> = {
      'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA': 'SPL Token',
      'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb': 'Token-2022',
      '11111111111111111111111111111111': 'System Program',
      'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL': 'Associated Token',
      'ComputeBudget111111111111111111111111111111': 'Compute Budget',
      'Sysvar1nstructions1111111111111111111111111': 'Instructions Sysvar'
    };

    for (const [address, name] of Object.entries(knownPrograms)) {
      try {
        const pubkeyBytes = new PublicKey(address).toBytes();
        let found = false;
        
        for (let i = 0; i < binaryData.length - 32; i++) {
          let match = true;
          for (let j = 0; j < 32; j++) {
            if (binaryData[i + j] !== pubkeyBytes[j]) {
              match = false;
              break;
            }
          }
          if (match) {
            console.log(`   ✅ ${name}: ${address.slice(0, 12)}...`);
            found = true;
            break;
          }
        }
      } catch (e) {
        // Invalid pubkey format
      }
    }

    // Look for instruction parsers
    console.log('\n⚙️ LIKELY INSTRUCTIONS');
    console.log('─'.repeat(40));
    
    // Common instruction patterns in Solana programs
    const instructionHints = strings.filter(s => 
      s.includes('Instruction') || 
      s.includes('instruction') ||
      s.includes('ix_') ||
      s.includes('process_')
    );
    
    for (const hint of [...new Set(instructionHints)].slice(0, 15)) {
      console.log(`   - ${hint}`);
    }

    // Save raw binary for external decompilation
    const outputPath = `/tmp/program-${PROGRAM_DATA_ADDRESS.slice(0, 8)}.so`;
    fs.writeFileSync(outputPath, binaryData);
    console.log(`\n💾 Binary saved to: ${outputPath}`);
    console.log('   Use with: https://library.dedaub.com/decompile (upload .so file)');
    console.log('   Or: solana-bpf-disassembler');

  } else {
    console.log(`   Format: ❓ Unknown (not ELF)`);
    console.log(`   First 32 bytes hex: ${binaryData.slice(0, 32).toString('hex')}`);
  }

  // Final summary
  console.log('\n' + '═'.repeat(60));
  console.log('📊 DECOMPILATION SUMMARY');
  console.log('─'.repeat(40));
  console.log(`   Program is ${hasAuthority ? '⚠️ UPGRADEABLE' : '🔒 IMMUTABLE'}`);
  console.log(`   Binary size: ${(binaryData.length / 1024).toFixed(2)} KB`);
  console.log('\n   For full decompilation, upload the .so file to:');
  console.log('   → https://library.dedaub.com/decompile');
  console.log('   → https://ethervm.io/decompile (select BPF)');
  console.log('\n');
}

decompileProgram().catch(console.error);
