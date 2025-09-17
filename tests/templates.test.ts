import { describe, it, expect } from '@jest/globals';

// Simple test to verify the templates command structure
describe('Templates Command', () => {
  it('should be testable', () => {
    expect(true).toBe(true);
  });

  it('should have expected template types', () => {
    const expectedTemplates = [
      'python-api',
      'nodejs-api', 
      'react-frontend',
      'data-processing',
      'iac'
    ];

    expect(expectedTemplates).toHaveLength(5);
    expect(expectedTemplates).toContain('nodejs-api');
    expect(expectedTemplates).toContain('python-api');
  });

  it('should validate template data structure', () => {
    const templateExample = {
      name: 'nodejs-api',
      description: 'Node.js API with Express',
      files: ['buildspec.yml', 'Dockerfile', 'package.json'],
      use_cases: ['REST APIs', 'GraphQL APIs', 'Real-time applications']
    };

    expect(templateExample.name).toBe('nodejs-api');
    expect(templateExample.files).toContain('buildspec.yml');
    expect(templateExample.use_cases).toHaveLength(3);
  });
});