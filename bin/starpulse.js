#!/usr/bin/env node

'use strict';

const { CLI } = require('../src/cli');
const cli = new CLI();
cli.run().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
