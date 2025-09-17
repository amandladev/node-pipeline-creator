import { Command } from 'commander';
import chalk from 'chalk';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';

interface ProjectConfig {
  name: string;
  template: string;
  version: string;
}

interface LogOptions {
  follow?: boolean;
  lines?: string;
  buildOnly?: boolean;
  pipelineOnly?: boolean;
  service?: string;
}

export function logsCommand() {
  const cmd = new Command('logs');
  
  cmd
    .description('View pipeline logs from AWS CloudWatch')
    .option('-f, --follow', 'Follow log output (tail -f behavior)')
    .option('-n, --lines <number>', 'Number of lines to show', '50')
    .option('--build-only', 'Show only CodeBuild logs')
    .option('--pipeline-only', 'Show only CodePipeline logs')
    .option('-s, --service <service>', 'Specific service (codebuild|codepipeline)', 'all')
    .argument('[pipeline-name]', 'Pipeline name to view logs for (optional, will use project config if not provided)')
    .action(async (pipelineName?: string, options: LogOptions = {}) => {
      try {
        console.log(chalk.blue('🔍 AWS Pipeline Logs'));
        console.log(chalk.blue('===================='));
        
        // Verify project configuration if no pipeline name provided
        const projectConfig = pipelineName ? null : await verifyProjectConfig();
        const targetPipeline = pipelineName || (projectConfig ? `${projectConfig.name}-pipeline-dev` : null);
        
        if (!targetPipeline) {
          console.error(chalk.red('❌ No pipeline name provided and no project configuration found'));
          console.log(chalk.gray('Usage: logs [pipeline-name] or run from a project directory'));
          process.exit(1);
        }
        
        // Verify AWS credentials
        const awsReady = await verifyAwsCredentials();
        if (!awsReady) {
          console.error(chalk.red('❌ AWS credentials not configured'));
          console.log(chalk.yellow('Run: aws configure'));
          process.exit(1);
        }
        
        console.log(chalk.cyan(`📋 Pipeline: ${targetPipeline}`));
        console.log(chalk.gray(`📝 Lines: ${options.lines || '50'}`));
        
        if (options.follow) {
          console.log(chalk.gray('👀 Following logs (press Ctrl+C to stop)...'));
        }
        
        // Determine what logs to fetch
        const services = determineServices(options);
        console.log(chalk.cyan(`🔧 Services: ${services.join(', ')}\n`));
        
        // Fetch logs for each service
        for (const service of services) {
          await fetchServiceLogs(targetPipeline, service, options);
        }
        
      } catch (error) {
        console.error(chalk.red('❌ Error retrieving logs:'), error);
        process.exit(1);
      }
    });

  return cmd;
}

async function verifyProjectConfig(): Promise<ProjectConfig | null> {
  try {
    const configPath = path.resolve('.pipeline-creator.json');
    if (!fs.existsSync(configPath)) {
      return null;
    }
    const config: ProjectConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    return config;
  } catch (error) {
    console.error('Error reading project config:', error);
    return null;
  }
}

async function verifyAwsCredentials(): Promise<boolean> {
  return new Promise((resolve) => {
    const aws = spawn('aws', ['sts', 'get-caller-identity'], {
      stdio: 'pipe'
    });

    aws.on('close', (code) => {
      resolve(code === 0);
    });

    aws.on('error', () => {
      resolve(false);
    });
  });
}

function determineServices(options: LogOptions): string[] {
  if (options.buildOnly) return ['codebuild'];
  if (options.pipelineOnly) return ['codepipeline'];
  if (options.service && options.service !== 'all') {
    return [options.service];
  }
  return ['codebuild', 'codepipeline'];
}

async function fetchServiceLogs(pipelineName: string, service: string, options: LogOptions): Promise<void> {
  console.log(chalk.blue(`📊 ${service.toUpperCase()} Logs`));
  console.log(chalk.blue('─'.repeat(20)));
  
  switch (service) {
    case 'codebuild':
      await fetchCodeBuildLogs(pipelineName, options);
      break;
    case 'codepipeline':
      await fetchCodePipelineLogs(pipelineName, options);
      break;
    default:
      console.log(chalk.yellow(`⚠️  Unknown service: ${service}`));
  }
  
  console.log(''); // Empty line between services
}

async function fetchCodeBuildLogs(pipelineName: string, options: LogOptions): Promise<void> {
  const projectName = `${pipelineName.replace('-pipeline-dev', '')}-build`;
  
  // First, get the latest build
  console.log(chalk.gray(`🔍 Finding latest build for project: ${projectName}`));
  
  const builds = await getLatestBuilds(projectName, 1);
  if (builds.length === 0) {
    console.log(chalk.yellow('📭 No builds found for this project'));
    return;
  }
  
  const buildId = builds[0];
  console.log(chalk.cyan(`🏗️  Latest build: ${buildId}`));
  
  // Get logs for the build
  await fetchCloudWatchLogs(`/aws/codebuild/${projectName}`, buildId, options);
}

async function fetchCodePipelineLogs(pipelineName: string, _options: LogOptions): Promise<void> {
  console.log(chalk.gray(`🔍 Getting pipeline execution for: ${pipelineName}`));
  
  // Get the latest pipeline execution
  const executions = await getLatestPipelineExecutions(pipelineName, 1);
  if (executions.length === 0) {
    console.log(chalk.yellow('📭 No pipeline executions found'));
    return;
  }
  
  const executionId = executions[0];
  console.log(chalk.cyan(`⚡ Latest execution: ${executionId.substring(0, 8)}...`));
  
  // Pipeline logs are usually in CloudTrail, but for basic info we'll show execution events
  await fetchPipelineExecutionDetails(pipelineName, executionId);
}

