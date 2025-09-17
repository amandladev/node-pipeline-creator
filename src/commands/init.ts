import { Command } from 'commander';
import inquirer from 'inquirer';
import chalk from 'chalk';
import fs from 'fs';
import path from 'path';

export function initCommand() {
  const cmd = new Command('init');
  
  cmd
    .description('Initialize a new pipeline project')
    .argument('[name]', 'Project name')
    .option('-t, --template <type>', 'Pipeline template type')
    .option('-f, --force', 'Overwrite existing files')
    .action(async (name?: string, options: any = {}) => {
      try {
        let projectName = name;
        let templateType = options.template;

        // If no name provided, ask for it
        if (!projectName) {
          const { name } = await inquirer.prompt([{
            type: 'input',
            name: 'name',
            message: 'What is the project name?',
            validate: (input: string) => input.trim() !== '' || 'Project name is required'
          }]);
          projectName = name;
        }

        // If no template provided, ask for it
        if (!templateType) {
          const { template } = await inquirer.prompt([{
            type: 'list',
            name: 'template',
            message: 'Select a pipeline template:',
            choices: [
              { name: 'Basic Python API', value: 'python-api' },
              { name: 'Node.js API', value: 'nodejs-api' },
              { name: 'React Frontend', value: 'react-frontend' },
              { name: 'Data Processing', value: 'data-processing' },
              { name: 'Infrastructure as Code', value: 'iac' }
            ]
          }]);
          templateType = template;
        }

        const projectPath = path.resolve(projectName!);

        // Check if directory exists
        if (fs.existsSync(projectPath) && !options.force) {
          const { overwrite } = await inquirer.prompt([{
            type: 'confirm',
            name: 'overwrite',
            message: `Directory ${projectName} already exists. Overwrite?`,
            default: false
          }]);
          
          if (!overwrite) {
            console.log(chalk.yellow('Initialization cancelled.'));
            return;
          }
        }

        // Create project directory
        fs.mkdirSync(projectPath, { recursive: true });

        // Create basic project structure
        const configPath = path.join(projectPath, 'pipeline.config.json');
        const config = {
          name: projectName,
          template: templateType,
          version: '1.0.0',
          created: new Date().toISOString()
        };

        fs.writeFileSync(configPath, JSON.stringify(config, null, 2));

        console.log(chalk.green(`✅ Project ${projectName} initialized with ${templateType} template`));
        console.log(chalk.cyan(`📁 Created at: ${projectPath}`));
        console.log(chalk.gray('\nNext steps:'));
        console.log(chalk.gray(`  cd ${projectName}`));
        console.log(chalk.gray('  pipeline generate'));

      } catch (error) {
        console.error(chalk.red('Error initializing project:'), error);
        process.exit(1);
      }
    });

  return cmd;
}