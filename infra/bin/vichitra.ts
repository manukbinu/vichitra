import { App } from 'aws-cdk-lib';
import { loadConfig } from '../config/load-config.ts';
import { addStacks } from '../lib/app.ts';

/**
 * CDK entry point (cdk.json: `npx tsx bin/vichitra.ts`).
 *   -c stage=prod      which infra/config/<stage>.json to use (default prod)
 *   -c certOnly=true   synthesize only the us-east-1 certificate stack (deploy:infra --cert)
 * VICHITRA_BUDGET_EMAIL overrides config.budgetEmail (synth checks / CI).
 */
const app = new App();
const stage = String(app.node.tryGetContext('stage') ?? 'prod');
const certOnly = String(app.node.tryGetContext('certOnly') ?? 'false') === 'true';
const config = loadConfig(stage);

addStacks(app, { config, certOnly, account: config.account || process.env.CDK_DEFAULT_ACCOUNT });

app.synth();
