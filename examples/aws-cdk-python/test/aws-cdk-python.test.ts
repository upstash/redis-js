import * as cdk from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { AwsCdkPythonStack } from '../lib/aws-cdk-python-stack';

test('Counter function with a public URL is created', () => {
  const app = new cdk.App({
    // Skip bundling, so the test does not need Docker
    context: { 'aws:cdk:bundling-stacks': [] },
  });
  const stack = new AwsCdkPythonStack(app, 'MyTestStack');
  const template = Template.fromStack(stack);

  template.hasResourceProperties('AWS::Lambda::Function', {
    Runtime: 'python3.14',
    Handler: 'index.handler',
  });
  template.hasResourceProperties('AWS::Lambda::Url', {
    AuthType: 'NONE',
  });
});
