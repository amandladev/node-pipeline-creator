import { Command } from 'commander';
import chalk from 'chalk';
import fs from 'fs';
import path from 'path';

export function generateCommand() {
  const cmd = new Command('generate');
  
  cmd
    .description('Generate pipeline files from templates')
    .option('-t, --template <type>', 'Specific template to generate')
    .option('-o, --output <path>', 'Output directory', './pipeline')
    .action(async (options: any = {}) => {
      try {
        // Check if we're in a pipeline project
        const configPath = path.resolve('pipeline.config.json');
        if (!fs.existsSync(configPath)) {
          console.error(chalk.red('Error: Not in a pipeline project directory.'));
          console.log(chalk.gray('Run "pipeline init" first to initialize a project.'));
          process.exit(1);
        }

        // Read project config
        const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        const templateType = options.template || config.template;

        console.log(chalk.blue(`Generating ${templateType} pipeline files...`));

        // Create output directory
        const outputDir = path.resolve(options.output);
        fs.mkdirSync(outputDir, { recursive: true });

        // Generate basic pipeline structure based on template
        switch (templateType) {
          case 'python-api':
            await generatePythonAPI(outputDir);
            break;
          case 'nodejs-api':
            await generateNodejsAPI(outputDir);
            break;
          case 'react-frontend':
            await generateReactFrontend(outputDir);
            break;
          case 'data-processing':
            await generateDataProcessing(outputDir);
            break;
          case 'iac':
            await generateIaC(outputDir);
            break;
          default:
            throw new Error(`Unknown template type: ${templateType}`);
        }

        console.log(chalk.green('✅ Pipeline files generated successfully'));
        console.log(chalk.cyan(`📁 Output directory: ${outputDir}`));

      } catch (error) {
        console.error(chalk.red('Error generating pipeline:'), error);
        process.exit(1);
      }
    });

  return cmd;
}

async function generatePythonAPI(outputDir: string) {
  const files = [
    { name: 'buildspec.yml', content: getPythonBuildspec() },
    { name: 'Dockerfile', content: getPythonDockerfile() },
    { name: 'requirements.txt', content: 'flask==2.3.3\ngunicorn==21.2.0\n' }
  ];

  files.forEach(file => {
    fs.writeFileSync(path.join(outputDir, file.name), file.content);
    console.log(chalk.gray(`  ✓ Created ${file.name}`));
  });
}

async function generateNodejsAPI(outputDir: string) {
  const files = [
    { name: 'buildspec.yml', content: getNodejsBuildspec() },
    { name: 'Dockerfile', content: getNodejsDockerfile() },
    { name: 'package.json', content: getNodejsPackageJson() }
  ];

  files.forEach(file => {
    fs.writeFileSync(path.join(outputDir, file.name), file.content);
    console.log(chalk.gray(`  ✓ Created ${file.name}`));
  });
}

async function generateReactFrontend(outputDir: string) {
  const files = [
    { name: 'buildspec.yml', content: getReactBuildspec() },
    { name: 'Dockerfile', content: getReactDockerfile() }
  ];

  files.forEach(file => {
    fs.writeFileSync(path.join(outputDir, file.name), file.content);
    console.log(chalk.gray(`  ✓ Created ${file.name}`));
  });
}

async function generateDataProcessing(outputDir: string) {
  const files = [
    { name: 'buildspec.yml', content: getDataProcessingBuildspec() },
    { name: 'Dockerfile', content: getDataProcessingDockerfile() }
  ];

  files.forEach(file => {
    fs.writeFileSync(path.join(outputDir, file.name), file.content);
    console.log(chalk.gray(`  ✓ Created ${file.name}`));
  });
}

async function generateIaC(outputDir: string) {
  const files = [
    { name: 'buildspec.yml', content: getIaCBuildspec() },
    { name: 'main.tf', content: getTerraformMain() }
  ];

  files.forEach(file => {
    fs.writeFileSync(path.join(outputDir, file.name), file.content);
    console.log(chalk.gray(`  ✓ Created ${file.name}`));
  });
}

// Template content functions (basic examples)
function getPythonBuildspec() {
  return `version: 0.2

phases:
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
`;
}

function getPythonDockerfile() {
  return `FROM python:3.11-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 5000

CMD ["gunicorn", "--bind", "0.0.0.0:5000", "app:app"]
`;
}

function getNodejsBuildspec() {
  return `version: 0.2

phases:
  pre_build:
    commands:
      - echo Logging in to Amazon ECR...
      - aws ecr get-login-password --region $AWS_DEFAULT_REGION | docker login --username AWS --password-stdin $AWS_ACCOUNT_ID.dkr.ecr.$AWS_DEFAULT_REGION.amazonaws.com
      - npm install
  build:
    commands:
      - echo Build started on \`date\`
      - npm run build
      - echo Building the Docker image...
      - docker build -t $IMAGE_REPO_NAME:$IMAGE_TAG .
      - docker tag $IMAGE_REPO_NAME:$IMAGE_TAG $AWS_ACCOUNT_ID.dkr.ecr.$AWS_DEFAULT_REGION.amazonaws.com/$IMAGE_REPO_NAME:$IMAGE_TAG
  post_build:
    commands:
      - echo Build completed on \`date\`
      - echo Pushing the Docker image...
      - docker push $AWS_ACCOUNT_ID.dkr.ecr.$AWS_DEFAULT_REGION.amazonaws.com/$IMAGE_REPO_NAME:$IMAGE_TAG
`;
}

function getNodejsDockerfile() {
  return `FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY . .

EXPOSE 3000

CMD ["npm", "start"]
`;
}

function getNodejsPackageJson() {
  return `{
  "name": "pipeline-nodejs-api",
  "version": "1.0.0",
  "scripts": {
    "start": "node server.js",
    "build": "echo 'Build complete'"
  },
  "dependencies": {
    "express": "^4.18.0"
  }
}
`;
}

function getReactBuildspec() {
  return `version: 0.2

phases:
  pre_build:
    commands:
      - echo Installing dependencies...
      - npm install
  build:
    commands:
      - echo Build started on \`date\`
      - npm run build
  post_build:
    commands:
      - echo Build completed on \`date\`
      - echo Uploading to S3...
      - aws s3 sync build/ s3://$S3_BUCKET --delete
`;
}

function getReactDockerfile() {
  return `FROM node:18-alpine AS build

WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/build /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
`;
}

function getDataProcessingBuildspec() {
  return `version: 0.2

phases:
  pre_build:
    commands:
      - echo Installing dependencies...
      - pip install -r requirements.txt
  build:
    commands:
      - echo Processing data...
      - python process_data.py
  post_build:
    commands:
      - echo Data processing completed
`;
}

function getDataProcessingDockerfile() {
  return `FROM python:3.11-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

CMD ["python", "process_data.py"]
`;
}

function getIaCBuildspec() {
  return `version: 0.2

phases:
  pre_build:
    commands:
      - echo Installing Terraform...
      - terraform init
  build:
    commands:
      - echo Planning infrastructure...
      - terraform plan
      - echo Applying infrastructure...
      - terraform apply -auto-approve
`;
}

function getTerraformMain() {
  return `terraform {
  required_version = ">= 1.0"
  
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

variable "aws_region" {
  description = "AWS region"
  type        = string
  default     = "us-east-1"
}

# Add your infrastructure resources here
`;
}