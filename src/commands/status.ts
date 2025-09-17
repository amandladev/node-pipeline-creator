import { Command } from 'commander';
import chalk from 'chalk';
import fs from 'fs';
import path from 'path';

export function statusCommand() {
  const cmd = new Command('status');
  
  cmd
    .description('Show pipeline project status')
    .action(async () => {
      try {
        console.log(chalk.blue('Pipeline Project Status'));
        console.log(chalk.blue('========================'));

        // Check if we're in a pipeline project
        const configPath = path.resolve('pipeline.config.json');
        if (!fs.existsSync(configPath)) {
          console.log(chalk.red('❌ Not in a pipeline project directory'));
          console.log(chalk.gray('Run "pipeline init" to initialize a project'));
          return;
        }

        // Read project config
        const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        
        console.log(chalk.green('✅ Pipeline project detected'));
        console.log(`${chalk.cyan('Name:')} ${config.name}`);
        console.log(`${chalk.cyan('Template:')} ${config.template}`);
        console.log(`${chalk.cyan('Version:')} ${config.version}`);
        console.log(`${chalk.cyan('Created:')} ${new Date(config.created).toLocaleDateString()}`);

        // Check for pipeline files
        const pipelineDir = path.resolve('pipeline');
        if (fs.existsSync(pipelineDir)) {
          console.log(chalk.green('✅ Pipeline files exist'));
          const files = fs.readdirSync(pipelineDir);
          files.forEach(file => {
            console.log(`  ${chalk.gray('- ' + file)}`);
          });
        } else {
          console.log(chalk.yellow('⚠️  No pipeline files found'));
          console.log(chalk.gray('Run "pipeline generate" to create pipeline files'));
        }

        // Check for common files
        const commonFiles = ['Dockerfile', 'buildspec.yml', 'requirements.txt', 'package.json'];
        const foundFiles = commonFiles.filter(file => fs.existsSync(path.resolve(file)));
        
        if (foundFiles.length > 0) {
          console.log(chalk.green(`✅ Found ${foundFiles.length} pipeline-related files`));
          foundFiles.forEach(file => {
            console.log(`  ${chalk.gray('- ' + file)}`);
          });
        }

      } catch (error) {
        console.error(chalk.red('Error checking status:'), error);
        process.exit(1);
      }
    });

  return cmd;
}