async function getLatestBuilds(projectName: string, limit: number): Promise<string[]> {
  return new Promise((resolve, _reject) => {
    const aws = spawn('aws', [
      'codebuild', 'list-builds-for-project',
      '--project-name', projectName,
      '--sort-order', 'DESCENDING',
      '--max-items', limit.toString(),
      '--output', 'json'
    ], {
      stdio: 'pipe'
    });

    let output = '';
    aws.stdout.on('data', (data) => {
      output += data.toString();
    });

    aws.on('close', (code) => {
      if (code === 0) {
        try {
          const result = JSON.parse(output);
          resolve(result.ids || []);
        } catch (error) {
          console.error('Error parsing builds response:', error);
          resolve([]);
        }
      } else {
        resolve([]);
      }
    });

    aws.on('error', () => {
      resolve([]);
    });
  });
}

async function getLatestPipelineExecutions(pipelineName: string, limit: number): Promise<string[]> {
  return new Promise((resolve, _reject) => {
    const aws = spawn('aws', [
      'codepipeline', 'list-pipeline-executions',
      '--pipeline-name', pipelineName,
      '--max-items', limit.toString(),
      '--output', 'json'
    ], {
      stdio: 'pipe'
    });

    let output = '';
    aws.stdout.on('data', (data) => {
      output += data.toString();
    });

    aws.on('close', (code) => {
      if (code === 0) {
        try {
          const result = JSON.parse(output);
          const executions = result.pipelineExecutionSummaries || [];
          resolve(executions.map((exec: any) => exec.pipelineExecutionId));
        } catch (error) {
          console.error('Error parsing pipeline executions response:', error);
          resolve([]);
        }
      } else {
        resolve([]);
      }
    });

    aws.on('error', () => {
      resolve([]);
    });
  });
}

async function fetchCloudWatchLogs(logGroup: string, _buildId: string, options: LogOptions): Promise<void> {
  const args = [
    'logs', 'filter-log-events',
    '--log-group-name', logGroup,
    '--start-time', (Date.now() - 24 * 60 * 60 * 1000).toString(), // Last 24 hours
    '--max-items', options.lines || '50',
    '--output', 'text',
    '--query', 'events[*].[timestamp,message]'
  ];

  if (options.follow) {
    console.log(chalk.yellow('Note: Follow mode for CloudWatch logs requires manual refresh'));
    console.log(chalk.gray('Consider using: aws logs tail ' + logGroup + ' --follow\n'));
  }

  return new Promise((resolve, _reject) => {
    const aws = spawn('aws', args, {
      stdio: ['ignore', 'pipe', 'pipe']
    });

    aws.stdout?.on('data', (data: Buffer) => {
      const lines = data.toString().split('\n');
      for (const line of lines) {
        if (line.trim()) {
          const parts = line.split('\t');
          if (parts.length >= 2) {
            const timestamp = new Date(parseInt(parts[0])).toISOString();
            const message = parts.slice(1).join('\t');
            console.log(chalk.gray(`[${timestamp}]`), message);
          } else {
            console.log(line);
          }
        }
      }
    });

    aws.stderr?.on('data', (data: Buffer) => {
      const error = data.toString();
      if (error.includes('ResourceNotFoundException')) {
        console.log(chalk.yellow('📭 No logs found in CloudWatch for this build'));
      } else {
        console.error(chalk.red('AWS CLI error:'), error);
      }
    });

    aws.on('close', (_code: number | null) => {
      resolve();
    });

    aws.on('error', (error: Error) => {
      console.error(chalk.red('Error executing AWS CLI:'), error.message);
      resolve();
    });
  });
}

async function fetchPipelineExecutionDetails(pipelineName: string, executionId: string): Promise<void> {
  return new Promise((resolve, _reject) => {
    const aws = spawn('aws', [
      'codepipeline', 'get-pipeline-execution',
      '--pipeline-name', pipelineName,
      '--pipeline-execution-id', executionId,
      '--output', 'json'
    ], {
      stdio: 'pipe'
    });

    let output = '';
    aws.stdout.on('data', (data) => {
      output += data.toString();
    });

    aws.on('close', (code) => {
      if (code === 0) {
        try {
          const result = JSON.parse(output);
          const execution = result.pipelineExecution;
          
          console.log(chalk.cyan(`📊 Status: ${execution.status}`));
          console.log(chalk.gray(`🕒 Started: ${new Date(execution.creationTime).toLocaleString()}`));
          
          if (execution.lastUpdateTime) {
            console.log(chalk.gray(`🔄 Updated: ${new Date(execution.lastUpdateTime).toLocaleString()}`));
          }
          
          if (execution.statusSummary) {
            console.log(chalk.gray(`📝 Summary: ${execution.statusSummary}`));
          }
          
        } catch (error) {
          console.error('Error parsing pipeline execution details:', error);
          console.log(chalk.yellow('📭 Could not parse pipeline execution details'));
        }
      } else {
        console.log(chalk.yellow('📭 Could not retrieve pipeline execution details'));
      }
      resolve();
    });

    aws.on('error', () => {
      console.log(chalk.yellow('📭 Could not retrieve pipeline execution details'));
      resolve();
    });
  });
}