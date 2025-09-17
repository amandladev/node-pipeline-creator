import { Command } from 'commander';
import chalk from 'chalk';
import fs from 'fs';
import path from 'path';
import inquirer from 'inquirer';
import { spawn } from 'child_process';

interface ProjectConfig {
  name: string;
  template: string;
  version: string;
  created: string;
}

interface DeployConfig {
  stackName: string;
  account?: string;
  region: string;
  environment: string;
  bucketName?: string;
  repositoryName?: string;
  stages: PipelineStageConfig;
}

interface PipelineStageConfig {
  testing: TestingStageConfig;
  codeQuality: CodeQualityStageConfig;
  security: SecurityStageConfig;
  deploy: DeployStageConfig;
}

interface TestingStageConfig {
  enabled: boolean;
  unitTests: boolean;
  integrationTests: boolean;
  e2eTests: boolean;
  coverageThreshold: number;
}

interface CodeQualityStageConfig {
  enabled: boolean;
  sonarCloud: {
    enabled: boolean;
    projectKey?: string;
    organization?: string;
  };
  eslint: boolean;
  prettier: boolean;
}

interface SecurityStageConfig {
  enabled: boolean;
  dependencyCheck: boolean;
  secretsScanning: boolean;
  vulnerabilityScanning: boolean;
}

interface DeployStageConfig {
  enabled: boolean;
  environments: DeployEnvironment[];
  approvalRequired: boolean;
  blueGreen: boolean;
}

interface DeployEnvironment {
  name: string;
  type: 'ecs' | 'lambda' | 'ec2' | 's3';
  config: Record<string, any>;
}

export function deployCommand() {
  const cmd = new Command('deploy');
  
  cmd
    .description('Deploy pipeline to AWS using CDK with advanced stages')
    .option('-e, --environment <env>', 'Deployment environment', 'dev')
    .option('-r, --region <region>', 'AWS region', 'us-east-1')
    .option('-s, --stack-name <name>', 'Custom CDK stack name')
    .option('--dry-run', 'Show what would be deployed without actually deploying')
    .option('--skip-confirm', 'Skip confirmation prompts')
    .option('--enable-testing', 'Enable testing stage with unit/integration tests')
    .option('--enable-sonar', 'Enable SonarQube Cloud integration for code quality')
    .option('--sonar-project <key>', 'SonarCloud project key')
    .option('--sonar-org <org>', 'SonarCloud organization')
    .option('--enable-security', 'Enable security scanning stage')
    .option('--enable-deploy-stage', 'Enable deployment stage to environments')
    .option('--deploy-approval', 'Require manual approval for deployment')
    .option('--coverage-threshold <number>', 'Code coverage threshold percentage', '80')
    .action(async (options: any = {}) => {
      try {
        console.log(chalk.blue('🚀 AWS Pipeline Deployment'));
        console.log(chalk.blue('=========================\n'));

        // Step 1: Verify project configuration
        const projectConfig = await verifyProjectConfig();
        
        // Step 2: Check AWS credentials
        await verifyAwsCredentials();
        
        // Step 3: Prepare deployment configuration
        const deployConfig = await prepareDeployConfig(projectConfig, options);
        
        // Step 4: Check if CDK is bootstrapped
        await checkCdkBootstrap(deployConfig.region);
        
        // Step 5: Generate CDK stack
        await generateCdkStack(projectConfig, deployConfig);
        
        // Step 6: Show deployment plan
        if (!options.skipConfirm) {
          await showDeploymentPlan(deployConfig);
          const { confirm } = await inquirer.prompt([{
            type: 'confirm',
            name: 'confirm',
            message: 'Do you want to proceed with the deployment?',
            default: true
          }]);
          
          if (!confirm) {
            console.log(chalk.yellow('⚠️  Deployment cancelled by user'));
            return;
          }
        }
        
        // Step 7: Execute deployment
        if (options.dryRun) {
          console.log(chalk.cyan('🔍 Dry run - showing what would be deployed:'));
          await executeCdkDiff(deployConfig);
        } else {
          console.log(chalk.green('📦 Deploying infrastructure...'));
          await executeCdkDeploy(deployConfig);
        }

      } catch (error: any) {
        console.error(chalk.red('❌ Deployment failed:'), error.message);
        process.exit(1);
      }
    });

  return cmd;
}

