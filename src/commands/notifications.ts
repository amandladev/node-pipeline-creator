import { Command } from 'commander';
import chalk from 'chalk';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import inquirer from 'inquirer';

interface ProjectConfig {
  name: string;
  template: string;
  version: string;
}

interface NotificationConfig {
  enabled: boolean;
  channels: NotificationChannel[];
  snsTopicArn?: string;
  events: NotificationEvent[];
}

interface NotificationChannel {
  type: 'email' | 'slack' | 'teams' | 'webhook';
  endpoint: string;
  name: string;
  subscriptionArn?: string;
}

interface NotificationEvent {
  source: 'codepipeline' | 'codebuild';
  state: 'started' | 'succeeded' | 'failed' | 'cancelled';
  enabled: boolean;
}

interface NotificationOptions {
  enable?: boolean;
  disable?: boolean;
  channel?: string;
  email?: string;
  webhook?: string;
  list?: boolean;
  remove?: string;
  events?: string;
}

export function notificationsCommand() {
  const cmd = new Command('notifications');
  
  cmd
    .description('Manage pipeline notifications using AWS SNS')
    .option('-e, --enable', 'Enable notifications (creates SNS topic if needed)')
    .option('-d, --disable', 'Disable notifications (preserves configuration)')
    .option('-c, --channel <type>', 'Add notification channel (email, slack, teams, webhook)')
    .option('--email <email>', 'Email address for email notifications')
    .option('--webhook <url>', 'Webhook URL for custom notifications')
    .option('-l, --list', 'List current notification configuration')
    .option('-r, --remove <name>', 'Remove notification channel by name')
    .option('--events <events>', 'Comma-separated list of events to notify on (default: failed)')
    .action(async (options: NotificationOptions = {}) => {
      try {
        console.log(chalk.blue('🔔 Pipeline Notifications'));
        console.log(chalk.blue('=========================='));
        
        // Verify project configuration
        const projectConfig = await verifyProjectConfig();
        if (!projectConfig) {
          console.error(chalk.red('❌ No project configuration found'));
          console.log(chalk.gray('Run this command from a project directory or after running init'));
          process.exit(1);
        }
        
        // Verify AWS credentials
        const awsReady = await verifyAwsCredentials();
        if (!awsReady) {
          console.error(chalk.red('❌ AWS credentials not configured'));
          console.log(chalk.yellow('Run: aws configure'));
          process.exit(1);
        }
        
        console.log(chalk.cyan(`📦 Project: ${projectConfig.name}\n`));
        
        // Load existing notification configuration
        let notificationConfig = await loadNotificationConfig();
        
        if (options.list) {
          await displayNotificationConfig(notificationConfig);
          return;
        }
        
        if (options.enable) {
          notificationConfig = await enableNotifications(projectConfig, notificationConfig);
        } else if (options.disable) {
          notificationConfig = await disableNotifications(notificationConfig);
        }
        
        if (options.channel) {
          notificationConfig = await addNotificationChannel(
            projectConfig,
            notificationConfig,
            options.channel,
            options
          );
        }
        
        if (options.remove) {
          notificationConfig = await removeNotificationChannel(
            notificationConfig,
            options.remove
          );
        }
        
        if (options.events) {
          notificationConfig = await configureNotificationEvents(
            notificationConfig,
            options.events
          );
        }
        
        // If no specific options, show current configuration
        if (!options.enable && !options.disable && !options.channel && !options.remove && !options.events) {
          await displayNotificationConfig(notificationConfig);
        }
        
        // Save updated configuration
        await saveNotificationConfig(notificationConfig);
        
      } catch (error) {
        console.error(chalk.red('❌ Error managing notifications:'), error);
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

async function loadNotificationConfig(): Promise<NotificationConfig> {
  const configPath = path.resolve('.pipeline-notifications.json');
  
  if (!fs.existsSync(configPath)) {
    return {
      enabled: false,
      channels: [],
      events: [
        { source: 'codepipeline', state: 'failed', enabled: true },
        { source: 'codebuild', state: 'failed', enabled: true }
      ]
    };
  }
  
  try {
    return JSON.parse(fs.readFileSync(configPath, 'utf-8'));
  } catch (error) {
    console.error('Error reading notification config:', error);
    return {
      enabled: false,
      channels: [],
      events: [
        { source: 'codepipeline', state: 'failed', enabled: true },
        { source: 'codebuild', state: 'failed', enabled: true }
      ]
    };
  }
}

async function saveNotificationConfig(config: NotificationConfig): Promise<void> {
  const configPath = path.resolve('.pipeline-notifications.json');
  
  try {
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
  } catch (error) {
    console.error('Error saving notification config:', error);
    throw error;
  }
}

async function displayNotificationConfig(config: NotificationConfig): Promise<void> {
  console.log(chalk.blue('📊 Current Configuration'));
  console.log(chalk.blue('─'.repeat(25)));
  
  console.log(`${chalk.cyan('Status:')} ${config.enabled ? chalk.green('Enabled') : chalk.red('Disabled')}`);
  
  if (config.snsTopicArn) {
    console.log(`${chalk.cyan('SNS Topic:')} ${config.snsTopicArn}`);
  }
  
  console.log(`\n${chalk.cyan('Notification Channels:')} ${config.channels.length}`);
  if (config.channels.length > 0) {
    config.channels.forEach((channel, index) => {
      const status = channel.subscriptionArn ? chalk.green('✓ Active') : chalk.yellow('⚠ Pending');
      console.log(`  ${index + 1}. ${channel.name} (${channel.type}) - ${status}`);
      console.log(`     ${chalk.gray(channel.endpoint)}`);
    });
  } else {
    console.log(chalk.gray('  No channels configured'));
  }
  
  console.log(`\n${chalk.cyan('Notification Events:')}`);
  const enabledEvents = config.events.filter(event => event.enabled);
  if (enabledEvents.length > 0) {
    enabledEvents.forEach(event => {
      console.log(`  ${chalk.green('✓')} ${event.source} ${event.state}`);
    });
  } else {
    console.log(chalk.gray('  No events configured'));
  }
}

async function enableNotifications(
  projectConfig: ProjectConfig,
  config: NotificationConfig
): Promise<NotificationConfig> {
  console.log(chalk.blue('🔧 Enabling notifications...\n'));
  
  // Create SNS topic if it doesn't exist
  if (!config.snsTopicArn) {
    console.log(chalk.gray('Creating SNS topic...'));
    const topicName = `${projectConfig.name}-pipeline-notifications`;
    const topicArn = await createSNSTopic(topicName);
    
    if (topicArn) {
      config.snsTopicArn = topicArn;
      console.log(chalk.green(`✅ Created SNS topic: ${topicName}`));
    } else {
      console.error(chalk.red('❌ Failed to create SNS topic'));
      throw new Error('Failed to create SNS topic');
    }
  }
  
  config.enabled = true;
  console.log(chalk.green('✅ Notifications enabled'));
  
  return config;
}

async function disableNotifications(config: NotificationConfig): Promise<NotificationConfig> {
  console.log(chalk.blue('🔧 Disabling notifications...\n'));
  
  config.enabled = false;
  console.log(chalk.yellow('⚠️  Notifications disabled (configuration preserved)'));
  console.log(chalk.gray('Use --enable to re-enable with existing configuration'));
  
  return config;
}

async function addNotificationChannel(
  projectConfig: ProjectConfig,
  config: NotificationConfig,
  channelType: string,
  options: NotificationOptions
): Promise<NotificationConfig> {
  console.log(chalk.blue(`🔧 Adding ${channelType} notification channel...\n`));
  
  // Ensure notifications are enabled and SNS topic exists
  if (!config.enabled || !config.snsTopicArn) {
    config = await enableNotifications(projectConfig, config);
  }
  
  // Validate channel type
  const validChannelTypes = ['email', 'slack', 'teams', 'webhook'];
  if (!validChannelTypes.includes(channelType)) {
    console.error(chalk.red(`❌ Unsupported channel type: ${channelType}`));
    console.log(chalk.gray(`Valid types: ${validChannelTypes.join(', ')}`));
    return config;
  }
  
  let endpoint = '';
  let channelName = '';
  
  switch (channelType) {
    case 'email':
      endpoint = options.email || await promptForEmail();
      channelName = `Email (${endpoint})`;
      break;
    case 'webhook':
      endpoint = options.webhook || await promptForWebhook();
      channelName = `Webhook (${new URL(endpoint).hostname})`;
      break;
    case 'slack':
    case 'teams':
      endpoint = options.webhook || await promptForWebhook();
      channelName = `${channelType.charAt(0).toUpperCase() + channelType.slice(1)} (${new URL(endpoint).hostname})`;
      break;
    default:
      console.error(chalk.red(`❌ Unsupported channel type: ${channelType}`));
      return config;
  }
  
  // Check if channel already exists
  const existingChannel = config.channels.find(ch => ch.endpoint === endpoint);
  if (existingChannel) {
    console.log(chalk.yellow(`⚠️  Channel already exists: ${existingChannel.name}`));
    return config;
  }
  
  // Subscribe to SNS topic
  const subscriptionArn = await subscribeToSNSTopic(config.snsTopicArn!, channelType, endpoint);
  
  const channel: NotificationChannel = {
    type: channelType as 'email' | 'slack' | 'teams' | 'webhook',
    endpoint,
    name: channelName
  };
  
  if (subscriptionArn) {
    channel.subscriptionArn = subscriptionArn;
  }
  
  config.channels.push(channel);
  
  if (subscriptionArn) {
    console.log(chalk.green(`✅ Added notification channel: ${channelName}`));
    if (channelType === 'email') {
      console.log(chalk.yellow('📧 Please check your email and confirm the subscription'));
    }
  } else {
    console.error(chalk.red(`❌ Failed to add notification channel: ${channelName}`));
  }
  
  return config;
}

async function removeNotificationChannel(
  config: NotificationConfig,
  channelName: string
): Promise<NotificationConfig> {
  console.log(chalk.blue(`🔧 Removing notification channel: ${channelName}...\n`));
  
  const channelIndex = config.channels.findIndex(ch => 
    ch.name.includes(channelName) || ch.endpoint === channelName
  );
  
  if (channelIndex === -1) {
    console.log(chalk.yellow(`⚠️  Channel not found: ${channelName}`));
    return config;
  }
  
  const channel = config.channels[channelIndex];
  
  // Unsubscribe from SNS topic
  if (channel.subscriptionArn) {
    const success = await unsubscribeFromSNSTopic(channel.subscriptionArn);
    if (success) {
      console.log(chalk.green(`✅ Unsubscribed from SNS: ${channel.name}`));
    } else {
      console.log(chalk.yellow(`⚠️  Could not unsubscribe from SNS: ${channel.name}`));
    }
  }
  
  config.channels.splice(channelIndex, 1);
  console.log(chalk.green(`✅ Removed notification channel: ${channel.name}`));
  
  return config;
}

async function configureNotificationEvents(
  config: NotificationConfig,
  eventsString: string
): Promise<NotificationConfig> {
  console.log(chalk.blue('🔧 Configuring notification events...\n'));
  
  const requestedEvents = eventsString.split(',').map(e => e.trim());
  
  // Reset all events to disabled
  config.events.forEach(event => {
    event.enabled = false;
  });
  
  // Enable requested events
  requestedEvents.forEach(eventStr => {
    const parts = eventStr.split(':');
    const source = parts[0] as 'codepipeline' | 'codebuild';
    const state = (parts[1] || 'failed') as 'started' | 'succeeded' | 'failed' | 'cancelled';
    
    const event = config.events.find(e => e.source === source && e.state === state);
    if (event) {
      event.enabled = true;
      console.log(chalk.green(`✅ Enabled: ${source} ${state}`));
    } else {
      // Add new event
      config.events.push({ source, state, enabled: true });
      console.log(chalk.green(`✅ Added: ${source} ${state}`));
    }
  });
  
  return config;
}

async function promptForEmail(): Promise<string> {
  const answer = await inquirer.prompt([
    {
      type: 'input',
      name: 'email',
      message: 'Enter email address for notifications:',
      validate: (input: string) => {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(input) || 'Please enter a valid email address';
      }
    }
  ]);
  return answer.email;
}

async function promptForWebhook(): Promise<string> {
  const answer = await inquirer.prompt([
    {
      type: 'input',
      name: 'webhook',
      message: 'Enter webhook URL:',
      validate: (input: string) => {
        try {
          new URL(input);
          return true;
        } catch {
          return 'Please enter a valid URL';
        }
      }
    }
  ]);
  return answer.webhook;
}

async function createSNSTopic(topicName: string): Promise<string | null> {
  return new Promise((resolve) => {
    const aws = spawn('aws', [
      'sns', 'create-topic',
      '--name', topicName,
      '--output', 'json'
    ], {
      stdio: 'pipe'
    });

    let output = '';
    aws.stdout?.on('data', (data: Buffer) => {
      output += data.toString();
    });

    aws.on('close', (code) => {
      if (code === 0) {
        try {
          const result = JSON.parse(output);
          resolve(result.TopicArn);
        } catch (error) {
          console.error('Error parsing SNS response:', error);
          resolve(null);
        }
      } else {
        resolve(null);
      }
    });

    aws.on('error', () => {
      resolve(null);
    });
  });
}

async function subscribeToSNSTopic(
  topicArn: string,
  protocol: string,
  endpoint: string
): Promise<string | null> {
  // Map channel types to SNS protocols
  const protocolMap: { [key: string]: string } = {
    'email': 'email',
    'webhook': 'https',
    'slack': 'https',
    'teams': 'https'
  };
  
  const snsProtocol = protocolMap[protocol] || protocol;
  
  return new Promise((resolve) => {
    const aws = spawn('aws', [
      'sns', 'subscribe',
      '--topic-arn', topicArn,
      '--protocol', snsProtocol,
      '--notification-endpoint', endpoint,
      '--output', 'json'
    ], {
      stdio: 'pipe'
    });

    let output = '';
    aws.stdout?.on('data', (data: Buffer) => {
      output += data.toString();
    });

    aws.on('close', (code) => {
      if (code === 0) {
        try {
          const result = JSON.parse(output);
          resolve(result.SubscriptionArn);
        } catch (error) {
          console.error('Error parsing SNS subscription response:', error);
          resolve(null);
        }
      } else {
        resolve(null);
      }
    });

    aws.on('error', () => {
      resolve(null);
    });
  });
}

async function unsubscribeFromSNSTopic(subscriptionArn: string): Promise<boolean> {
  return new Promise((resolve) => {
    const aws = spawn('aws', [
      'sns', 'unsubscribe',
      '--subscription-arn', subscriptionArn
    ], {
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