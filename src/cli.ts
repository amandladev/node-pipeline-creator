#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import { initCommand } from './commands/init.js';
import { generateCommand } from './commands/generate.js';
import { statusCommand } from './commands/status.js';
import { templatesCommand } from './commands/templates.js';
import { deployCommand } from './commands/deploy.js';
import { logsCommand } from './commands/logs.js';
import { notificationsCommand } from './commands/notifications.js';

const program = new Command();

program
  .name('pipeline-node')
  .description('🚀 Pipeline Creator CLI - Node.js Edition')
  .version('0.1.0', '-v, --version', 'display version number');

// ASCII Art Banner
const banner = chalk.cyan(`
┌─────────────────────────────────────────────────────────────┐
│  🚀 Pipeline Creator CLI - Node.js Edition                  │
│  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━  │
│  Enterprise-grade CI/CD pipelines on AWS with intelligent   │
│  automation, powered by TypeScript and AWS CDK v2           │
└─────────────────────────────────────────────────────────────┘
`);

// Show banner for help command
program.on('--help', () => {
  console.log(banner);
  console.log(chalk.yellow('\n📚 Examples:'));
  console.log('  $ pipeline-node init                    # Initialize new pipeline');
  console.log('  $ pipeline-node templates list          # List available templates');
  console.log('  $ pipeline-node templates use react-app # Use React template');
  console.log('  $ pipeline-node generate                # Generate AWS infrastructure');
  console.log('  $ pipeline-node deploy                  # Deploy pipeline to AWS');
  console.log('  $ pipeline-node status                  # Check pipeline status');
  console.log();
});

// Commands
program.addCommand(initCommand());
program.addCommand(generateCommand());
program.addCommand(templatesCommand());
program.addCommand(deployCommand());
program.addCommand(statusCommand());
program.addCommand(logsCommand());
program.addCommand(notificationsCommand());

// Handle unknown commands
program.on('command:*', (operands) => {
  console.error(chalk.red(`❌ Unknown command: ${operands[0]}`));
  console.log(chalk.yellow('💡 Run "pipeline-node --help" to see available commands'));
  process.exitCode = 1;
});

// Show banner and parse arguments
if (process.argv.length <= 2) {
  console.log(banner);
  program.help();
} else {
  program.parse();
}