async function verifyProjectConfig(): Promise<ProjectConfig> {
  console.log(chalk.gray('🔍 Verifying project configuration...'));
  
  const configPath = path.resolve('pipeline.config.json');
  if (!fs.existsSync(configPath)) {
    throw new Error('Not in a pipeline project directory. Run "pipeline init" first.');
  }

  const config: ProjectConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
  console.log(chalk.green(`✅ Project: ${config.name} (${config.template})`));
  
  return config;
}

async function verifyAwsCredentials(): Promise<void> {
  console.log(chalk.gray('🔍 Verifying AWS credentials...'));
  
  return new Promise((resolve, reject) => {
    const aws = spawn('aws', ['sts', 'get-caller-identity'], {
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let output = '';
    let errorOutput = '';

    aws.stdout.on('data', (data) => {
      output += data.toString();
    });

    aws.stderr.on('data', (data) => {
      errorOutput += data.toString();
    });

    aws.on('close', (code) => {
      if (code === 0) {
        const identity = JSON.parse(output);
        console.log(chalk.green(`✅ AWS Account: ${identity.Account} (${identity.Arn?.split('/').pop()})`));
        resolve();
      } else {
        console.error(chalk.red('❌ AWS credentials not configured'));
        console.log(chalk.gray('Run: aws configure'));
        reject(new Error(`AWS CLI error: ${errorOutput}`));
      }
    });

    aws.on('error', (error) => {
      console.error(chalk.red('❌ AWS CLI not found'));
      console.log(chalk.gray('Install AWS CLI: https://aws.amazon.com/cli/'));
      reject(error);
    });
  });
}

async function prepareDeployConfig(projectConfig: ProjectConfig, options: any): Promise<DeployConfig> {
  console.log(chalk.gray('⚙️  Preparing deployment configuration...'));
  
  const stackName = options.stackName || `${projectConfig.name}-pipeline-${options.environment}`;
  const bucketName = `${projectConfig.name}-pipeline-artifacts-${options.environment}`;
  const repositoryName = `${projectConfig.name}-${options.environment}`;

  // Configure pipeline stages based on options
  const stages: PipelineStageConfig = {
    testing: {
      enabled: options.enableTesting || false,
      unitTests: true,
      integrationTests: options.enableTesting || false,
      e2eTests: false,
      coverageThreshold: parseInt(options.coverageThreshold) || 80
    },
    codeQuality: {
      enabled: options.enableSonar || false,
      sonarCloud: {
        enabled: options.enableSonar || false,
        projectKey: options.sonarProject,
        organization: options.sonarOrg
      },
      eslint: true,
      prettier: true
    },
    security: {
      enabled: options.enableSecurity || false,
      dependencyCheck: options.enableSecurity || false,
      secretsScanning: options.enableSecurity || false,
      vulnerabilityScanning: options.enableSecurity || false
    },
    deploy: {
      enabled: options.enableDeployStage || false,
      environments: [
        {
          name: options.environment,
          type: getDeploymentType(projectConfig.template),
          config: {}
        }
      ],
      approvalRequired: options.deployApproval || false,
      blueGreen: false
    }
  };

  const deployConfig: DeployConfig = {
    stackName: stackName.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
    region: options.region,
    environment: options.environment,
    bucketName: bucketName.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
    repositoryName: repositoryName.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
    stages
  };

  console.log(chalk.green(`✅ Stack: ${deployConfig.stackName}`));
  console.log(chalk.green(`✅ Region: ${deployConfig.region}`));
  console.log(chalk.green(`✅ Environment: ${deployConfig.environment}`));
  
  // Show enabled stages
  console.log(chalk.blue('\n📋 Pipeline Stages Configuration:'));
  if (stages.testing.enabled) {
    console.log(chalk.green(`  ✅ Testing (Coverage: ${stages.testing.coverageThreshold}%)`));
  }
  if (stages.codeQuality.enabled) {
    console.log(chalk.green(`  ✅ Code Quality (SonarCloud: ${stages.codeQuality.sonarCloud.enabled})`));
  }
  if (stages.security.enabled) {
    console.log(chalk.green(`  ✅ Security Scanning`));
  }
  if (stages.deploy.enabled) {
    console.log(chalk.green(`  ✅ Deployment (Approval: ${stages.deploy.approvalRequired})`));
  }
  console.log('');

  return deployConfig;
}

function getDeploymentType(template: string): 'ecs' | 'lambda' | 'ec2' | 's3' {
  switch (template) {
    case 'nodejs-api':
    case 'python-api':
    case 'java-api':
      return 'ecs';
    case 'lambda-function':
    case 'serverless':
      return 'lambda';
    case 'react-app':
    case 'vue-app':
    case 'angular-app':
      return 's3';
    default:
      return 'ec2';
  }
}

async function checkCdkBootstrap(region: string): Promise<void> {
  console.log(chalk.gray('🔍 Checking CDK bootstrap...'));
  
  return new Promise((resolve, reject) => {
    const cdk = spawn('cdk', ['bootstrap', '--region', region], {
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let output = '';
    let errorOutput = '';

    cdk.stdout.on('data', (data) => {
      output += data.toString();
    });

    cdk.stderr.on('data', (data) => {
      errorOutput += data.toString();
    });

    cdk.on('close', (code) => {
      if (code === 0 || output.includes('already bootstrapped')) {
        console.log(chalk.green(`✅ CDK bootstrapped in ${region}`));
        resolve();
      } else {
        console.error(chalk.red(`❌ CDK bootstrap failed in ${region}`));
        reject(new Error(`CDK bootstrap error: ${errorOutput}`));
      }
    });

    cdk.on('error', (error) => {
      console.error(chalk.red('❌ AWS CDK not found'));
      console.log(chalk.gray('Install CDK: npm install -g aws-cdk'));
      reject(error);
    });
  });
}

async function generateCdkStack(projectConfig: ProjectConfig, deployConfig: DeployConfig): Promise<void> {
  console.log(chalk.gray('📝 Generating CDK stack...'));
  
  const cdkDir = path.resolve('cdk');
  const pipelineDir = path.resolve('pipeline');
  
  if (!fs.existsSync(cdkDir)) {
    fs.mkdirSync(cdkDir, { recursive: true });
  }
  if (!fs.existsSync(pipelineDir)) {
    fs.mkdirSync(pipelineDir, { recursive: true });
  }

  // Generate CDK app file
  const appContent = generateCdkApp(projectConfig, deployConfig);
  fs.writeFileSync(path.join(cdkDir, 'app.ts'), appContent);

  // Generate CDK stack file
  const stackContent = generateCdkStackFile(projectConfig, deployConfig);
  fs.writeFileSync(path.join(cdkDir, 'pipeline-stack.ts'), stackContent);

  // Generate package.json for CDK
  const packageJson = generateCdkPackageJson(projectConfig);
  fs.writeFileSync(path.join(cdkDir, 'package.json'), packageJson);

  // Generate tsconfig.json for CDK
  const tsConfig = generateCdkTsConfig();
  fs.writeFileSync(path.join(cdkDir, 'tsconfig.json'), tsConfig);

  // Generate buildspec files based on enabled stages
  await generateBuildspecFiles(deployConfig, pipelineDir);

  console.log(chalk.green('✅ CDK stack generated'));
}

function generateCdkApp(projectConfig: ProjectConfig, deployConfig: DeployConfig): string {
  return `#!/usr/bin/env node
import 'source-map-support/register';
import * as cdk from 'aws-cdk-lib';
import { PipelineStack } from './pipeline-stack';

const app = new cdk.App();

new PipelineStack(app, '${deployConfig.stackName}', {
  env: {
    region: '${deployConfig.region}',
  },
  projectName: '${projectConfig.name}',
  template: '${projectConfig.template}',
  environment: '${deployConfig.environment}',
  bucketName: '${deployConfig.bucketName}',
  repositoryName: '${deployConfig.repositoryName}',
  stages: ${JSON.stringify(deployConfig.stages, null, 2)}
});
`;
}

function generateCdkStackFile(projectConfig: ProjectConfig, deployConfig: DeployConfig): string {
  return generateAdvancedPipelineStack(projectConfig, deployConfig);
}

function generateAdvancedPipelineStack(_projectConfig: ProjectConfig, _deployConfig: DeployConfig): string {
  return `import * as cdk from 'aws-cdk-lib';
import * as codebuild from 'aws-cdk-lib/aws-codebuild';
import * as codecommit from 'aws-cdk-lib/aws-codecommit';
import * as codepipeline from 'aws-cdk-lib/aws-codepipeline';
import * as codepipeline_actions from 'aws-cdk-lib/aws-codepipeline-actions';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as ecr from 'aws-cdk-lib/aws-ecr';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as events_targets from 'aws-cdk-lib/aws-events-targets';
import { Construct } from 'constructs';

export interface PipelineStackProps extends cdk.StackProps {
  projectName: string;
  template: string;
  environment: string;
  bucketName?: string;
  repositoryName?: string;
  stages?: {
    testing?: {
      enabled: boolean;
      coverageThreshold?: number;
      unitTests?: boolean;
      integrationTests?: boolean;
      e2eTests?: boolean;
    };
    codeQuality?: {
      enabled: boolean;
      sonarCloud?: {
        enabled: boolean;
        projectKey?: string;
        organization?: string;
      };
    };
    security?: {
      enabled: boolean;
      dependencyCheck?: boolean;
      secretsScanning?: boolean;
      vulnerabilityScanning?: boolean;
    };
    deploy?: {
      enabled: boolean;
      approvalRequired?: boolean;
      environments?: Array<{
        name: string;
        type: 'ecs' | 'lambda' | 's3' | 'ec2';
        blueGreenDeployment?: boolean;
      }>;
    };
  };
}

export class PipelineStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: PipelineStackProps) {
    super(scope, id, props);

    const stages = props.stages || {
      testing: { enabled: false },
      codeQuality: { enabled: false },
      security: { enabled: false },
      deploy: { enabled: false }
    };

    // S3 Bucket for artifacts
    const artifactsBucket = new s3.Bucket(this, 'ArtifactsBucket', {
      bucketName: props.bucketName,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    // CodeCommit Repository
    const repository = new codecommit.Repository(this, 'Repository', {
      repositoryName: props.repositoryName || props.projectName,
      description: \`Repository for \${props.projectName} (\${props.template})\`,
    });

    // ECR Repository
    const ecrRepository = new ecr.Repository(this, 'ECRRepository', {
      repositoryName: props.repositoryName,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    // SNS Topic for notifications
    const notificationTopic = new sns.Topic(this, 'PipelineNotifications', {
      topicName: \`\${props.projectName}-pipeline-notifications\`,
      displayName: \`\${props.projectName} Pipeline Notifications\`,
    });

    // Build Projects
    const buildProject = this.createBuildProject(
      'BuildProject', 
      \`\${props.projectName}-build\`,
      repository, 
      ecrRepository, 
      'pipeline/buildspec.yml'
    );

    const testProject = stages.testing?.enabled ? this.createBuildProject(
      'TestProject',
      \`\${props.projectName}-test\`,
      repository,
      ecrRepository,
      'pipeline/buildspec-test.yml',
      {
        COVERAGE_THRESHOLD: { value: stages.testing.coverageThreshold?.toString() || '80' },
        RUN_UNIT_TESTS: { value: stages.testing.unitTests !== false ? 'true' : 'false' },
        RUN_INTEGRATION_TESTS: { value: stages.testing.integrationTests ? 'true' : 'false' },
        RUN_E2E_TESTS: { value: stages.testing.e2eTests ? 'true' : 'false' }
      }
    ) : null;

    const sonarProject = stages.codeQuality?.enabled && stages.codeQuality?.sonarCloud?.enabled ? 
      this.createBuildProject(
        'SonarProject',
        \`\${props.projectName}-sonar\`,
        repository,
        ecrRepository,
        'pipeline/buildspec-sonar.yml',
        {
          SONAR_PROJECT_KEY: { value: stages.codeQuality.sonarCloud.projectKey || '' },
          SONAR_ORGANIZATION: { value: stages.codeQuality.sonarCloud.organization || '' }
        }
      ) : null;

    const securityProject = stages.security?.enabled ? this.createBuildProject(
      'SecurityProject',
      \`\${props.projectName}-security\`,
      repository,
      ecrRepository,
      'pipeline/buildspec-security.yml',
      {
        RUN_DEPENDENCY_CHECK: { value: stages.security.dependencyCheck !== false ? 'true' : 'false' },
        RUN_SECRETS_SCAN: { value: stages.security.secretsScanning !== false ? 'true' : 'false' },
        RUN_VULNERABILITY_SCAN: { value: stages.security.vulnerabilityScanning !== false ? 'true' : 'false' }
      }
    ) : null;

    // Grant permissions
    [buildProject, testProject, sonarProject, securityProject]
      .filter(project => project !== null)
      .forEach(project => {
        artifactsBucket.grantReadWrite(project!);
        ecrRepository.grantPullPush(project!);
      });

    // Pipeline artifacts
    const sourceOutput = new codepipeline.Artifact();
    const buildOutput = new codepipeline.Artifact();
    const testOutput = new codepipeline.Artifact();

    // Build pipeline stages array
    const pipelineStages: codepipeline.StageProps[] = [
      {
        stageName: 'Source',
        actions: [
          new codepipeline_actions.CodeCommitSourceAction({
            actionName: 'SourceAction',
            repository: repository,
            output: sourceOutput,
          }),
        ],
      },
      {
        stageName: 'Build',
        actions: [
          new codepipeline_actions.CodeBuildAction({
            actionName: 'BuildAction',
            project: buildProject,
            input: sourceOutput,
            outputs: [buildOutput],
          }),
        ],
      }
    ];

    // Add Test stage if enabled
    if (stages.testing?.enabled && testProject) {
      const testActions: codepipeline_actions.Action[] = [
        new codepipeline_actions.CodeBuildAction({
          actionName: 'RunTests',
          project: testProject,
          input: sourceOutput,
          outputs: [testOutput],
          runOrder: 1,
        })
      ];

      pipelineStages.push({
        stageName: 'Test',
        actions: testActions,
      });
    }

    // Add Code Quality stage if enabled
    if (stages.codeQuality?.enabled) {
      const qualityActions: codepipeline_actions.Action[] = [];

      if (sonarProject) {
        qualityActions.push(
          new codepipeline_actions.CodeBuildAction({
            actionName: 'SonarAnalysis',
            project: sonarProject,
            input: sourceOutput,
            runOrder: 1,
          })
        );
      }

      if (qualityActions.length > 0) {
        pipelineStages.push({
          stageName: 'CodeQuality',
          actions: qualityActions,
        });
      }
    }

    // Add Security stage if enabled
    if (stages.security?.enabled && securityProject) {
      pipelineStages.push({
        stageName: 'Security',
        actions: [
          new codepipeline_actions.CodeBuildAction({
            actionName: 'SecurityScan',
            project: securityProject,
            input: sourceOutput,
            runOrder: 1,
          }),
        ],
      });
    }

    // Add Approval stage if deployment requires it
    if (stages.deploy?.enabled && stages.deploy?.approvalRequired) {
      pipelineStages.push({
        stageName: 'Approval',
        actions: [
          new codepipeline_actions.ManualApprovalAction({
            actionName: 'DeploymentApproval',
            additionalInformation: 'Please review the build, test, and security results before proceeding with deployment.',
            notificationTopic: notificationTopic,
          }),
        ],
      });
    }

    // Add Deploy stage if enabled
    if (stages.deploy?.enabled && stages.deploy?.environments?.length > 0) {
      const deployActions: codepipeline_actions.Action[] = [];

      stages.deploy.environments.forEach((env: any, index: number) => {
        const deployProject = this.createDeployProject(
          \`DeployProject\${env.name}\`,
          \`\${props.projectName}-deploy-\${env.name}\`,
          env.type,
          env.blueGreenDeployment
        );

        artifactsBucket.grantReadWrite(deployProject);
        
        deployActions.push(
          new codepipeline_actions.CodeBuildAction({
            actionName: \`Deploy\${env.name}\`,
            project: deployProject,
            input: buildOutput,
            runOrder: index + 1,
          })
        );

        // For S3 static site deployment
        if (env.type === 's3') {
          const websiteBucket = new s3.Bucket(this, \`WebsiteBucket\${env.name}\`, {
            bucketName: \`\${props.projectName}-\${env.name}-website\`.toLowerCase(),
            websiteIndexDocument: 'index.html',
            publicReadAccess: true,
            removalPolicy: cdk.RemovalPolicy.DESTROY,
            autoDeleteObjects: true,
          });

          new cdk.CfnOutput(this, \`WebsiteUrl\${env.name}\`, {
            value: websiteBucket.bucketWebsiteUrl,
            description: \`Website URL for \${env.name} environment\`,
          });
        }
      });

      if (deployActions.length > 0) {
        pipelineStages.push({
          stageName: 'Deploy',
          actions: deployActions,
        });
      }
    }

    // Create CodePipeline
    const pipeline = new codepipeline.Pipeline(this, 'Pipeline', {
      pipelineName: \`\${props.projectName}-pipeline\`,
      artifactBucket: artifactsBucket,
      stages: pipelineStages,
    });

    // Add CloudWatch Events for notifications
    pipeline.onStateChange('PipelineStateChange', {
      target: new events_targets.SnsTopic(notificationTopic),
      description: 'Pipeline state change notifications',
    });

    // Outputs
    new cdk.CfnOutput(this, 'RepositoryCloneUrl', {
      value: repository.repositoryCloneUrlHttp,
      description: 'Repository clone URL',
    });

    new cdk.CfnOutput(this, 'ECRRepositoryUri', {
      value: ecrRepository.repositoryUri,
      description: 'ECR Repository URI',
    });

    new cdk.CfnOutput(this, 'PipelineConsoleUrl', {
      value: \`https://\${this.region}.console.aws.amazon.com/codesuite/codepipeline/pipelines/\${pipeline.pipelineName}/view\`,
      description: 'Pipeline Console URL',
    });

    new cdk.CfnOutput(this, 'NotificationTopicArn', {
      value: notificationTopic.topicArn,
      description: 'SNS Topic ARN for pipeline notifications',
    });

    // Output stage configuration summary
    new cdk.CfnOutput(this, 'PipelineConfiguration', {
      value: JSON.stringify({
        testing: stages.testing?.enabled || false,
        codeQuality: stages.codeQuality?.enabled || false,
        security: stages.security?.enabled || false,
        deployment: stages.deploy?.enabled || false
      }),
      description: 'Pipeline stages configuration',
    });
  }

  private createBuildProject(
    id: string,
    projectName: string,
    repository: codecommit.Repository,
    ecrRepository: ecr.Repository,
    buildSpecPath: string,
    additionalEnvVars: Record<string, codebuild.BuildEnvironmentVariable> = {}
  ): codebuild.Project {
    const environmentVariables: Record<string, codebuild.BuildEnvironmentVariable> = {
      AWS_DEFAULT_REGION: { value: this.region },
      AWS_ACCOUNT_ID: { value: this.account },
      IMAGE_REPO_NAME: { value: ecrRepository.repositoryName },
      IMAGE_TAG: { value: 'latest' },
      ...additionalEnvVars,
    };

    return new codebuild.Project(this, id, {
      projectName,
      source: codebuild.Source.codeCommit({ repository }),
      environment: {
        buildImage: codebuild.LinuxBuildImage.STANDARD_7_0,
        privileged: true,
        environmentVariables,
      },
      buildSpec: codebuild.BuildSpec.fromSourceFilename(buildSpecPath),
    });
  }

  private createDeployProject(
    id: string, 
    projectName: string, 
    deploymentType: string,
    blueGreenDeployment: boolean = false
  ): codebuild.Project {
    const environmentVariables: Record<string, codebuild.BuildEnvironmentVariable> = {
      AWS_DEFAULT_REGION: { value: this.region },
      AWS_ACCOUNT_ID: { value: this.account },
      DEPLOYMENT_TYPE: { value: deploymentType },
      BLUE_GREEN_DEPLOYMENT: { value: blueGreenDeployment ? 'true' : 'false' },
    };

    return new codebuild.Project(this, id, {
      projectName,
      environment: {
        buildImage: codebuild.LinuxBuildImage.STANDARD_7_0,
        privileged: true,
        environmentVariables,
      },
      buildSpec: codebuild.BuildSpec.fromSourceFilename(\`pipeline/buildspec-deploy-\${deploymentType}.yml\`),
    });
  }
}
`;
}

async function generateBuildspecFiles(deployConfig: DeployConfig, pipelineDir: string): Promise<void> {
  console.log(chalk.gray('📝 Generating buildspec files...'));

  // Always generate basic buildspec
  const basicBuildspec = generateBasicBuildspec();
  fs.writeFileSync(path.join(pipelineDir, 'buildspec.yml'), basicBuildspec);

  // Generate buildspecs for enabled stages
  if (deployConfig.stages.testing.enabled) {
    const testBuildspec = generateTestBuildspec();
    fs.writeFileSync(path.join(pipelineDir, 'buildspec-test.yml'), testBuildspec);
    console.log(chalk.green('  ✓ Generated test buildspec'));
  }

  if (deployConfig.stages.codeQuality.enabled && deployConfig.stages.codeQuality.sonarCloud.enabled) {
    const sonarBuildspec = generateSonarBuildspec();
    fs.writeFileSync(path.join(pipelineDir, 'buildspec-sonar.yml'), sonarBuildspec);
    console.log(chalk.green('  ✓ Generated SonarCloud buildspec'));
  }

  if (deployConfig.stages.security.enabled) {
    const securityBuildspec = generateSecurityBuildspec();
    fs.writeFileSync(path.join(pipelineDir, 'buildspec-security.yml'), securityBuildspec);
    console.log(chalk.green('  ✓ Generated security buildspec'));
  }

  if (deployConfig.stages.deploy.enabled && deployConfig.stages.deploy.environments.length > 0) {
    for (const env of deployConfig.stages.deploy.environments) {
      const deployBuildspec = generateDeployBuildspec(env.type);
      fs.writeFileSync(path.join(pipelineDir, `buildspec-deploy-${env.type}.yml`), deployBuildspec);
      console.log(chalk.green(`  ✓ Generated ${env.type} deployment buildspec`));
    }
  }
}

function generateBasicBuildspec(): string {
  return `version: 0.2

phases:
  install:
    runtime-versions:
      nodejs: 18
    commands:
      - echo Installing dependencies...
      - npm ci

  pre_build:
    commands:
      - echo Logging in to Amazon ECR...
      - aws ecr get-login-password --region $AWS_DEFAULT_REGION | docker login --username AWS --password-stdin $AWS_ACCOUNT_ID.dkr.ecr.$AWS_DEFAULT_REGION.amazonaws.com

  build:
    commands:
      - echo Build started on \`date\`
      - echo Building the Docker image...
      - docker build -t $IMAGE_REPO_NAME:$IMAGE_TAG .
      - docker tag $IMAGE_REPO_NAME:$IMAGE_TAG $AWS_ACCOUNT_ID.dkr.ecr.$AWS_DEFAULT_REGION.amazonaws.com/$IMAGE_REPO_NAME:$IMAGE_TAG

  post_build:
    commands:
      - echo Build completed on \`date\`
      - echo Pushing the Docker image...
      - docker push $AWS_ACCOUNT_ID.dkr.ecr.$AWS_DEFAULT_REGION.amazonaws.com/$IMAGE_REPO_NAME:$IMAGE_TAG

artifacts:
  files:
    - '**/*'`;
}

function generateTestBuildspec(): string {
  return fs.readFileSync(path.resolve(__dirname, '../../templates/buildspec-test.yml.template'), 'utf-8');
}

function generateSonarBuildspec(): string {
  return fs.readFileSync(path.resolve(__dirname, '../../templates/buildspec-sonar.yml.template'), 'utf-8');
}

function generateSecurityBuildspec(): string {
  return fs.readFileSync(path.resolve(__dirname, '../../templates/buildspec-security.yml.template'), 'utf-8');
}

function generateDeployBuildspec(deploymentType: string): string {
  return fs.readFileSync(path.resolve(__dirname, `../../templates/buildspec-deploy-${deploymentType}.yml.template`), 'utf-8');
}

function generateCdkPackageJson(projectConfig: ProjectConfig): string {
  return JSON.stringify({
    name: `${projectConfig.name}-cdk`,
    version: "0.1.0",
    bin: {
      "app": "app.js"
    },
    scripts: {
      "build": "tsc",
      "watch": "tsc -w",
      "test": "jest",
      "cdk": "cdk"
    },
    devDependencies: {
      "@types/jest": "^29.4.0",
      "@types/node": "18.14.6",
      "jest": "^29.5.0",
      "ts-jest": "^29.0.5",
      "aws-cdk": "2.87.0",
      "ts-node": "^10.9.1",
      "typescript": "~4.9.5"
    },
    dependencies: {
      "aws-cdk-lib": "2.87.0",
      "constructs": "^10.0.0",
      "source-map-support": "^0.5.21"
    }
  }, null, 2);
}

function generateCdkTsConfig(): string {
  return JSON.stringify({
    compilerOptions: {
      target: "ES2020",
      module: "commonjs",
      lib: [
        "es2020"
      ],
      declaration: true,
      strict: true,
      noImplicitAny: true,
      strictNullChecks: true,
      noImplicitThis: true,
      alwaysStrict: true,
      noUnusedLocals: false,
      noUnusedParameters: false,
      noImplicitReturns: true,
      noFallthroughCasesInSwitch: false,
      inlineSourceMap: true,
      inlineSources: true,
      experimentalDecorators: true,
      strictPropertyInitialization: false,
      typeRoots: [
        "./node_modules/@types"
      ]
    },
    exclude: [
      "node_modules",
      "cdk.out"
    ]
  }, null, 2);
}

async function showDeploymentPlan(deployConfig: DeployConfig): Promise<void> {
  console.log(chalk.blue('\n📋 Deployment Plan'));
  console.log(chalk.blue('=================='));
  console.log(`${chalk.cyan('Stack Name:')} ${deployConfig.stackName}`);
  console.log(`${chalk.cyan('Environment:')} ${deployConfig.environment}`);
  console.log(`${chalk.cyan('Region:')} ${deployConfig.region}`);
  console.log(`${chalk.cyan('S3 Bucket:')} ${deployConfig.bucketName}`);
  console.log(`${chalk.cyan('Repository:')} ${deployConfig.repositoryName}`);
  
  console.log(chalk.blue('\n🏗️  Resources to be created:'));
  console.log(chalk.gray('  • S3 Bucket (artifacts storage)'));
  console.log(chalk.gray('  • CodeCommit Repository'));
  console.log(chalk.gray('  • ECR Repository (Docker images)'));
  console.log(chalk.gray('  • CodeBuild Project'));
  console.log(chalk.gray('  • CodePipeline'));
  console.log(chalk.gray('  • IAM Roles and Policies\n'));
}

async function executeCdkDiff(deployConfig: DeployConfig): Promise<void> {
  return new Promise((resolve, reject) => {
    const cdk = spawn('cdk', ['diff', deployConfig.stackName], {
      cwd: path.resolve('cdk'),
      stdio: 'inherit'
    });

    cdk.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`CDK diff failed with code ${code}`));
      }
    });

    cdk.on('error', reject);
  });
}

