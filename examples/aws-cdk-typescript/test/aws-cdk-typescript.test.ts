import * as cdk from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { AwsCdkTypescriptStack } from '../lib/aws-cdk-typescript-stack';

test('Counter function with a public URL is created', () => {
  const app = new cdk.App();
  const stack = new AwsCdkTypescriptStack(app, 'MyTestStack');
  const template = Template.fromStack(stack);

  template.hasResourceProperties('AWS::Lambda::Function', {
    Runtime: 'nodejs24.x',
    Handler: 'index.handler',
  });
  template.hasResourceProperties('AWS::Lambda::Url', {
    AuthType: 'NONE',
  });
});
