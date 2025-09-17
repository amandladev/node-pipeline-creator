import { Command } from 'commander';
import chalk from 'chalk';

const TEMPLATES = [
  {
    name: 'python-api',
    description: 'Python API with Flask/FastAPI',
    files: ['buildspec.yml', 'Dockerfile', 'requirements.txt'],
    use_cases: ['REST APIs', 'Microservices', 'Web applications']
  },
  {
    name: 'nodejs-api',
    description: 'Node.js API with Express',
    files: ['buildspec.yml', 'Dockerfile', 'package.json'],
    use_cases: ['REST APIs', 'GraphQL APIs', 'Real-time applications']
  },
  {
    name: 'react-frontend',
    description: 'React frontend application',
    files: ['buildspec.yml', 'Dockerfile'],
    use_cases: ['Single Page Applications', 'Web dashboards', 'Progressive Web Apps']
  },
  {
    name: 'data-processing',
    description: 'Data processing and analytics',
    files: ['buildspec.yml', 'Dockerfile', 'requirements.txt'],
    use_cases: ['ETL pipelines', 'Data analysis', 'Batch processing']
  },
  {
    name: 'iac',
    description: 'Infrastructure as Code with Terraform',
    files: ['buildspec.yml', 'main.tf'],
    use_cases: ['Infrastructure deployment', 'Resource management', 'DevOps automation']
  }
];

export function templatesCommand() {
  const cmd = new Command('templates');
  
  cmd
    .description('List and manage pipeline templates')
    .option('-d, --details', 'Show detailed template information')
    .action(async (options: any = {}) => {
      try {
        console.log(chalk.blue('Available Pipeline Templates'));
        console.log(chalk.blue('============================='));

        TEMPLATES.forEach((template, index) => {
          console.log('\n' + chalk.cyan(`${index + 1}. ${template.name}`));
          console.log(`   ${template.description}`);
          
          if (options.details) {
            console.log(`   ${chalk.gray('Files:')} ${template.files.join(', ')}`);
            console.log(`   ${chalk.gray('Use cases:')} ${template.use_cases.join(', ')}`);
          }
        });

        if (!options.details) {
          console.log(chalk.gray('\nUse --details flag to see more information about each template'));
        }

        console.log(chalk.gray('\nTo use a template:'));
        console.log(chalk.gray('  pipeline init my-project --template <template-name>'));

      } catch (error) {
        console.error(chalk.red('Error listing templates:'), error);
        process.exit(1);
      }
    });

  return cmd;
}