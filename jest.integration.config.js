// Pruebas de integración contra Supabase local: entorno Node puro (sin mocks de React Native).
module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/__tests__/**/*.integration.test.ts'],
  transform: {
    '\\.[jt]sx?$': [
      'babel-jest',
      {
        presets: [require('path').resolve('node_modules/expo/node_modules/babel-preset-expo')],
      },
    ],
  },
  transformIgnorePatterns: ['node_modules/(?!(@supabase|date-fns|date-fns-tz)/)'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
};
