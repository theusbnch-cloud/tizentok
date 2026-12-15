'use strict';
// A TV usa um Chromium antigo: o userScript.js tem de ser ES5 puro
const fs = require('fs'), path = require('path'), acorn = require('acorn');
const file = path.join(__dirname, '..', 'userScript.js');
try {
  acorn.parse(fs.readFileSync(file, 'utf8'), { ecmaVersion: 5 });
  console.log('PASS: userScript.js is ES5');
} catch (e) {
  console.log('FAIL: not ES5 -', e.message);
  process.exit(1);
}
