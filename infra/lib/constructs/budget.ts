import * as budgets from 'aws-cdk-lib/aws-budgets';
import { Construct } from 'constructs';

export interface CostBudgetProps {
  stage: string;
  nameSuffix: string;
  email: string;
  monthlyUsd: number;
}

/** Synth fails without a budget email: a cost alert that reaches nobody is not an alert. */
export function requireBudgetEmail(stage: string, email: string): void {
  if (!email.trim())
    throw new Error(
      `budgetEmail is empty in infra/config/${stage}.json. Set it (or the VICHITRA_BUDGET_EMAIL ` +
        'environment variable) so AWS cost alerts reach someone, then run synth/deploy again.',
    );
}

/** Monthly cost alert: email at 80% of actual spend and when the forecast passes 100%. */
export class CostBudget extends Construct {
  constructor(scope: Construct, id: string, props: CostBudgetProps) {
    super(scope, id);
    requireBudgetEmail(props.stage, props.email);
    const subscribers = [{ subscriptionType: 'EMAIL', address: props.email }];
    new budgets.CfnBudget(this, 'Budget', {
      budget: {
        budgetName: `vichitra-${props.stage}-${props.nameSuffix}-monthly`,
        budgetType: 'COST',
        timeUnit: 'MONTHLY',
        budgetLimit: { amount: props.monthlyUsd, unit: 'USD' },
      },
      notificationsWithSubscribers: [
        {
          notification: {
            notificationType: 'ACTUAL',
            comparisonOperator: 'GREATER_THAN',
            threshold: 80,
            thresholdType: 'PERCENTAGE',
          },
          subscribers,
        },
        {
          notification: {
            notificationType: 'FORECASTED',
            comparisonOperator: 'GREATER_THAN',
            threshold: 100,
            thresholdType: 'PERCENTAGE',
          },
          subscribers,
        },
      ],
    });
  }
}
