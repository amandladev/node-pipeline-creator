import { jest } from '@jest/globals';

export const mockInquirer = {
  prompt: jest.fn()
};

export const mockChalk = {
  blue: jest.fn((text: string) => text),
  green: jest.fn((text: string) => text),
  red: jest.fn((text: string) => text),
  yellow: jest.fn((text: string) => text),
  cyan: jest.fn((text: string) => text),
  gray: jest.fn((text: string) => text)
};

export const mockFs = {
  existsSync: jest.fn(),
  mkdirSync: jest.fn(),
  writeFileSync: jest.fn(),
  readFileSync: jest.fn(),
  readdirSync: jest.fn()
};

export const mockPath = {
  resolve: jest.fn(),
  join: jest.fn()
};