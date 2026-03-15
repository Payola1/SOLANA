#!/usr/bin/env node
/**
 * Quick analysis of obfuscation scope
 */
const fs = require('fs');
const path = require('path');

const COMPETITOR_JS = path.resolve(__dirname, '../../discord work/kmno-lend-analysis/extracted-js/index.js');
const c = fs.readFileSync(COMPETITOR_JS, 'utf8');

console.log('File size:', c.length, 'chars');
console.log('');

const patterns = {
  'Array refs (蛚[N])': (c.match(/蛚\[\d+\]/g) || []).length,
  'Max array index': Math.max(...(c.match(/蛚\[(\d+)\]/g) || []).map(m => parseInt(m.match(/\d+/)[0]))),
  'String concat (蛚+蛚)': (c.match(/蛚\[\d+\]\+蛚\[\d+\]/g) || []).length,
  'Global accessor 彰()': (c.match(/彰\(蛚\[\d+\]/g) || []).length,
  'CSS templates (嵍`)': (c.match(/嵍`/g) || []).length,
  'HTML templates (犻`)': (c.match(/犻`/g) || []).length,
  'Component regs (蓚)': (c.match(/蓚\(/g) || []).length,
  'Class extends': (c.match(/class\s+\S+\s+extends/g) || []).length,
  'addEventListener': (c.match(/addEventListener/g) || []).length,
  'postMessage': (c.match(/postMessage/g) || []).length,
  'fetch(': (c.match(/fetch\(/g) || []).length,
  'URLs (http)': (c.match(/https?:\/\/[^\s"'`]+/g) || []).length,
  'window.open': (c.match(/window\.open|蛚\[458\]/g) || []).length,
};

Object.entries(patterns).forEach(([k, v]) => console.log(`  ${k}: ${v}`));