async function executeCdkDeploy(deployConfig: DeployConfig): Promise<void> {
  console.log(chalk.blue('⏳ Installing CDK dependencies...'));
  
  // Install CDK dependencies
  await new Promise<void>((resolve, reject) => {
    const npm = spawn('npm', ['install'], {
      cwd: path.resolve('cdk'),
      stdio: 'inherit'
    });

    npm.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`npm install failed with code ${code}`));
      }
    });

    npm.on('error', reject);
  });

  console.log(chalk.blue('🚀 Deploying CDK stack...'));
  
  // Deploy CDK stack
  return new Promise((resolve, reject) => {
    const cdk = spawn('cdk', ['deploy', deployConfig.stackName, '--require-approval', 'never'], {
      cwd: path.resolve('cdk'),
      stdio: 'inherit'
    });

    cdk.on('close', (code) => {
      if (code === 0) {
        console.log(chalk.green('\n🎉 Deployment completed successfully!'));
        console.log(chalk.cyan('Next steps:'));
        console.log(chalk.gray('1. Clone your repository and add your application code'));
        console.log(chalk.gray('2. Push your code to trigger the pipeline'));
        console.log(chalk.gray('3. Monitor the pipeline in the AWS Console'));
        resolve();
      } else {
        reject(new Error(`CDK deploy failed with code ${code}`));
      }
    });

    cdk.on('error', reject);
  });
}